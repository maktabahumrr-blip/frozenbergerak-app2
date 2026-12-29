import express, { Request, Response, NextFunction } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import webpush from "web-push";
import { createServer as createViteServer } from "vite";
import { buildUnifiedAppsScriptCode } from "./src/config/appsScriptTemplate";

const app = express();
app.set("trust proxy", 1);
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// ============================================================================
// DATA PERSISTENCE & VAPID SETUP FOR TRUE WEB PUSH NOTIFICATIONS
// ============================================================================
const DATA_DIR = path.join(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Persistent VAPID Keys Setup
const VAPID_KEYS_FILE = path.join(DATA_DIR, "vapid-keys.json");
let vapidKeys = {
  publicKey: process.env.VAPID_PUBLIC_KEY || "",
  privateKey: process.env.VAPID_PRIVATE_KEY || ""
};

if (!vapidKeys.publicKey || !vapidKeys.privateKey) {
  if (fs.existsSync(VAPID_KEYS_FILE)) {
    try {
      const readKeys = JSON.parse(fs.readFileSync(VAPID_KEYS_FILE, "utf-8"));
      if (readKeys.publicKey && readKeys.privateKey) {
        vapidKeys = readKeys;
      }
    } catch (e) {
      console.warn("Could not read vapid-keys.json, generating fresh keys");
    }
  }

  if (!vapidKeys.publicKey || !vapidKeys.privateKey) {
    const generated = webpush.generateVAPIDKeys();
    vapidKeys = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey
    };
    try {
      fs.writeFileSync(VAPID_KEYS_FILE, JSON.stringify(vapidKeys, null, 2), "utf-8");
      console.log("VAPID Keys generated and saved to data/vapid-keys.json");
    } catch (err) {
      console.error("Failed to write vapid-keys.json:", err);
    }
  }
}

const VAPID_SUBJECT = process.env.VAPID_SUBJECT || "mailto:maktabahumrr@gmail.com";
try {
  webpush.setVapidDetails(VAPID_SUBJECT, vapidKeys.publicKey, vapidKeys.privateKey);
} catch (err) {
  console.error("Error configuring webpush VAPID details:", err);
}

// Push Subscriptions Management
const SUBSCRIPTIONS_FILE = path.join(DATA_DIR, "push-subscriptions.json");

interface StoredSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  subscribedAt: string;
}

function loadSubscriptions(): StoredSubscription[] {
  if (fs.existsSync(SUBSCRIPTIONS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, "utf-8"));
    } catch (err) {
      console.error("Error reading push-subscriptions.json:", err);
      return [];
    }
  }
  return [];
}

function saveSubscriptions(subs: StoredSubscription[]) {
  try {
    fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(subs, null, 2), "utf-8");
  } catch (err) {
    console.error("Error writing push-subscriptions.json:", err);
  }
}

function addSubscription(newSub: any, userAgent?: string): boolean {
  if (!newSub) return false;
  const subData = newSub.endpoint ? newSub : (newSub.subscription || {});
  const endpoint = subData.endpoint;
  const p256dh = subData.keys?.p256dh;
  const auth = subData.keys?.auth;

  if (!endpoint || !p256dh || !auth) {
    return false;
  }
  const list = loadSubscriptions();
  const index = list.findIndex(s => s.endpoint === endpoint);
  const record: StoredSubscription = {
    endpoint: endpoint,
    keys: {
      p256dh: p256dh,
      auth: auth
    },
    userAgent: userAgent || "Unknown",
    subscribedAt: new Date().toISOString()
  };

  if (index >= 0) {
    list[index] = record;
  } else {
    list.push(record);
  }
  saveSubscriptions(list);
  return true;
}

function removeSubscription(endpoint: string) {
  const list = loadSubscriptions();
  const filtered = list.filter(s => s.endpoint !== endpoint);
  if (filtered.length !== list.length) {
    saveSubscriptions(filtered);
  }
}

const FCM_TOKENS_FILE = path.join(DATA_DIR, "fcm-tokens.json");

interface FcmTokenRecord {
  token: string;
  active: boolean;
  userAgent?: string;
  updatedAt: string;
}

function loadFcmTokens(): FcmTokenRecord[] {
  if (fs.existsSync(FCM_TOKENS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(FCM_TOKENS_FILE, "utf-8"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {}
  }
  return [];
}

function loadActiveFcmTokens(): FcmTokenRecord[] {
  const seen = new Set<string>();
  return loadFcmTokens().filter((item) => {
    const tok = String(item?.token || "").trim();
    if (!tok || item.active === false || seen.has(tok)) return false;
    seen.add(tok);
    return true;
  });
}

function saveFcmTokens(tokens: FcmTokenRecord[]) {
  try {
    fs.writeFileSync(FCM_TOKENS_FILE, JSON.stringify(tokens, null, 2), "utf-8");
  } catch {}
}

function upsertFcmToken(token: string, userAgent?: string): boolean {
  const clean = String(token || "").trim();
  if (!clean) return false;
  const list = loadFcmTokens();
  const idx = list.findIndex((item) => item.token === clean);
  const record: FcmTokenRecord = {
    token: clean,
    active: true,
    userAgent: userAgent || "Unknown",
    updatedAt: new Date().toISOString()
  };
  if (idx >= 0) {
    list[idx] = record;
  } else {
    list.push(record);
  }
  saveFcmTokens(list);
  return true;
}

function removeFcmToken(token: string) {
  const clean = String(token || "").trim();
  if (!clean) return;
  const list = loadFcmTokens();
  const filtered = list.filter((item) => item.token !== clean);
  if (filtered.length !== list.length) {
    saveFcmTokens(filtered);
  }
}

interface FcmServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

function getFcmServiceAccount(): FcmServiceAccount | null {
  try {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (rawJson && rawJson.trim().startsWith("{")) {
      const parsed = JSON.parse(rawJson);
      if (parsed?.project_id && parsed?.client_email && parsed?.private_key) {
        return {
          project_id: String(parsed.project_id),
          client_email: String(parsed.client_email),
          private_key: String(parsed.private_key).replace(/\\n/g, "\n")
        };
      }
    }
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;
    const projectId = process.env.FIREBASE_PROJECT_ID || "frozen-bergerak-app";
    if (clientEmail && privateKey) {
      return {
        project_id: projectId,
        client_email: clientEmail,
        private_key: privateKey.replace(/\\n/g, "\n")
      };
    }
  } catch (err) {
    console.warn("[FCM] Invalid service account configuration:", err);
  }
  return null;
}

let cachedFcmAccessToken: { token: string; expiresAt: number } | null = null;

async function getFcmOAuthToken(sa: FcmServiceAccount): Promise<string | null> {
  if (cachedFcmAccessToken && Date.now() < cachedFcmAccessToken.expiresAt - 60000) {
    return cachedFcmAccessToken.token;
  }
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const claim = Buffer.from(
      JSON.stringify({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore",
        aud: "https://oauth2.googleapis.com/token",
        exp: nowSec + 3600,
        iat: nowSec
      })
    ).toString("base64url");

    const unsignedJwt = `${header}.${claim}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsignedJwt);
    const signature = signer.sign(sa.private_key, "base64url");
    const assertion = `${unsignedJwt}.${signature}`;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion
      })
    });
    if (!tokenRes.ok) return null;
    const tokenJson: any = await tokenRes.json();
    if (tokenJson?.access_token) {
      cachedFcmAccessToken = {
        token: tokenJson.access_token,
        expiresAt: Date.now() + (Number(tokenJson.expires_in) || 3500) * 1000
      };
      return tokenJson.access_token;
    }
  } catch (err) {
    console.warn("[FCM] OAuth token fetch failed:", err);
  }
  return null;
}

async function fetchFirestoreActiveFcmTokens(): Promise<Array<{ token: string; docName: string }>> {
  const sa = getFcmServiceAccount();
  if (!sa) return [];
  const accessToken = await getFcmOAuthToken(sa);
  if (!accessToken) return [];

  try {
    const queryUrl = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents:runQuery`;
    const res = await fetch(queryUrl, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "fcm_tokens" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "active" },
              op: "EQUAL",
              value: { booleanValue: true }
            }
          }
        }
      })
    });
    if (!res.ok) return [];
    const rows: any = await res.json().catch(() => []);
    if (!Array.isArray(rows)) return [];
    const results: Array<{ token: string; docName: string }> = [];
    for (const row of rows) {
      const docObj = row?.document;
      const docName = typeof docObj?.name === "string" ? docObj.name : "";
      const tok = typeof docObj?.fields?.token?.stringValue === "string" ? docObj.fields.token.stringValue.trim() : "";
      if (tok && docName) {
        results.push({ token: tok, docName });
      }
    }
    return results;
  } catch {
    return [];
  }
}

async function deleteFirestoreFcmTokenDoc(docName: string): Promise<void> {
  if (!docName) return;
  const sa = getFcmServiceAccount();
  if (!sa) return;
  const accessToken = await getFcmOAuthToken(sa);
  if (!accessToken) return;
  try {
    await fetch(`https://firestore.googleapis.com/v1/${docName}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${accessToken}` }
    });
  } catch {}
}

async function getMergedActiveFcmTokens(): Promise<Array<{ token: string; docName: string | null }>> {
  const localTokens = loadActiveFcmTokens();
  const firestoreTokens = await fetchFirestoreActiveFcmTokens().catch(() => []);
  const tokenMap = new Map<string, string | null>();

  for (const item of localTokens) {
    if (item.token) tokenMap.set(item.token, null);
  }
  for (const item of firestoreTokens) {
    if (item.token) tokenMap.set(item.token, item.docName);
  }

  return Array.from(tokenMap.entries()).map(([token, docName]) => ({ token, docName }));
}

async function sendFcmMessagesToTokens(
  tokens: string[],
  payload: {
    title: string;
    body: string;
    url?: string;
    icon?: string;
    badge?: string;
  },
  docNameByToken?: Map<string, string | null>
): Promise<{ sent: number; failed: number }> {
  if (tokens.length === 0) return { sent: 0, failed: 0 };
  const sa = getFcmServiceAccount();
  if (!sa) return { sent: 0, failed: 0 };

  const accessToken = await getFcmOAuthToken(sa);
  if (!accessToken) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  const endpointUrl = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  const notifTag = `frozenbergerak-schedule-${Date.now()}`;

  await Promise.all(
    tokens.map(async (fcmToken) => {
      try {
        const res = await fetch(endpointUrl, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${accessToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            message: {
              token: fcmToken,
              notification: {
                title: payload.title || "FrozenBergerak 📍 Jadual Pergerakan",
                body: payload.body
              },
              data: {
                url: payload.url || "/#section-jadual-pergerakan",
                title: payload.title || "FrozenBergerak 📍 Jadual Pergerakan",
                body: payload.body,
                tag: notifTag,
                silent: "false"
              },
              android: {
                priority: "HIGH",
                notification: {
                  sound: "default",
                  default_sound: true
                }
              },
              apns: {
                headers: {
                  "apns-priority": "10"
                },
                payload: {
                  aps: {
                    sound: "default"
                  }
                }
              },
              webpush: {
                headers: {
                  Urgency: "high",
                  TTL: "86400"
                },
                fcm_options: {
                  link: payload.url || "/#section-jadual-pergerakan"
                },
                notification: {
                  title: payload.title || "FrozenBergerak 📍 Jadual Pergerakan",
                  body: payload.body,
                  icon: payload.icon || "/icons/icon-192.png",
                  badge: payload.badge || "/icons/icon-192.png",
                  tag: notifTag,
                  renotify: true,
                  silent: false,
                  vibrate: [200, 100, 200]
                }
              }
            }
          })
        });
        if (res.ok) {
          sent++;
        } else {
          failed++;
          const errJson: any = await res.json().catch(() => null);
          const errorCode = errJson?.error?.details?.[0]?.errorCode || errJson?.error?.status || "";
          if (errorCode === "UNREGISTERED" || errorCode === "INVALID_ARGUMENT" || res.status === 404) {
            removeFcmToken(fcmToken);
            const fsDocName = docNameByToken?.get(fcmToken);
            if (fsDocName) {
              deleteFirestoreFcmTokenDoc(fsDocName).catch(() => {});
            }
          }
        }
      } catch {
        failed++;
      }
    })
  );

  return { sent, failed };
}

async function broadcastPushNotification(payload: {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  badge?: string;
  image?: string;
}): Promise<{ sent: number; failed: number; total: number }> {
  const subscriptions = loadSubscriptions();
  const mergedFcm = await getMergedActiveFcmTokens();
  const fcmTokens = mergedFcm.map((item) => item.token);
  const docNameByToken = new Map<string, string | null>(mergedFcm.map((item) => [item.token, item.docName]));

  if (subscriptions.length === 0 && fcmTokens.length === 0) {
    return { sent: 0, failed: 0, total: 0 };
  }

  let sent = 0;
  let failed = 0;
  const invalidEndpoints: string[] = [];
  const notifTag = `frozenbergerak-schedule-${Date.now()}`;

  const stringifiedPayload = JSON.stringify({
    title: payload.title || "FrozenBergerak 📍 Jadual Pergerakan",
    body: payload.body,
    icon: payload.icon || "/icons/icon-192.png",
    badge: payload.badge || "/icons/icon-192.png",
    image: payload.image || "/icons/icon-512.png",
    url: payload.url || "/#section-jadual-pergerakan",
    tag: notifTag,
    silent: false,
    renotify: true,
    vibrate: [200, 100, 200]
  });

  const vapidPromises = subscriptions.map(async (sub) => {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys
        },
        stringifiedPayload,
        {
          TTL: 86400,
          urgency: "high"
        }
      );
      sent++;
    } catch (err: any) {
      failed++;
      if (err.statusCode === 404 || err.statusCode === 410) {
        invalidEndpoints.push(sub.endpoint);
      } else {
        console.warn("Failed sending push to subscriber:", err.message);
      }
    }
  });

  const [_, fcmResult] = await Promise.all([
    Promise.all(vapidPromises),
    sendFcmMessagesToTokens(fcmTokens, payload, docNameByToken)
  ]);

  sent += fcmResult.sent;
  failed += fcmResult.failed;

  if (invalidEndpoints.length > 0) {
    const updated = subscriptions.filter(s => !invalidEndpoints.includes(s.endpoint));
    saveSubscriptions(updated);
  }

  return { sent, failed, total: subscriptions.length + fcmTokens.length };
}

const SCHEDULE_FILE = path.join(DATA_DIR, "schedule.json");
const DELETED_SCHEDULES_FILE = path.join(DATA_DIR, "deleted_schedule_ids.json");
const ROLES_FILE = path.join(DATA_DIR, "roles_config.json");
const AUTH_SECRET_FILE = path.join(DATA_DIR, "auth_secret.key");

function loadDeletedScheduleIds(): string[] {
  if (fs.existsSync(DELETED_SCHEDULES_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(DELETED_SCHEDULES_FILE, "utf-8"));
      if (Array.isArray(data)) return data;
    } catch {}
  }
  return [];
}

function recordDeletedScheduleId(id: string) {
  if (!id) return;
  const current = loadDeletedScheduleIds();
  if (!current.includes(id)) {
    current.push(id);
    try {
      fs.writeFileSync(DELETED_SCHEDULES_FILE, JSON.stringify(current, null, 2), "utf-8");
      console.log(`[SchedulePersistence] 🗑️ Global deletion recorded for ID: ${id}`);
    } catch (e) {
      console.warn("Failed to write deleted_schedule_ids.json:", e);
    }
  }
}

function clearDeletedScheduleId(id: string) {
  if (!id) return;
  const current = loadDeletedScheduleIds();
  const updated = current.filter(x => x !== id);
  if (updated.length !== current.length) {
    try {
      fs.writeFileSync(DELETED_SCHEDULES_FILE, JSON.stringify(updated, null, 2), "utf-8");
      console.log(`[SchedulePersistence] 🔄 Cleared deletion record for restored/updated ID: ${id}`);
    } catch {}
  }
}

// Secret key for HMAC token signing
let AUTH_SECRET = process.env.AUTH_SECRET?.trim() || "";
if (!AUTH_SECRET && fs.existsSync(AUTH_SECRET_FILE)) {
  try {
    AUTH_SECRET = fs.readFileSync(AUTH_SECRET_FILE, "utf-8").trim();
  } catch {}
}
if (!AUTH_SECRET) {
  AUTH_SECRET = crypto.randomBytes(32).toString("hex");
  try {
    fs.writeFileSync(AUTH_SECRET_FILE, AUTH_SECRET, "utf-8");
  } catch {}
}

interface RolesConfigData {
  adminEmails: string[];
  teamEmails: string[];
  lastModified?: string;
}

const PRIMARY_ADMIN_EMAIL = "maktabahumrr@gmail.com";

function loadRolesConfig(): RolesConfigData {
  if (fs.existsSync(ROLES_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(ROLES_FILE, "utf-8"));
      const admins = Array.isArray(data.adminEmails) 
        ? data.adminEmails.map((e: string) => e.trim().toLowerCase()).filter(Boolean) 
        : [];
      if (!admins.includes(PRIMARY_ADMIN_EMAIL)) {
        admins.unshift(PRIMARY_ADMIN_EMAIL);
      }
      return {
        adminEmails: admins,
        teamEmails: Array.isArray(data.teamEmails) ? data.teamEmails.map((e: string) => e.trim().toLowerCase()).filter(Boolean) : [],
        lastModified: data.lastModified
      };
    } catch (err) {
      console.warn("Error reading roles_config.json:", err);
    }
  }
  return { adminEmails: [PRIMARY_ADMIN_EMAIL], teamEmails: [] };
}

function saveRolesConfig(config: RolesConfigData) {
  try {
    if (!config.adminEmails.includes(PRIMARY_ADMIN_EMAIL)) {
      config.adminEmails.unshift(PRIMARY_ADMIN_EMAIL);
    }
    config.lastModified = new Date().toISOString();
    fs.writeFileSync(ROLES_FILE, JSON.stringify(config, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving roles_config.json:", err);
  }
}

function getMergedAdminEmails(): string[] {
  const envAdmins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map(e => e.trim().toLowerCase())
    .filter(Boolean);
  const fileAdmins = loadRolesConfig().adminEmails;
  return Array.from(new Set([PRIMARY_ADMIN_EMAIL, ...envAdmins, ...fileAdmins]));
}

function getMergedTeamEmails(): string[] {
  const envTeams = (process.env.TEAM_EMAILS || "")
    .split(",")
    .map(e => e.trim().toLowerCase())
    .filter(Boolean);
  const fileTeams = loadRolesConfig().teamEmails;
  const approvals = loadTeamApprovals();
  const approvedFromApprovals = Object.values(approvals)
    .filter((rec) => rec && rec.status === "approved" && rec.email)
    .map((rec) => rec.email.trim().toLowerCase());
  const nonApprovedSet = new Set(
    Object.values(approvals)
      .filter((rec) => rec && (rec.status === "rejected" || rec.status === "pending") && rec.email)
      .map((rec) => rec.email.trim().toLowerCase())
  );
  const combinedFileTeams = fileTeams.filter((e) => !nonApprovedSet.has(e.toLowerCase()));
  return Array.from(new Set([...envTeams, ...combinedFileTeams, ...approvedFromApprovals]));
}

const PASSWORDS_FILE = path.join(DATA_DIR, "user_passwords.json");
const APPROVALS_FILE = path.join(DATA_DIR, "team_approvals.json");

interface UserPasswordRecord {
  salt: string;
  hash: string;
  updatedAt: string;
}

type UserPasswordsMap = Record<string, UserPasswordRecord>;

export interface TeamApprovalRecord {
  id?: string;
  email: string;
  nama?: string;
  name?: string;
  tarikh?: string;
  status: "approved" | "pending" | "rejected";
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  notes?: string;
}

type TeamApprovalsMap = Record<string, TeamApprovalRecord>;

function loadUserPasswords(): UserPasswordsMap {
  if (fs.existsSync(PASSWORDS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(PASSWORDS_FILE, "utf-8"));
    } catch (err) {
      console.warn("Error reading user_passwords.json:", err);
    }
  }
  return {};
}

function saveUserPasswords(map: UserPasswordsMap) {
  try {
    fs.writeFileSync(PASSWORDS_FILE, JSON.stringify(map, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving user_passwords.json:", err);
  }
}

function loadTeamApprovals(): TeamApprovalsMap {
  if (fs.existsSync(APPROVALS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(APPROVALS_FILE, "utf-8"));
    } catch (err) {
      console.warn("Error reading team_approvals.json:", err);
    }
  }
  return {};
}

function saveTeamApprovals(map: TeamApprovalsMap) {
  try {
    fs.writeFileSync(APPROVALS_FILE, JSON.stringify(map, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving team_approvals.json:", err);
  }
}

function normalizeTeamAccessStatus(raw: any): "approved" | "pending" | "rejected" {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "approved" || s === "lulus" || s === "diluluskan" || s === "aktif" || s === "active") {
    return "approved";
  }
  if (s === "rejected" || s === "tolak" || s === "ditolak" || s === "batal" || s === "sekat") {
    return "rejected";
  }
  return "pending";
}

function toSheetTeamAccessStatus(status: "approved" | "pending" | "rejected"): "Approved" | "Pending" | "Rejected" {
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  return "Pending";
}

async function postToAppsScriptJson(payload: any): Promise<any | null> {
  const webhookUrl = getAppsScriptUrl();
  if (!webhookUrl) return null;
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(7500),
      redirect: "follow"
    });
    const text = (await response.text()).trim();
    if (!text || text.startsWith("<") || text.toLowerCase().includes("<html")) {
      return null;
    }
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function fetchTeamAccessFromGoogleSheets(): Promise<{
  records: TeamApprovalRecord[];
  source: "google_sheets_akses_team" | "local_cache";
}> {
  const gasRes = await fetchAppsScriptActionJson("getTeamAccess");
  const localApprovals = loadTeamApprovals();

  if (gasRes && gasRes.success && Array.isArray(gasRes.teamAccess)) {
    const nextMap: TeamApprovalsMap = {};
    const records: TeamApprovalRecord[] = [];

    for (let i = 0; i < gasRes.teamAccess.length; i++) {
      const item = gasRes.teamAccess[i];
      const email = String(item?.email || "").trim().toLowerCase();
      if (!email) continue;

      const status = normalizeTeamAccessStatus(item.status);
      const nama = String(item.nama || item.name || email.split("@")[0]).trim();
      const tarikh = String(item.tarikh || item.requestedAt || new Date().toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" })).trim();
      const id = String(item.id || `AKS-${String(i + 1).padStart(2, "0")}`).trim();
      const prevLocal = localApprovals[email];

      const rec: TeamApprovalRecord = {
        id,
        email,
        nama,
        name: nama,
        tarikh,
        requestedAt: tarikh,
        status,
        reviewedAt: prevLocal?.reviewedAt,
        reviewedBy: prevLocal?.reviewedBy,
        notes: prevLocal?.notes
      };
      records.push(rec);
      nextMap[email] = rec;
    }

    // Preserve any local pending items that have not yet been written to sheet (offline fallback safety)
    Object.values(localApprovals).forEach((loc) => {
      const em = String(loc.email || "").trim().toLowerCase();
      if (em && !nextMap[em]) {
        nextMap[em] = loc;
        records.push(loc);
      }
    });

    saveTeamApprovals(nextMap);

    // Keep roles_config teamEmails synced with Approved entries
    const rolesConfig = loadRolesConfig();
    const approvedEmails = records.filter((r) => r.status === "approved").map((r) => r.email);
    const rejectedEmails = new Set(records.filter((r) => r.status === "rejected" || r.status === "pending").map((r) => r.email));
    rolesConfig.teamEmails = Array.from(new Set([
      ...rolesConfig.teamEmails.filter((e) => !rejectedEmails.has(e.toLowerCase())),
      ...approvedEmails
    ]));
    saveRolesConfig(rolesConfig);

    records.sort((a, b) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;
      return String(b.id || "").localeCompare(String(a.id || ""));
    });

    return { records, source: "google_sheets_akses_team" };
  }

  const fallbackRecords = Object.values(localApprovals);
  fallbackRecords.sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (a.status !== "pending" && b.status === "pending") return 1;
    return new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime();
  });
  return { records: fallbackRecords, source: "local_cache" };
}

async function checkSingleTeamAccessStatus(email: string): Promise<{
  status: "approved" | "pending" | "rejected" | "unregistered";
  isAdmin: boolean;
  record: TeamApprovalRecord | null;
  source: string;
}> {
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail) {
    return { status: "unregistered", isAdmin: false, record: null, source: "empty" };
  }

  const adminList = getMergedAdminEmails();
  if (cleanEmail === PRIMARY_ADMIN_EMAIL.toLowerCase() || adminList.includes(cleanEmail)) {
    return { status: "approved", isAdmin: true, record: null, source: "admin_role" };
  }

  // 1. Check live Google Sheets tab AKSES TEAM
  const gasCheck = await fetchAppsScriptActionJson("checkTeamAccess", `&email=${encodeURIComponent(cleanEmail)}`);
  if (gasCheck && gasCheck.success && typeof gasCheck.found === "boolean" && "status" in gasCheck) {
    if (gasCheck.found && gasCheck.record) {
      const normalizedStatus = normalizeTeamAccessStatus(gasCheck.record.status || gasCheck.status);
      const rec: TeamApprovalRecord = {
        id: gasCheck.record.id,
        email: cleanEmail,
        nama: gasCheck.record.nama || gasCheck.record.name || cleanEmail.split("@")[0],
        name: gasCheck.record.nama || gasCheck.record.name || cleanEmail.split("@")[0],
        tarikh: gasCheck.record.tarikh || "",
        requestedAt: gasCheck.record.tarikh || new Date().toISOString(),
        status: normalizedStatus
      };
      const approvals = loadTeamApprovals();
      approvals[cleanEmail] = { ...approvals[cleanEmail], ...rec };
      saveTeamApprovals(approvals);
      return { status: normalizedStatus, isAdmin: false, record: rec, source: "google_sheets_akses_team" };
    }

    // Not found in AKSES TEAM sheet; check env TEAM_EMAILS whitelist if configured
    const envTeams = (process.env.TEAM_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
    if (envTeams.includes(cleanEmail)) {
      return { status: "approved", isAdmin: false, record: null, source: "env_team_list" };
    }

    // Check if there's an unsynced local pending record
    const localMap = loadTeamApprovals();
    if (localMap[cleanEmail]) {
      return { status: localMap[cleanEmail].status, isAdmin: false, record: localMap[cleanEmail], source: "local_cache" };
    }

    return { status: "unregistered", isAdmin: false, record: null, source: "google_sheets_akses_team" };
  }

  // 2. Fallback to local cache when GAS hasn't been redeployed or is unreachable
  const approvals = loadTeamApprovals();
  if (approvals[cleanEmail]) {
    return { status: approvals[cleanEmail].status, isAdmin: false, record: approvals[cleanEmail], source: "local_cache" };
  }
  const teamEmails = getMergedTeamEmails();
  if (teamEmails.includes(cleanEmail)) {
    return { status: "approved", isAdmin: false, record: null, source: "roles_config" };
  }
  return { status: "unregistered", isAdmin: false, record: null, source: "local_cache" };
}

// Send Email & Web Push notification to maktabahumrr@gmail.com and Admin devices for Team approval
async function sendTeamApprovalNotificationToAdmin(teamEmail: string, isNewPassword = false, applicantName?: string, sendEmailWebhook = true) {
  const adminEmail = PRIMARY_ADMIN_EMAIL;
  const displayName = (applicantName || teamEmail.split("@")[0] || "Ahli Team").trim();
  console.log(`[APPROVAL REQUEST] Permohonan akses team dari ${displayName} (${teamEmail}) dihantar ke ${adminEmail}`);

  // 1. Send Instant Web Push Notification to Admin devices (phone/laptop)
  try {
    await broadcastPushNotification({
      title: "FrozenBergerak 🔑 Permohonan Akses Team",
      body: `${displayName} (${teamEmail}) memohon kelulusan akses di tab AKSES TEAM. Klik untuk luluskan.`,
      url: "/#section-jadual-pergerakan",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png"
    });
  } catch (err: any) {
    console.warn("Failed to broadcast approval push notification:", err.message);
  }

  // 2. Dispatch Email Webhook to Google Apps Script (if not already sent by TEAM_ACCESS_REGISTER)
  const webhookUrl = getAppsScriptUrl();
  if (sendEmailWebhook && webhookUrl) {
    try {
      const payload = {
        action: "send_email_notification",
        type: "team_approval_request",
        recipient: adminEmail,
        adminEmail: adminEmail,
        teamEmail: teamEmail,
        email: teamEmail,
        nama: displayName,
        subject: `[FrozenBergerak] Permohonan Kelulusan Akses Team: ${displayName} (${teamEmail})`,
        body: `Salam Admin FrozenBergerak,\n\nAhli Pasukan (${displayName} - ${teamEmail}) telah ${isNewPassword ? "mendaftar akaun baharu dan" : ""} memohon kebenaran untuk mengakses Panel Pengurusan Jadual FrozenBergerak.\n\nSila log masuk ke aplikasi FrozenBergerak menggunakan akaun ${adminEmail} dan buka tab 'Kelulusan Team' untuk menukar status kepada Approved atau Rejected di tab AKSES TEAM.\n\nTarikh Permohonan: ${new Date().toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" })}\n\nTerima kasih.`,
        htmlBody: `<div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #1e40af; margin-top: 0;">FrozenBergerak 🚚 Permohonan Akses Team</h2>
          <p>Salam Admin FrozenBergerak,</p>
          <p>Seorang ahli pasukan baharu telah memohon kebenaran untuk mengakses panel pengurusan jadual:</p>
          <div style="background-color: #f1f5f9; padding: 15px; border-radius: 8px; margin: 15px 0;">
            <p style="margin: 0; font-size: 15px;"><strong>Nama:</strong> ${displayName}</p>
            <p style="margin: 6px 0 0 0; font-size: 15px;"><strong>Email:</strong> <span style="color: #2563eb;">${teamEmail}</span></p>
            <p style="margin: 6px 0 0 0; font-size: 13px; color: #64748b;">Tarikh: ${new Date().toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" })} &bull; Status: <strong>Pending</strong></p>
          </div>
          <p>Sila log masuk ke akaun <strong>${adminEmail}</strong> dan buka tab <strong>Kelulusan Team</strong> untuk memilih <strong>Approved</strong> atau <strong>Rejected</strong>.</p>
          <p style="font-size: 12px; color: #94a3b8; margin-top: 25px;">Notifikasi ini dijana secara automatik oleh sistem FrozenBergerak (Tab AKSES TEAM).</p>
        </div>`,
        timestamp: new Date().toISOString()
      };

      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
        redirect: "follow"
      }).then(r => console.log(`[APPROVAL EMAIL WEBHOOK] Status: ${r.status}`))
        .catch(err => {
          console.warn("Webhook email notification dispatch attempt:", err.message);
        });
    } catch (err) {
      console.warn("Failed to dispatch email webhook:", err);
    }
  }
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const finalSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, finalSalt, 10000, 64, "sha512").toString("hex");
  return { hash, salt: finalSalt };
}

function verifyPassword(password: string, record: UserPasswordRecord): boolean {
  if (!record || !record.hash || !record.salt) return false;
  const { hash } = hashPassword(password, record.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(record.hash, "hex"));
}

function signSessionToken(payload: { email: string; uid?: string; name?: string; picture?: string; role: 'admin' | 'team'; exp: number }): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", AUTH_SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function verifySessionToken(token: string): { valid: boolean; user?: { email: string; uid?: string; name?: string; picture?: string; role: 'admin' | 'team' } } {
  if (!token || typeof token !== "string") return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false };
  const [header, body, signature] = parts;

  // 1. Check server HMAC signature first
  const expectedSignature = crypto.createHmac("sha256", AUTH_SECRET).update(`${header}.${body}`).digest("base64url");
  if (signature === expectedSignature) {
    try {
      const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
      if (payload.exp && Date.now() > payload.exp) {
        return { valid: false };
      }
      return {
        valid: true,
        user: {
          email: payload.email,
          name: payload.name || payload.email,
          picture: payload.picture,
          role: payload.role
        }
      };
    } catch {
      return { valid: false };
    }
  }

  // 2. Decode Firebase ID Token payload safely
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
    const email = (payload.email || "").toLowerCase();
    const isFirebase = (payload.iss && payload.iss.includes("securetoken.google.com")) || (payload.aud && payload.aud.includes("frozen-bergerak"));

    // Check expiration (Firebase JWT exp is in seconds)
    const expMs = payload.exp ? (payload.exp > 1e11 ? payload.exp : payload.exp * 1000) : 0;
    if (expMs && Date.now() > expMs) {
      return { valid: false };
    }

    if (email || isFirebase) {
      const isPrimaryAdmin = email === PRIMARY_ADMIN_EMAIL.toLowerCase();
      const adminList = getMergedAdminEmails();
      const role: 'admin' | 'team' = (isPrimaryAdmin || adminList.includes(email)) ? 'admin' : 'team';
      return {
        valid: true,
        user: {
          email: email || payload.sub || "firebase-team@frozenbergerak.local",
          name: payload.name || (email ? email.split("@")[0] : "Team User"),
          picture: payload.picture,
          role
        }
      };
    }
  } catch {
    // ignore
  }

  return { valid: false };
}

// Authentication middleware for Team & Admin write/delete operations
async function requireAdminOrTeamAuth(req: Request, res: Response, next: NextFunction) {
  // 1. Extract Bearer token or custom header/body token FIRST so real users cannot bypass AKSES TEAM guard
  const authHeader = req.headers.authorization;
  const token = (authHeader && authHeader.startsWith("Bearer ")) 
    ? authHeader.slice(7) 
    : (req.headers["x-auth-token"] as string)
    || (req.body && req.body.token);

  if (token) {
    const { valid, user } = verifySessionToken(token);
    if (!valid || !user || (user.role !== "admin" && user.role !== "team")) {
      res.status(403).json({
        error: "Akses Ditolak: Sesi anda telah tamat atau akaun anda tidak mempunyai kebenaran untuk menguruskan jadual.",
        code: "FORBIDDEN"
      });
      return;
    }

    // Enforce AKSES TEAM approval status for non-admin team members
    if (user.role === "team" && user.email !== "team@frozenbergerak.local") {
      const accessCheck = await checkSingleTeamAccessStatus(user.email);
      if (accessCheck.status !== "approved") {
        res.status(403).json({
          error: accessCheck.status === "rejected"
            ? `Akses Ditolak: Akaun anda (${user.email}) telah ditolak oleh Admin.`
            : `Akses Disekat: Akaun anda (${user.email}) masih berstatus Pending di tab AKSES TEAM. Sila tunggu kelulusan Admin (${PRIMARY_ADMIN_EMAIL}).`,
          code: accessCheck.status === "rejected" ? "ACCESS_REJECTED" : "PENDING_APPROVAL",
          approvalStatus: accessCheck.status
        });
        return;
      }
    }

    (req as any).authUser = user;
    next();
    return;
  }

  // 2. Fallback: Check explicit Team PIN in header or body only when no user token was sent
  const pin = (req.headers["x-team-pin"] as string) || (req.body && req.body.pin);
  if (pin && (pin === "frozen888" || pin === process.env.TEAM_PIN)) {
    (req as any).authUser = {
      email: "team@frozenbergerak.local",
      name: "Team FrozenBergerak",
      role: "team"
    };
    return next();
  }

  res.status(403).json({
    error: "Akses Ditolak: Sila log masuk sebagai akaun ADMIN atau TEAM yang telah diluluskan untuk menguruskan jadual.",
    code: "UNAUTHORIZED"
  });
}

function requireAdminOnlyAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = (authHeader && authHeader.startsWith("Bearer ")) 
    ? authHeader.slice(7) 
    : (req.headers["x-auth-token"] as string);

  if (!token) {
    res.status(403).json({
      error: "Akses Ditolak: Hanya ADMIN yang sah dibenarkan mengubah senarai kebenaran.",
      code: "UNAUTHORIZED"
    });
    return;
  }

  const { valid, user } = verifySessionToken(token);
  if (!valid || !user || user.role !== "admin") {
    res.status(403).json({
      error: "Akses Ditolak: Hanya pengguna bertaraf ADMIN yang dibenarkan.",
      code: "FORBIDDEN"
    });
    return;
  }

  (req as any).authUser = user;
  next();
}

interface ScheduleRecord {
  id: string;
  teamName: string;
  driverName?: string;
  date: string;
  timeSlot: string;
  locations: string;
  notes?: string;
  status: "Sedang Bergerak" | "Akan Datang" | "Selesai" | "sedang_bergerak" | "akan_datang" | "selesai" | "dibatalkan";
  lastUpdated: string;
}

function normalizeScheduleStatus(rawStatus: string): "Sedang Bergerak" | "Akan Datang" | "Selesai" {
  const s = (rawStatus || "").toLowerCase().trim();
  if (s.includes("sedang") || s.includes("bergerak") || s.includes("moving") || s.includes("on_the_way")) {
    return "Sedang Bergerak";
  }
  if (s.includes("selesai") || s.includes("tamat") || s.includes("completed") || s.includes("done")) {
    return "Selesai";
  }
  return "Akan Datang";
}

function getTodayMalayDate(): string {
  const days = ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"];
  const months = ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"];
  const now = new Date();
  const dayName = days[now.getDay()] || "Hari Ini";
  const monthName = months[now.getMonth()] || "";
  return `${dayName}, ${now.getDate()} ${monthName} ${now.getFullYear()}`;
}

function loadSchedule(): ScheduleRecord[] {
  const todayStr = getTodayMalayDate();
  const deletedIds = loadDeletedScheduleIds();

  if (fs.existsSync(SCHEDULE_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(SCHEDULE_FILE, "utf-8"));
      if (Array.isArray(data) && data.length > 0) {
        return data
          .filter((item: any) => item && item.id && !deletedIds.includes(item.id))
          .map((item: any) => ({
            id: item.id || `JAD-${Date.now().toString().slice(-4)}`,
            teamName: item.teamName || item.driverName || "Team Frozen 1",
            driverName: item.teamName || item.driverName || "Team Frozen 1",
            date: item.date && !item.date.includes("September 2026") && !item.date.includes("2025") ? item.date : `Hari Ini (${todayStr})`,
            timeSlot: item.timeSlot || item.masa || "Waktu Operasi",
            locations: item.locations || item.kawasan || "",
            notes: item.notes || item.catatan || "",
            status: normalizeScheduleStatus(item.status),
            lastUpdated: item.lastUpdated || new Date().toISOString()
          }));
      }
    } catch (err) {
      console.error("Error reading schedule.json:", err);
    }
  }

  return [];
}

function saveSchedule(items: ScheduleRecord[]) {
  try {
    fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(items, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving schedule.json:", err);
  }
}

// Google Apps Script Web App URL for JADUAL tab synchronization
const DEFAULT_APPS_SCRIPT_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbwjh60yvGtO627Nc5zs24IThg_yHUVSEA2V60KK5ObQ7b2hM7OBPbojXJcHvVCjC620/exec";

function getAppsScriptUrl(): string {
  return process.env.GOOGLE_SHEET_WEBHOOK_URL?.trim() || 
         process.env.GOOGLE_APPS_SCRIPT_URL?.trim() || 
         DEFAULT_APPS_SCRIPT_WEBAPP_URL;
}

interface ScheduleFetchResult {
  schedules: ScheduleRecord[];
  source: 'google_apps_script' | 'google_sheet_jadual' | 'error';
  webAppStatus: 'connected' | 'error' | 'unconfigured';
  webAppError?: string;
}

// Fetch live schedules from Google Apps Script Web App (Tab JADUAL)
async function fetchScheduleFromAppsScript(): Promise<{ schedules: ScheduleRecord[]; connected: boolean; error?: string } | null> {
  const webAppUrl = getAppsScriptUrl();
  if (!webAppUrl) return null;

  const cacheBuster = Date.now();
  const tryUrls = [
    `${webAppUrl}?action=getSchedules&sheet=JADUAL&_t=${cacheBuster}`,
    `${webAppUrl}?_t=${cacheBuster}`
  ];

  let lastError: string | undefined;

  for (const url of tryUrls) {
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Accept": "application/json, text/plain, */*",
          "Cache-Control": "no-cache",
          "User-Agent": "Mozilla/5.0 (compatible; FrozenBergerak/1.0)"
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
        redirect: "follow"
      });

      if (!response.ok) {
        lastError = `HTTP ${response.status} dari Google Apps Script Web App`;
        continue;
      }

      const text = await response.text();
      if (!text) continue;

      const trimmedText = text.trim();
      if (trimmedText.length === 0) continue;

      // Detect HTML responses (such as Google Login redirect or HTML error page)
      if (trimmedText.startsWith("<") || trimmedText.toLowerCase().includes("<html") || trimmedText.includes("accounts.google.com")) {
        continue;
      }

      // 1. Try parsing JSON only if it starts with valid JSON characters '{' or '['
      if (trimmedText.startsWith("{") || trimmedText.startsWith("[")) {
        try {
          const json = JSON.parse(trimmedText);
          let rawItems: any[] = [];

          if (Array.isArray(json)) {
            rawItems = json;
          } else if (json && typeof json === "object") {
            if (Array.isArray(json.schedules)) rawItems = json.schedules;
            else if (Array.isArray(json.data)) rawItems = json.data;
            else if (Array.isArray(json.records)) rawItems = json.records;
            else if (Array.isArray(json.rows)) rawItems = json.rows;
            else if (Array.isArray(json.JADUAL)) rawItems = json.JADUAL;
            else if (Array.isArray(json.jadual)) rawItems = json.jadual;
          }

          if (rawItems.length > 0) {
            const parsedList: ScheduleRecord[] = [];

            // Handle array of arrays (e.g. [ ["ID JADUAL", "NAMA TEAM", ...], ["JAD-01", ...] ])
            if (Array.isArray(rawItems[0])) {
              const headerRow = (rawItems[0] as string[]).map(h => String(h).trim().toUpperCase());
              const findIdx = (names: string[]) => {
                for (const n of names) {
                  const idx = headerRow.findIndex(h => h === n.toUpperCase() || h.includes(n.toUpperCase()));
                  if (idx !== -1) return idx;
                }
                return -1;
              };

              const idIdx = findIdx(["ID JADUAL", "ID", "KOD", "NO"]);
              const teamIdx = findIdx(["NAMA TEAM", "TEAM", "DRIVER", "NAMA"]);
              const dateIdx = findIdx(["TARIKH", "DATE", "HARI"]);
              const timeIdx = findIdx(["MASA", "TIME", "WAKTU", "SLOT"]);
              const locIdx = findIdx(["KAWASAN", "LOCATION", "LOKASI", "LALUAN"]);
              const notesIdx = findIdx(["CATATAN", "NOTES", "NOTA", "REMARK"]);
              const statusIdx = findIdx(["STATUS", "KEADAAN"]);

              for (let i = 1; i < rawItems.length; i++) {
                const row = rawItems[i];
                if (!Array.isArray(row) || row.length === 0 || row.every(c => !String(c).trim())) continue;
                const id = (idIdx !== -1 && row[idIdx]) ? String(row[idIdx]).trim() : `JAD-${i.toString().padStart(2, '0')}`;
                const rawTeam = (teamIdx !== -1 && row[teamIdx]) ? String(row[teamIdx]).trim() : (row.length > 1 && row[1] ? String(row[1]).trim() : "Team Frozen 1");
                const teamName = String(rawTeam || "").replace(/\bvan\b\s*/gi, "Team ").trim() || "Team Frozen 1";
                const date = (dateIdx !== -1 && row[dateIdx]) ? String(row[dateIdx]).trim() : "Hari Ini";
                const timeSlot = (timeIdx !== -1 && row[timeIdx]) ? String(row[timeIdx]).trim() : "Waktu Operasi";
                const locations = (locIdx !== -1 && row[locIdx]) ? String(row[locIdx]).trim() : "";
                const notes = String((notesIdx !== -1 && row[notesIdx]) ? row[notesIdx] : "").replace(/van\s*/gi, "kenderaan ");
                const status = normalizeScheduleStatus((statusIdx !== -1 && row[statusIdx]) ? String(row[statusIdx]).trim() : "Akan Datang");

                if (locations) {
                  parsedList.push({
                    id,
                    teamName,
                    driverName: teamName,
                    date,
                    timeSlot,
                    locations,
                    notes,
                    status,
                    lastUpdated: new Date().toISOString()
                  });
                }
              }
            } else {
              // Handle array of objects
              for (let i = 0; i < rawItems.length; i++) {
                const item = rawItems[i];
                if (!item || typeof item !== "object") continue;

                const id = item["ID JADUAL"] || item["ID"] || item.id || item.id_jadual || `JAD-${(i + 1).toString().padStart(2, '0')}`;
                const rawTeam = item["NAMA TEAM"] || item["TEAM"] || item.teamName || item.team || item.namaTeam || item.nama_team || item.team_name || item.driverName || "Team Frozen 1";
                const teamName = String(rawTeam).replace(/\bvan\b\s*/gi, "Team ").trim() || "Team Frozen 1";
                const date = item["TARIKH"] || item["DATE"] || item.date || item.tarikh || item.hari || "Hari Ini";
                const timeSlot = item["MASA"] || item["TIME"] || item.timeSlot || item.masa || item.waktu || item.slot || "Waktu Operasi";
                const locations = item["KAWASAN"] || item["LOCATION"] || item.locations || item.kawasan || item.lokasi || item.laluan || "";
                const rawNotes = item["CATATAN"] || item["NOTES"] || item.notes || item.catatan || item.nota || "";
                const notes = String(rawNotes).replace(/van\s*/gi, "kenderaan ");
                const rawStatus = item["STATUS"] || item.status || item.keadaan || "Akan Datang";
                const status = normalizeScheduleStatus(rawStatus);

                if (locations) {
                  parsedList.push({
                    id: String(id).trim(),
                    teamName,
                    driverName: teamName,
                    date: String(date).trim(),
                    timeSlot: String(timeSlot).trim(),
                    locations: String(locations).trim(),
                    notes,
                    status,
                    lastUpdated: new Date().toISOString()
                  });
                }
              }
            }

            saveSchedule(parsedList);
            return { schedules: parsedList, connected: true };
          } else if (Array.isArray(json) || (json && typeof json === "object" && (
            Array.isArray(json.schedules) ||
            Array.isArray(json.data) ||
            Array.isArray(json.records) ||
            Array.isArray(json.rows) ||
            Array.isArray(json.JADUAL) ||
            Array.isArray(json.jadual)
          ))) {
            saveSchedule([]);
            return { schedules: [], connected: true };
          }
        } catch {
          // Ignore json parse error and proceed
        }
      }

      // 2. Try parsing CSV format if text returned
      if (!trimmedText.startsWith("<") && (trimmedText.includes(",") || trimmedText.includes("\t") || trimmedText.includes("\n"))) {
        try {
          const rows = parseCSV(trimmedText);
          if (rows.length >= 2) {
            const headerRow = rows[0].map(h => h.trim().toUpperCase());
            const findExactOrIncludes = (possibleNames: string[]): number => {
              for (const name of possibleNames) {
                const idx = headerRow.findIndex(h => h === name.toUpperCase() || h.includes(name.toUpperCase()));
                if (idx !== -1) return idx;
              }
              return -1;
            };

            const idIdx = findExactOrIncludes(["ID JADUAL", "ID", "KOD", "NO"]);
            const teamIdx = findExactOrIncludes(["NAMA TEAM", "TEAM", "DRIVER", "NAMA"]);
            const dateIdx = findExactOrIncludes(["TARIKH", "DATE", "HARI"]);
            const timeIdx = findExactOrIncludes(["MASA", "TIME", "WAKTU", "SLOT"]);
            const locIdx = findExactOrIncludes(["KAWASAN", "LOCATION", "LOKASI", "LALUAN"]);
            const notesIdx = findExactOrIncludes(["CATATAN", "NOTES", "NOTA"]);
            const statusIdx = findExactOrIncludes(["STATUS", "KEADAAN"]);

            const schedules: ScheduleRecord[] = [];
            for (let r = 1; r < rows.length; r++) {
              const row = rows[r];
              if (!row || row.length === 0 || row.every(cell => !cell.trim())) continue;
              const id = (idIdx !== -1 && row[idIdx]?.trim()) ? row[idIdx].trim() : `JAD-${r.toString().padStart(2, '0')}`;
              const rawTeam = (teamIdx !== -1 && row[teamIdx]) ? String(row[teamIdx]).trim() : (row.length > 1 && row[1] ? String(row[1]).trim() : "Team Frozen 1");
              const teamName = String(rawTeam || "").replace(/\bvan\b\s*/gi, "Team ").trim() || "Team Frozen 1";
              const date = (dateIdx !== -1 && row[dateIdx]) ? String(row[dateIdx]).trim() : "Hari Ini";
              const timeSlot = (timeIdx !== -1 && row[timeIdx]) ? String(row[timeIdx]).trim() : "Waktu Operasi";
              const locations = (locIdx !== -1 && row[locIdx]) ? String(row[locIdx]).trim() : "";
              const notes = String((notesIdx !== -1 && row[notesIdx]) ? row[notesIdx] : "").replace(/van\s*/gi, "kenderaan ");
              const status = normalizeScheduleStatus((statusIdx !== -1 && row[statusIdx]?.trim()) ? row[statusIdx].trim() : "Akan Datang");

              if (locations) {
                schedules.push({
                  id,
                  teamName,
                  driverName: teamName,
                  date,
                  timeSlot,
                  locations,
                  notes,
                  status,
                  lastUpdated: new Date().toISOString()
                });
              }
            }

            if (rows.length >= 1) {
              saveSchedule(schedules);
              return { schedules, connected: true };
            }
          }
        } catch {
          // Ignore csv error
        }
      }
    } catch (err: any) {
      lastError = err?.message || "Ralat rangkaian semasa menghubungi Google Apps Script Web App.";
    }
  }

  return { schedules: [], connected: false, error: lastError };
}

// Fetch live schedules from Google Sheet tab JADUAL (with Apps Script priority)
async function fetchScheduleFromGoogleSheet(customSheetIdOrUrl?: string): Promise<ScheduleFetchResult> {
  const deletedIds = loadDeletedScheduleIds();

  // 1. Try Google Apps Script Web App first
  const appsScriptResult = await fetchScheduleFromAppsScript();
  if (appsScriptResult && appsScriptResult.connected) {
    const filteredAppsScript = appsScriptResult.schedules.filter(s => !deletedIds.includes(s.id));
    return {
      schedules: filteredAppsScript,
      source: "google_apps_script",
      webAppStatus: "connected"
    };
  }

  const appsScriptError = appsScriptResult?.error;

  // 2. Try Google Sheet ID Public CSV if customSheetIdOrUrl or GOOGLE_SHEET_ID is set
  const sheetIdRaw = customSheetIdOrUrl || process.env.GOOGLE_SHEET_ID;
  if (sheetIdRaw && sheetIdRaw.trim()) {
    const sheetId = extractSheetId(sheetIdRaw);
    const tabNames = ["JADUAL", "jadual", "Jadual", "JADUAL_PERGERAKAN", "SCHEDULE"];
    let csvData: string | null = null;

    for (const tab of tabNames) {
      const encodedTab = encodeURIComponent(tab);
      const endpoints = [
        `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodedTab}`,
        `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&sheet=${encodedTab}`,
        `https://docs.google.com/spreadsheets/d/e/${sheetId}/pub?output=csv&sheet=${encodedTab}`
      ];

      for (const endpoint of endpoints) {
        try {
          const response = await fetch(endpoint, {
            headers: {
              "User-Agent": "Mozilla/5.0 (compatible; FrozenBergerak/1.0)",
              "Accept": "text/csv, text/plain, */*"
            }
          });

          if (response.ok) {
            const text = await response.text();
            if (text && !text.includes("<!DOCTYPE html") && !text.includes("<html") && text.trim().length > 10) {
              csvData = text;
              break;
            }
          }
        } catch {}
      }
      if (csvData) break;
    }

    if (csvData) {
      try {
        const rows = parseCSV(csvData);
        if (rows.length >= 2) {
          const headerRow = rows[0].map(h => h.trim().toUpperCase());
          const findExactOrIncludes = (possibleNames: string[]): number => {
            for (const name of possibleNames) {
              const idx = headerRow.findIndex(h => h === name.toUpperCase() || h.includes(name.toUpperCase()));
              if (idx !== -1) return idx;
            }
            return -1;
          };

          const idIdx = findExactOrIncludes(["ID JADUAL", "ID", "KOD", "NO"]);
          const teamIdx = findExactOrIncludes(["NAMA TEAM", "TEAM", "DRIVER", "NAMA"]);
          const dateIdx = findExactOrIncludes(["TARIKH", "DATE", "HARI"]);
          const timeIdx = findExactOrIncludes(["MASA", "TIME", "WAKTU", "SLOT"]);
          const locIdx = findExactOrIncludes(["KAWASAN", "LOCATION", "LOKASI", "LALUAN"]);
          const notesIdx = findExactOrIncludes(["CATATAN", "NOTES", "NOTA"]);
          const statusIdx = findExactOrIncludes(["STATUS", "KEADAAN"]);

          const schedules: ScheduleRecord[] = [];
          for (let r = 1; r < rows.length; r++) {
            const row = rows[r];
            if (!row || row.length === 0 || row.every(cell => !cell.trim())) continue;
            const id = (idIdx !== -1 && row[idIdx]?.trim()) ? row[idIdx].trim() : `JAD-${r.toString().padStart(2, '0')}`;
            if (deletedIds.includes(id)) continue;

            const rawTeam = (teamIdx !== -1 && row[teamIdx]) ? String(row[teamIdx]).trim() : (row.length > 1 && row[1] ? String(row[1]).trim() : "Team Frozen 1");
            const teamName = String(rawTeam || "").replace(/\bvan\b\s*/gi, "Team ").trim() || "Team Frozen 1";
            const date = (dateIdx !== -1 && row[dateIdx]) ? String(row[dateIdx]).trim() : "Hari Ini";
            const timeSlot = (timeIdx !== -1 && row[timeIdx]) ? String(row[timeIdx]).trim() : "Waktu Operasi";
            const locations = (locIdx !== -1 && row[locIdx]) ? String(row[locIdx]).trim() : "";
            const notes = String((notesIdx !== -1 && row[notesIdx]) ? row[notesIdx] : "").replace(/van\s*/gi, "kenderaan ");
            const status = normalizeScheduleStatus((statusIdx !== -1 && row[statusIdx]?.trim()) ? row[statusIdx].trim() : "Akan Datang");

            if (locations) {
              schedules.push({
                id,
                teamName,
                driverName: teamName,
                date,
                timeSlot,
                locations,
                notes,
                status,
                lastUpdated: new Date().toISOString()
              });
            }
          }

          if (rows.length >= 1) {
            saveSchedule(schedules);
            return {
              schedules,
              source: "google_sheet_jadual",
              webAppStatus: "connected"
            };
          }
        }
      } catch (err) {
        console.warn("Error parsing JADUAL sheet CSV:", err);
      }
    }
  }

  // 3. Strict Live Sync: never serve stale or hardcoded mock schedules if live sources fail
  return {
    schedules: [],
    source: "error",
    webAppStatus: appsScriptError ? "error" : "unconfigured",
    webAppError: appsScriptError || "Gagal menyegerakkan jadual langsung daripada Google Apps Script atau Google Sheets."
  };
}

async function syncToGoogleSheetWebhook(action: string, data: any) {
  const webhookUrl = getAppsScriptUrl();
  if (!webhookUrl) return { success: false, error: "URL Web App belum dikonfigurasi" };
  try {
    const idJadual = data.idJadual || data.id || "JAD-01";
    const namaTeam = data.namaTeam || data.teamName || data.driverName || "Team Frozen 1";
    const tarikh = data.tarikh || data.date || "Hari Ini";
    const masa = data.masa || data.timeSlot || "Waktu Operasi";
    const kawasan = data.kawasan || data.locations || "";
    const catatan = data.catatan || data.notes || "";
    const status = data.status || "Akan Datang";

    const payload = {
      idJadual,
      namaTeam,
      tarikh,
      masa,
      kawasan,
      catatan,
      status,
      action,
      sheetName: "JADUAL",
      timestamp: new Date().toISOString(),
      id: idJadual,
      data: {
        id: idJadual,
        idJadual,
        teamName: namaTeam,
        namaTeam,
        driverName: namaTeam,
        date: tarikh,
        tarikh,
        timeSlot: masa,
        masa,
        locations: kawasan,
        kawasan,
        notes: catatan,
        catatan,
        status
      },
      row: [
        idJadual,
        namaTeam,
        tarikh,
        masa,
        kawasan,
        catatan,
        status
      ]
    };

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
      redirect: "follow"
    });

    const text = await response.text();
    const trimmed = (text || "").trim();

    if (
      trimmed.startsWith("<") ||
      trimmed.toLowerCase().includes("<html") ||
      trimmed.toLowerCase().includes("<!doctype html")
    ) {
      if (trimmed.includes("unable to open the file") || trimmed.includes("Page not found")) {
        return {
          success: false,
          isHtml: true,
          error: "Google Apps Script Web App mengembalikan ralat fail (Page not found / Unable to open). Sila pastikan deployment di Apps Script aktif dengan tetapan 'Who has access: Anyone'."
        };
      }
      return {
        success: false,
        isHtml: true,
        error: "Google Apps Script Web App mengembalikan halaman web HTML. Sila semak tetapan 'Who has access: Anyone' di Google Apps Script."
      };
    }

    try {
      const json = JSON.parse(trimmed);
      return { success: true, data: json };
    } catch {
      return { success: true, raw: trimmed };
    }
  } catch (err: any) {
    console.warn("Google Sheet Webhook notification error:", err);
    return { success: false, error: err.message || "Ralat sambungan ke Google Apps Script Web App." };
  }
}

// Hero Banner Persistent Paths & Helper Functions
const HERO_BANNER_DATA_PATH = path.join(DATA_DIR, "hero-banner.jpg");
const HERO_BANNER_META_PATH = path.join(DATA_DIR, "hero_banner_meta.json");

function getBannerLastModified(): number {
  if (fs.existsSync(HERO_BANNER_DATA_PATH)) {
    try {
      const stat = fs.statSync(HERO_BANNER_DATA_PATH);
      return Math.floor(stat.mtimeMs);
    } catch {}
  }
  const publicPath = path.join(process.cwd(), "public", "hero-banner.jpg");
  if (fs.existsSync(publicPath)) {
    try {
      const stat = fs.statSync(publicPath);
      return Math.floor(stat.mtimeMs);
    } catch {}
  }
  return 0;
}

function getHeroBannerUrl(): string {
  const mtime = getBannerLastModified();
  if (mtime > 0) {
    return `/api/hero-banner?t=${mtime}`;
  }
  return "/api/hero-banner";
}

// Store configuration
const storeConfig = {
  name: "FrozenBergerak",
  tagline: "Makanan Beku Berkualiti Tinggi Terus Ke Rumah Anda",
  whatsappNumber: process.env.WHATSAPP_NUMBER || "60123456789",
  location: "Negeri Sembilan • Selangor • Kuala Lumpur",
  operatingHours: "8:00 PG – 9:00 MLM (Penghantaran bermula 11:00 PG; permintaan hantar awal perlu ditempah sehari sebelumnya)",
  deliveryNotice: "Penghantaran sejuk beku terus ke rumah menggunakan kereta dengan kotak penebat suhu terkawal.",
  get heroBannerUrl(): string {
    return getHeroBannerUrl();
  }
};

interface ParsedProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  originalPrice?: number;
  promoPrice?: number;
  unit: string;
  description: string;
  imageUrl: string;
  cookedImageUrl?: string;
  packagingImageUrl?: string;
  isPopular?: boolean;
  isNew?: boolean;
  inStock: boolean;
  halalCertified: boolean;
  weight?: string;
  storageInfo?: string;
}

interface ParsedPromo {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  originalPrice?: number;
  promoPrice?: number;
  status: string;
  unit?: string;
}

interface ParsedBanner {
  id: string;
  name: string;
  imageUrl: string;
  status: string;
}

// In-memory cache with short TTL (60s)
let cachedProducts: ParsedProduct[] | null = null;
let lastFetchTime = 0;
let cachedPromos: ParsedPromo[] | null = null;
let lastPromoFetchTime = 0;
let cachedSeasonalPromos: ParsedPromo[] | null = null;
let lastSeasonalPromoFetchTime = 0;
let cachedBanners: ParsedBanner[] | null = null;
let lastBannerFetchTime = 0;
const CACHE_TTL_MS = 60 * 1000;

function extractSheetId(raw: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  const pubMatch = trimmed.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)/);
  if (pubMatch && pubMatch[1]) {
    return pubMatch[1];
  }
  return trimmed;
}

function parseCSV(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some(cell => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some(cell => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function formatPriceNumber(val: any): number {
  if (val === undefined || val === null || val === "") return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  const str = String(val || "").trim();
  if (!str || str === "-" || str.toLowerCase() === "n/a" || str.toLowerCase() === "tiada") {
    return 0;
  }
  // Reject if it's accidentally a URL
  if (str.includes("http") || str.includes("drive.google") || str.includes("lh3.") || str.includes(".com") || str.includes("/")) {
    return 0;
  }
  // Remove RM, currency symbols, and convert commas
  const cleaned = String(str || "").replace(/[^0-9.,]/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function sanitizeText(val: string | undefined): string {
  if (!val) return "";
  const str = String(val).trim();
  if (str.startsWith("http://") || str.startsWith("https://") || str.includes("drive.google.com") || str.includes("googleusercontent.com")) {
    return "";
  }
  return str;
}

function getFallbackImageByCategory(category: string, name: string): string {
  const text = `${category} ${name}`.toLowerCase();
  if (text.includes("karipap") || text.includes("pastri") || text.includes("kuih") || text.includes("samosa") || text.includes("popia")) {
    return "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80";
  }
  if (text.includes("kambing") || text.includes("daging") || text.includes("perap") || text.includes("bbq") || text.includes("steak")) {
    return "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80";
  }
  if (text.includes("ayam") || text.includes("chicken") || text.includes("nugget") || text.includes("wing")) {
    return "https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=800&q=80";
  }
  if (text.includes("dim sum") || text.includes("pau") || text.includes("dumpling") || text.includes("sup")) {
    return "https://images.unsplash.com/photo-1496116218417-1a781c1c416c?auto=format&fit=crop&w=800&q=80";
  }
  if (text.includes("udang") || text.includes("ikan") || text.includes("sotong") || text.includes("laut") || text.includes("seafood")) {
    return "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=800&q=80";
  }
  if (text.includes("roti") || text.includes("canai") || text.includes("donut") || text.includes("waffle")) {
    return "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80";
  }
  return "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80";
}

function extractGoogleDriveFileId(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const str = String(rawUrl).trim();
  if (!str) return null;

  // Patterns:
  // 1. /file/d/FILE_ID
  const matchFileD = str.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/);
  if (matchFileD && matchFileD[1]) return matchFileD[1];

  // 2. /d/FILE_ID
  const matchD = str.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (matchD && matchD[1]) return matchD[1];

  // 3. ?id=FILE_ID or &id=FILE_ID
  const matchId = str.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (matchId && matchId[1]) return matchId[1];

  // 4. open?id=FILE_ID
  const matchOpenId = str.match(/id=([a-zA-Z0-9_-]{15,})/);
  if (matchOpenId && matchOpenId[1]) return matchOpenId[1];

  // 5. drive.google.com/thumbnail?id=FILE_ID
  const matchThumbnail = str.match(/thumbnail\?id=([a-zA-Z0-9_-]{15,})/);
  if (matchThumbnail && matchThumbnail[1]) return matchThumbnail[1];

  // 6. Bare ID (25-60 characters alphanumeric)
  if (/^[a-zA-Z0-9_-]{25,60}$/.test(str)) {
    return str;
  }

  return null;
}

function parseOptionalImageUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed === "-" || trimmed.toLowerCase() === "n/a" || trimmed.toLowerCase() === "tiada") {
    return undefined;
  }

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}`;
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  return undefined;
}

export const DEFAULT_SERVER_CATALOG_CSV = `ID,PRODUK,KATEGORI,HARGA,HARGA PROMO,GAMBAR SIAP MASAK,GAMBAR PACKAGING,PENERANGAN,STATUS
FB001,Pau Mini Kacang Merah,Pau,RM 15,,https://drive.google.com/file/d/15bXjrNxiC5quFRZVPPjdbLAUhPdOcJH5/view?usp=drivesdk,https://drive.google.com/file/d/1naFQ3aOaPHVSeY-xmFtkveQ1yyShvilI/view?usp=drivesdk,1 pek 12 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB002,Pau Mini Kaya,Pau,RM 15,,https://drive.google.com/file/d/1Qzkfw0Sa1vjD6mIqVCwiQko2aDXK9Mch/view?usp=drivesdk,https://drive.google.com/file/d/1naFQ3aOaPHVSeY-xmFtkveQ1yyShvilI/view?usp=drivesdk,1 pek 12 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB003,Pau Mini Coklat,Pau,RM 15,,https://drive.google.com/file/d/1vmYXwTk_o-zwuRr5dYAo-5GY5MdQ0dgx/view?usp=drivesdk,https://drive.google.com/file/d/1naFQ3aOaPHVSeY-xmFtkveQ1yyShvilI/view?usp=drivesdk,1 pek 12 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB004,Pau Mini Kelapa,Pau,RM 15,,https://drive.google.com/file/d/1fSnQTTzTrQHe9XU8TVThN8klUnknn1Yj/view?usp=drivesdk,https://drive.google.com/file/d/1naFQ3aOaPHVSeY-xmFtkveQ1yyShvilI/view?usp=drivesdk,1 pek 12 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB005,Pau Gebu Kacang Merah,Pau,RM 15,,https://drive.google.com/file/d/1dX3KeHkBtiEfcClz2KaLDu8PqkyuYjkb/view?usp=drivesdk,https://drive.google.com/file/d/1Pxhk3uHHwTO8DhUb5PC-M6U1fvCyk3bk/view?usp=drivesdk,1 pek 6 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB006,Pau Gebu Kaya,Pau,RM 15,,https://drive.google.com/file/d/1HH8mmv-EZ6mIyIOj6uELHRtoDE8s-0gD/view?usp=drivesdk,https://drive.google.com/file/d/1Pxhk3uHHwTO8DhUb5PC-M6U1fvCyk3bk/view?usp=drivesdk,1 pek 6 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB007,Pau Gebu Coklat,Pau,RM 15,,https://drive.google.com/file/d/1hg5Utg_cfohG8tJCp2SyZGPTXTjgIAI2/view?usp=drivesdk,https://drive.google.com/file/d/1Pxhk3uHHwTO8DhUb5PC-M6U1fvCyk3bk/view?usp=drivesdk,1 pek 6 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB008,Pau Gebu Kelapa,Pau,RM 15,,https://drive.google.com/file/d/1dII4pym0Gm017I_twUZENew_vmyivK9c/view?usp=drivesdk,https://drive.google.com/file/d/1Pxhk3uHHwTO8DhUb5PC-M6U1fvCyk3bk/view?usp=drivesdk,1 pek 6 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB009,Pau Gebu Kari Ayam,Pau,RM 17,,https://drive.google.com/file/d/1rvl0v1E2HzGtjRQyeWS2a3eGkGRlsnmM/view?usp=drivesdk,https://drive.google.com/file/d/1Pxhk3uHHwTO8DhUb5PC-M6U1fvCyk3bk/view?usp=drivesdk,1 pek 6 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB010,Pau Gebu Rendang Ayam,Pau,RM 17,,https://drive.google.com/file/d/169W5_jJf8ngZaYfeTd9s9ycDh5Dw1MHo/view?usp=drivesdk,https://drive.google.com/file/d/1Pxhk3uHHwTO8DhUb5PC-M6U1fvCyk3bk/view?usp=drivesdk,1 pek 6 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB011,Pau Gebu Rendang Daging,Pau,RM 17,,https://drive.google.com/file/d/1BVK70wnykWdOQ19rWw1vRLHc7kCWeTTe/view?usp=drivesdk,https://drive.google.com/file/d/1Pxhk3uHHwTO8DhUb5PC-M6U1fvCyk3bk/view?usp=drivesdk,1 pek 6 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB012,Pau Gebu BBQ Ayam,Pau,RM 17,,https://drive.google.com/file/d/1YZICZN3b1JwWoym8qt-DXnHCyOOQ67xZ/view?usp=drivesdk,https://drive.google.com/file/d/1Pxhk3uHHwTO8DhUb5PC-M6U1fvCyk3bk/view?usp=drivesdk,1 pek 6 biji. Hanya  perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB013,Dimsum Ayam Original,Dimsum,RM 20,,https://drive.google.com/file/d/1opmwCQgnhPjWw6_P8Wbolt3bjT654qZE/view?usp=drivesdk,https://drive.google.com/file/d/1P4ZHD0HfexyYGV79mUXMdP9SEMQQIDLB/view?usp=drivesdk,1 pek 15 biji. Hanya perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB014,Dimsum Ayam Lada Hitam,Dimsum,RM 20,,https://drive.google.com/file/d/1opmwCQgnhPjWw6_P8Wbolt3bjT654qZE/view?usp=drivesdk,https://drive.google.com/file/d/1mVcbBSKKAeCPidfluG70NrSG6k5JM84Q/view?usp=drivesdk,1 pek 15 biji. Hanya perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB015,Dimsum Ayam Jejari Ketam,Dimsum,RM 20,,https://drive.google.com/file/d/1opmwCQgnhPjWw6_P8Wbolt3bjT654qZE/view?usp=drivesdk,https://drive.google.com/file/d/16h3GGf3Km9dUmfyDwrV7TXdfL_FLUKqu/view?usp=drivesdk,1 pek 15 biji. Hanya perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB016,Dimsum Ayam Telur Asin,Dimsum,RM 20,,https://drive.google.com/file/d/1opmwCQgnhPjWw6_P8Wbolt3bjT654qZE/view?usp=drivesdk ,https://drive.google.com/file/d/1PBvffZ6AHpLt_YPZ4WMFqKlEri5Qdfrn/view?usp=drivesdk,1 pek 15 biji. Hanya perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB017,Dimsum Ayam Cendawan Shitake,Dimsum,RM 20,,https://drive.google.com/file/d/1opmwCQgnhPjWw6_P8Wbolt3bjT654qZE/view?usp=drivesdk,https://drive.google.com/file/d/1viA_97_1-saqh0zcSzovbivGcvN0bfqT/view?usp=drivesdk,1 pek 15 biji. Hanya perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB018,Dimsum Ayam Tomyam,Dimsum,RM 20,,https://drive.google.com/file/d/1opmwCQgnhPjWw6_P8Wbolt3bjT654qZE/view?usp=drivesdk,https://drive.google.com/file/d/1jSL9YyDLYrp7YgJJcgpZ0hTzgQvf_QQZ/view?usp=drivesdk,1 pek 15 biji. Hanya perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB019,Dimsum Ayam Sosej,Dimsum,RM 20,,https://drive.google.com/file/d/1opmwCQgnhPjWw6_P8Wbolt3bjT654qZE/view?usp=drivesdk,https://drive.google.com/file/d/1DZSLR1ZWpAnGc68qvu_Op77QtIxv9zag/view?usp=drivesdk,1 pek 15 biji. Hanya perlu dikukus selama 15 minit - 20 minit setelah air mendidih. Sedia untuk dihidang.,AVAILABLE
FB020,Muffin Coklat,Muffin,RM 20,,https://drive.google.com/file/d/1aZkfeUFapfXwHv6DUQUC-XF5kUgdr8sg/view?usp=drivesdk,https://drive.google.com/file/d/1L8-3rnbvgcbBbsBUYsO23aX1r8x6a7VJ/view?usp=drivesdk,1 pek 12 biji. Boleh dinyahbekukan pada suhu bilik selama 20 minit atau dikukus selama 15–20 minit selepas air mendidih. Sedia untuk dihidang.,AVAILABLE
FB021,Muffin Oren,Muffin,RM 20,,https://drive.google.com/file/d/1JC8hpi2aXIB5RFzOpfCdgKWpeLa3hHop/view?usp=drivesdk,https://drive.google.com/file/d/1NGp0OwtcJieJQpHWkQnLWOS-iHPwK061/view?usp=drivesdk,1 pek 12 biji. Boleh dinyahbekukan pada suhu bilik selama 20 minit atau dikukus selama 15–20 minit selepas air mendidih. Sedia untuk dihidang.,AVAILABLE
FB022,Muffin Vanila,Muffin,RM 20,,https://drive.google.com/file/d/17t6qZPEAY2z4mi9LliV-tc1kf6B4FKwx/view?usp=drivesdk,https://drive.google.com/file/d/1hs73RkEOju4iuNrhv8RhyTIFkjOcprdG/view?usp=drivesdk,1 pek 12 biji. Boleh dinyahbekukan pada suhu bilik selama 20 minit atau dikukus selama 15–20 minit selepas air mendidih. Sedia untuk dihidang.,AVAILABLE
FB023,Muffin Pandan,Muffin,RM 20,,https://drive.google.com/file/d/1_gjaE57Ak5_hwaxLjfdDHRuOIsO0CK9n/view?usp=drivesdk,https://drive.google.com/file/d/1SfCfmyRuL6797A7hT9i_3ae3hCVexPCv/view?usp=drivesdk,1 pek 12 biji. Boleh dinyahbekukan pada suhu bilik selama 20 minit atau dikukus selama 15–20 minit selepas air mendidih. Sedia untuk dihidang.,AVAILABLE
FB024,Corndough Jumbo Sosej Cheese,Corndough,RM 30,,https://drive.google.com/file/d/1S9KB9wajjeZufveDwI6C-QeclWqpeWik/view?usp=drivesdk,https://drive.google.com/file/d/1s73EWSXCvgydBHkvReihglcKN82rYPH5/view?usp=drivesdk,"1 pek 5 batang. Penyediaan Corndough Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB025,Corndough Jumbo Fully Cheese,Corndough,RM 32,,https://drive.google.com/file/d/1Pum-oNtiOFoYSwzmgM1KrFzO4uEbFA20/view?usp=drivesdk,https://drive.google.com/file/d/1s73EWSXCvgydBHkvReihglcKN82rYPH5/view?usp=drivesdk,"1 pek 5 batang. Penyediaan Corndough Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB026,Baby Corndough,Corndough,RM 25,,https://drive.google.com/file/d/1eYMcKE8S8n6SNz28gR--LjuVpnVOaCIC/view?usp=drivesdk,https://drive.google.com/file/d/1Z3BouSVMkQ7vVbvxQS_Il7HXHtxcVKD9/view?usp=drivesdk,"1 pek 12 batang. Penyediaan Corndough Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB027,Karipap Pusing Kentang Ayam,Kuih,RM 14,,https://drive.google.com/file/d/1ruoQZ_aVgGZ-1KgJH4FY02wP2df39CcP/view?usp=drivesdk,https://drive.google.com/file/d/1C0fXAL3Uk4QqDBL-TwNVsi9Fj9FCFyRG/view?usp=drivesdk,"1 pek 10 biji. Penyediaan Karipap Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB028,Karipap Pusing Kentang Daging,Kuih,RM 14,,https://drive.google.com/file/d/1z-Oj2BVmS_7tX9BelF9w-L2M3z7a_zQf/view?usp=drivesdk,https://drive.google.com/file/d/1C0fXAL3Uk4QqDBL-TwNVsi9Fj9FCFyRG/view?usp=drivesdk,"1 pek 10 biji. Penyediaan Karipap Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB029,Karipap Pusing Sardin,Kuih,RM 14,,https://drive.google.com/file/d/1LhhDm5eUCtobu2LNcGCRdIvqx60koanN/view?usp=drivesdk,https://drive.google.com/file/d/1C0fXAL3Uk4QqDBL-TwNVsi9Fj9FCFyRG/view?usp=drivesdk,"1 pek 10 biji. Penyediaan Karipap Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB030,Kuih Cucur Badak,Kuih,RM 13,,https://drive.google.com/file/d/1j8mpHVB8dQn6nd39lDi7tJTRLrPNUJ92/view?usp=drivesdk,https://drive.google.com/file/d/10PMcIrtnQbg0I1iXRofdbHKpFJKmpfAL/view?usp=drivesdk,"1 pek 10 biji. Penyediaan Karipap Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB031,Kuih Kasturi / Kuih Kacang Hijau,Kuih,RM 13,,https://drive.google.com/file/d/1xN-eW4HBn47RcaULlja2bdMslJMZHbEW/view?usp=drivesdk,https://drive.google.com/file/d/1OH_Jp15HzuBkv3-Acs4XJ3qmRdYF1eeN/view?usp=drivesdk,"1 pek 10 biji. Penyediaan Karipap Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB032,Kuih Koci (Inti Kelapa),Kuih,RM 13,,https://drive.google.com/file/d/169Cig8bzvDqS-NfvE-IA6jGI1djUfBWJ/view?usp=drivesdk,https://drive.google.com/file/d/1N4embzG0ShaRc6YSl06p2uHXDEVvJu57/view?usp=drivesdk,1 pek 9 biji. Hanya perlu dikukus selamat 10 minit setelah air mendidih. Sedia untuk dihidang,AVAILABLE
FB033,Kuih Vadai / Masalodeh,Kuih,RM 13,,https://drive.google.com/file/d/1ePUUSRLer-rH4WnI6gYuFUak1wFXlzkY/view?usp=drivesdk,https://drive.google.com/file/d/1sNbAn6-YZ8MVGyB7LGsTGPppMzvVSSNZ/view?usp=drivesdk,"1 pek 10 biji. Penyediaan Karipap Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB034,Pulut Panggang (Inti Kelapa),Kuih,RM 17,,https://drive.google.com/file/d/1jjXW2YLgbSM6coTBOt1-xS2E-31kJnQb/view?usp=drivesdk,https://drive.google.com/file/d/1sNbAn6-YZ8MVGyB7LGsTGPppMzvVSSNZ/view?usp=drivesdk,"1 pek 10 biji. Penyediaan Pulut Panggang Frozen

Pan/ Goreng: Nyah beku dahulu, kemudian panaskan di atas kuali dengan api sederhana tanpa minyak/sedikit minyak sehingga panas sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB035,Kuih Samosa Kentang Daging,Kuih,RM 17,,https://drive.google.com/file/d/1TnCM6FrCEappMSBj5WTmkbva1b76V7zi/view?usp=drivesdk,https://drive.google.com/file/d/1VJIdKuVjFrQf1fEbxM-J97Yquqi56vTw/view?usp=drivesdk,"1 pek 10 biji. Penyediaan Samosa Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB036,Mini Murtabak Ayam,Kuih,RM 21,,https://drive.google.com/file/d/1ZeQP80NWkVoJZzlseXy_Tym3VbVOFQIQ/view?usp=drivesdk,https://drive.google.com/file/d/1Fkjx7HkOUyw-O10Hd-uUxWY_AWrjgGbP/view?usp=drivesdk,"1 pek 12 biji. Penyediaan Murtabak Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB037,Mini Murtabak Daging,Kuih,RM 21,,https://drive.google.com/file/d/1Op5ZaU9qFVq_OEXrut06QrHqd_t6HfEe/view?usp=drivesdk,https://drive.google.com/file/d/1Fkjx7HkOUyw-O10Hd-uUxWY_AWrjgGbP/view?usp=drivesdk,"1 pek 12 biji. Penyediaan Murtabak Frozen

Goreng: Nyah beku dahulu, kemudian goreng dalam minyak yang telah dipanaskan sehingga keemasan dan masak sekata.

Air Fryer: Masak terus daripada keadaan beku pada suhu 180°C selama 10–15 minit atau sehingga keemasan. Masa mungkin berbeza mengikut jenis air fryer.

Sedia untuk dihidang.",AVAILABLE
FB038,Popia Carbonara Original,Popia,RM 17,,https://drive.google.com/file/d/1F9-a4hktsn_si-Ov_5dyEa0js8-R6Bga/view?usp=drivesdk,https://drive.google.com/file/d/13gSZMEOnHaCR8uZriO9Ia6zrhHkglEnq/view?usp=drivesdk,"1 pek 8 keping. Tidak perlu nyahbeku, terus goreng dalam minyak masak yang telah dipanaskan sehingga keemasan dan masak sekata.",AVAILABLE
FB039,Popia Carbonara Daging,Popia,RM 17,,https://drive.google.com/file/d/1q8m4Bec_TklsArrb3GBOVGrRQru873m8/view?usp=drivesdk,https://drive.google.com/file/d/13gSZMEOnHaCR8uZriO9Ia6zrhHkglEnq/view?usp=drivesdk,"1 pek 8 keping. Tidak perlu nyahbeku, terus goreng dalam minyak masak yang telah dipanaskan sehingga keemasan dan masak sekata.",AVAILABLE
FB040,Popia Jejari Ketam Berkeju,Popia,RM 17,,https://drive.google.com/file/d/1r_czEBs9wnhkEPo9QSPm_Osyj3LXawEJ/view?usp=drivesdk,https://drive.google.com/file/d/13gSZMEOnHaCR8uZriO9Ia6zrhHkglEnq/view?usp=drivesdk,"1 pek 8 keping. Tidak perlu nyahbeku, terus goreng dalam minyak masak yang telah dipanaskan sehingga keemasan dan masak sekata.",AVAILABLE
FB041,Popia Sayuran Berkeju,Popia,RM 17,,https://drive.google.com/file/d/1_Vwy1AAFkJSctgtnupjTNIINi4WkRDlq/view?usp=drivesdk,https://drive.google.com/file/d/13gSZMEOnHaCR8uZriO9Ia6zrhHkglEnq/view?usp=drivesdk,"1 pek 8 keping. Tidak perlu nyahbeku, terus goreng dalam minyak masak yang telah dipanaskan sehingga keemasan dan masak sekata.",AVAILABLE`;

async function fetchServerTabCsv(sheetId: string, tabAliases: string[], allowDefaultSheet = false): Promise<string | null> {
  const endpoints: string[] = [];

  for (const tab of tabAliases) {
    const encodedTab = encodeURIComponent(tab);
    endpoints.push(
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodedTab}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&sheet=${encodedTab}`,
      `https://docs.google.com/spreadsheets/d/e/${sheetId}/pub?output=csv&sheet=${encodedTab}`
    );
  }

  if (allowDefaultSheet) {
    endpoints.push(
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`,
      `https://docs.google.com/spreadsheets/d/e/${sheetId}/pub?output=csv`
    );
  }

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; FrozenBergerak/1.0)",
          "Accept": "text/csv, text/plain, */*"
        }
      });

      if (response.ok) {
        const text = await response.text();
        if (text && !text.includes("<!DOCTYPE html") && !text.includes("<html") && text.trim().length > 10) {
          return text;
        }
      }
    } catch {
      // try next endpoint
    }
  }

  return null;
}

function findServerHeaderRowIndex(rows: string[][]): number {
  const limit = Math.min(rows.length, 5);
  for (let r = 0; r < limit; r++) {
    const row = rows[r].map(h => (h || "").trim().toUpperCase());
    const matches = row.some(h =>
      /^(id|kod|code|no|id promo|id produk|produk|nama|name|item|tajuk|title|tajuk promo|nama promo|kategori|category|jenis|harga|price|gambar|image|foto|photo|status|stok|promo)/i.test(h)
    );
    if (matches) return r;
  }
  return 0;
}

function parseServerTabRows(
  rows: string[][],
  tabType: "produk" | "alltimepromo" | "seasonal"
): ParsedProduct[] {
  if (!rows || rows.length === 0) return [];
  const headerIdx = findServerHeaderRowIndex(rows);
  const headerRow = rows[headerIdx].map(h => (h || "").trim().toUpperCase());

  const findExactOrIncludes = (possibleNames: string[], excludeWords: string[] = []): number => {
    for (const name of possibleNames) {
      const idx = headerRow.findIndex(h => h === name.toUpperCase());
      if (idx !== -1) return idx;
    }
    for (const name of possibleNames) {
      const idx = headerRow.findIndex(h => {
        const matches = h.includes(name.toUpperCase());
        const excluded = excludeWords.some(w => h.includes(w.toUpperCase()));
        return matches && !excluded;
      });
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const isHeaderRow = headerRow.some(h =>
    /^(id|kod|code|no|id promo|id produk|produk|nama|name|item|tajuk|title|tajuk promo|nama promo|kategori|category|jenis|harga|price|gambar|image|foto|photo|status|stok|promo)/i.test(h)
  );

  const startRow = isHeaderRow ? headerIdx + 1 : 0;

  // Flexible column matching with Column Index Fallback
  // Column A = ID/Code, Column B = Name, Column C = Category/Promo, Column D = Price, Column E = Image
  let idIdx = isHeaderRow ? findExactOrIncludes(["ID", "KOD", "CODE", "NO", "ITEM ID", "PROMO ID", "ID PRODUK", "KOD PRODUK", "SKU"]) : -1;
  if (idIdx === -1) idIdx = 0; // Fallback to Column A

  let nameIdx = isHeaderRow ? findExactOrIncludes(["PRODUK", "NAMA PRODUK", "NAMA", "PRODUCT", "PRODUCT NAME", "ITEM", "ITEM NAME", "TAJUK", "TITLE", "TAJUK PROMO", "NAMA PROMO"]) : -1;
  if (nameIdx === -1) nameIdx = 1; // Fallback to Column B

  let catIdx = isHeaderRow ? findExactOrIncludes(["KATEGORI", "CATEGORY", "JENIS", "KUMPULAN", "SEGMEN", "TYPE", "TAG", "SEASONAL"], ["HARGA", "ID", "GAMBAR", "TAJUK"]) : -1;
  if (catIdx === -1 && tabType === "produk") catIdx = 2; // Fallback to Column C only on Produk tab

  let priceIdx = isHeaderRow ? findExactOrIncludes(["HARGA", "PRICE", "HARGA ASAL", "HARGA BIASA", "HARGA (RM)", "HARGA RM", "RATE"], ["PROMO", "DISKAUN"]) : -1;
  if (priceIdx === -1) priceIdx = 3; // Fallback to Column D

  const promoPriceIdx = isHeaderRow ? findExactOrIncludes(["HARGA PROMO", "PROMO PRICE", "HARGA DISKAUN", "DISKAUN", "HARGA TAWARAN", "HARGA PROMOSI"]) : -1;

  let imageIdx = isHeaderRow ? findExactOrIncludes(["GAMBAR", "IMAGE", "FOTO", "PHOTO", "PICTURE", "URL", "LINK", "LINK GAMBAR", "URL GAMBAR"]) : -1;
  if (imageIdx === -1) imageIdx = 4; // Fallback to Column E

  const cookedImageIdx = isHeaderRow ? findExactOrIncludes(["GAMBAR SIAP MASAK", "GAMBAR MASAK", "COOKED IMAGE", "GAMBAR 1"]) : -1;
  const packagingImageIdx = isHeaderRow ? findExactOrIncludes(["GAMBAR PACKAGING", "GAMBAR PACK", "PACKAGING IMAGE", "GAMBAR 2"]) : -1;

  let descIdx = isHeaderRow ? findExactOrIncludes(["PENERANGAN", "DESCRIPTION", "DESKRIPSI", "NOTA", "MAKLUMAT", "DETAILS", "INFO", "CARA MASAK"]) : -1;
  if (descIdx === -1 && headerRow.length > 5) descIdx = 5; // Column F fallback

  let statusIdx = isHeaderRow ? findExactOrIncludes(["STATUS", "AVAILABILITY", "STOK", "STOCK", "STATE", "KEADAAN"]) : -1;
  if (statusIdx === -1 && headerRow.length > 6) statusIdx = 6; // Column G fallback

  const products: ParsedProduct[] = [];

  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0 || row.every(cell => !cell.trim())) continue;

    let rawName = (nameIdx !== -1 && row[nameIdx]?.trim()) ? row[nameIdx].trim() : "";
    if (!rawName && row[1]?.trim()) {
      rawName = row[1].trim();
    }
    if (!rawName) continue;

    if (["PRODUK", "PRODUCT", "NAMA", "NAME", "TAJUK", "TITLE", "ITEM"].includes(rawName.toUpperCase())) {
      continue;
    }

    let rawId = (idIdx !== -1 && row[idIdx]?.trim()) ? row[idIdx].trim() : (row[0]?.trim() || "");
    if (!rawId || ["ID", "KOD", "CODE", "NO"].includes(rawId.toUpperCase())) {
      const prefix = tabType === "seasonal" ? "SEA" : tabType === "alltimepromo" ? "ATP" : "FB";
      rawId = `${prefix}-${String(r).padStart(3, "0")}`;
    }

    let rawCategory = (catIdx !== -1 && row[catIdx]?.trim()) ? row[catIdx].trim() : (tabType === "produk" ? (row[2]?.trim() || "") : "");
    if (!rawCategory || ["KATEGORI", "CATEGORY", "JENIS"].includes(rawCategory.toUpperCase())) {
      if (tabType === "alltimepromo") {
        rawCategory = "All Time Promo";
      } else if (tabType === "seasonal") {
        rawCategory = "PROMOSI BERMUSIM";
      } else {
        rawCategory = "Lain-lain";
      }
    }

    const rawPriceVal = priceIdx !== -1 ? formatPriceNumber(row[priceIdx]) : (row[3] ? formatPriceNumber(row[3]) : 0);
    const rawPromoPriceVal = promoPriceIdx !== -1 ? formatPriceNumber(row[promoPriceIdx]) : 0;

    let finalPrice = rawPriceVal;
    let origPrice: number | undefined = undefined;
    let promPrice: number | undefined = undefined;

    if (rawPromoPriceVal > 0 && rawPriceVal > 0 && rawPromoPriceVal < rawPriceVal) {
      finalPrice = rawPromoPriceVal;
      origPrice = rawPriceVal;
      promPrice = rawPromoPriceVal;
    } else if (tabType === "alltimepromo" || tabType === "seasonal") {
      finalPrice = rawPriceVal;
      promPrice = rawPriceVal;
    }

    const rawCookedImage = cookedImageIdx !== -1 ? parseOptionalImageUrl(row[cookedImageIdx]) : undefined;
    const rawPackagingImage = packagingImageIdx !== -1 ? parseOptionalImageUrl(row[packagingImageIdx]) : undefined;
    const rawGeneralImage = imageIdx !== -1 ? parseOptionalImageUrl(row[imageIdx]) : (row[4] ? parseOptionalImageUrl(row[4]) : undefined);

    const primaryImage = rawCookedImage || rawGeneralImage || rawPackagingImage || getFallbackImageByCategory(rawCategory, rawName);

    const rawDesc = (descIdx !== -1 && row[descIdx]?.trim()) ? sanitizeText(row[descIdx]) : (row[5]?.trim() ? sanitizeText(row[5]) : "");
    const rawStatus = (statusIdx !== -1 && row[statusIdx]?.trim()) ? row[statusIdx].trim().toLowerCase() : (row[6]?.trim().toLowerCase() || "available");

    const inStock =
      rawStatus === "" ||
      rawStatus.includes("avail") ||
      rawStatus.includes("ada") ||
      rawStatus.includes("ready") ||
      rawStatus.includes("aktif") ||
      rawStatus.includes("active") ||
      rawStatus === "1" ||
      rawStatus === "ya" ||
      rawStatus === "yes" ||
      (!rawStatus.includes("habis") && !rawStatus.includes("out") && !rawStatus.includes("tidak") && !rawStatus.includes("inactive") && !rawStatus.includes("tamat") && !rawStatus.includes("batal"));

    products.push({
      id: rawId,
      name: rawName,
      category: rawCategory,
      price: finalPrice,
      originalPrice: origPrice,
      promoPrice: promPrice,
      unit: rawName.toLowerCase().includes("pek") ? "" : "1 pek",
      description: rawDesc || (tabType === "seasonal" ? "Promosi bermusim istimewa FrozenBergerak." : tabType === "alltimepromo" ? "Tawaran All Time Promo FrozenBergerak." : "Makanan sejuk beku berkualiti tinggi dari FrozenBergerak."),
      imageUrl: primaryImage,
      cookedImageUrl: rawCookedImage,
      packagingImageUrl: rawPackagingImage,
      isPopular: tabType !== "produk" || promPrice !== undefined || r <= 4,
      isNew: tabType === "seasonal" || r === 1,
      inStock,
      halalCertified: true,
      storageInfo: "Simpan pada suhu sejuk beku (-18°C). Nyahbeku sebelum memasak."
    });
  }

  return products;
}

function mergeServerProducts(
  produkList: ParsedProduct[],
  alltimeList: ParsedProduct[],
  seasonalList: ParsedProduct[]
): ParsedProduct[] {
  const merged: ParsedProduct[] = [...produkList];

  const addOrUpdate = (item: ParsedProduct, defaultCategory: string) => {
    const existingIdx = merged.findIndex(
      (m) =>
        (m.id && item.id && m.id.toLowerCase() === item.id.toLowerCase()) ||
        (m.name && item.name && m.name.trim().toLowerCase() === item.name.trim().toLowerCase())
    );

    if (existingIdx !== -1) {
      const current = merged[existingIdx];
      merged[existingIdx] = {
        ...current,
        promoPrice: item.promoPrice || current.promoPrice || item.price,
        originalPrice: current.originalPrice || current.price,
        price: item.promoPrice || item.price || current.price,
        isPopular: true,
        imageUrl: current.imageUrl || item.imageUrl,
        cookedImageUrl: current.cookedImageUrl || item.cookedImageUrl,
        packagingImageUrl: current.packagingImageUrl || item.packagingImageUrl
      };
    } else {
      merged.push({
        ...item,
        category: item.category || defaultCategory,
        isPopular: true
      });
    }
  };

  alltimeList.forEach(it => addOrUpdate(it, "All Time Promo"));
  seasonalList.forEach(it => addOrUpdate(it, "PROMOSI BERMUSIM"));

  return merged;
}

async function fetchAppsScriptActionJson(
  action: "getProducts" | "getPromos" | "getSeasonalPromos" | "getAll" | "getTeamAccess" | "checkTeamAccess" | string,
  extraQuery = ""
): Promise<any | null> {
  const webAppUrl = getAppsScriptUrl();
  if (!webAppUrl) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`${webAppUrl}?action=${encodeURIComponent(action)}${extraQuery}&_t=${Date.now()}`, {
        method: "GET",
        headers: {
          "Accept": "application/json, text/plain, */*",
          "Cache-Control": "no-cache"
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
        redirect: "follow"
      });
      if (!response.ok) continue;
      const text = (await response.text()).trim();
      if (!text || text.startsWith("<") || text.toLowerCase().includes("<html")) continue;
      return JSON.parse(text);
    } catch {
      // retry once on timeout / transient GAS cold start
    }
  }
  return null;
}

async function fetchProductsFromGoogleSheet(
  forceRefresh = false,
  customSheetIdOrUrl?: string
): Promise<{ products: ParsedProduct[]; source: string }> {
  const sheetIdRaw = customSheetIdOrUrl || process.env.GOOGLE_SHEET_ID;
  const now = Date.now();

  if (!forceRefresh && cachedProducts && (now - lastFetchTime < CACHE_TTL_MS)) {
    return { products: cachedProducts, source: "cache" };
  }

  // Try Google Apps Script Web App (?action=getProducts) if no custom sheet override was passed
  if (!customSheetIdOrUrl) {
    const gasJson = await fetchAppsScriptActionJson("getProducts");
    const gasProducts = Array.isArray(gasJson?.products) ? gasJson.products : (Array.isArray(gasJson) && gasJson.length > 0 && gasJson[0]?.name ? gasJson : null);
    if (Array.isArray(gasProducts) && gasProducts.length > 0) {
      cachedProducts = gasProducts;
      lastFetchTime = now;
      return { products: gasProducts, source: "google_apps_script" };
    }
  }

  // If no sheet ID is provided, load the default parsed products
  if (!sheetIdRaw || !sheetIdRaw.trim()) {
    if (!cachedProducts || forceRefresh) {
      const defaultRows = parseCSV(DEFAULT_SERVER_CATALOG_CSV);
      cachedProducts = parseServerTabRows(defaultRows, "produk");
      lastFetchTime = now;
    }
    return { products: cachedProducts, source: "default_catalog" };
  }

  const sheetId = extractSheetId(sheetIdRaw);

  let produkItems: ParsedProduct[] = [];
  let alltimeItems: ParsedProduct[] = [];
  let seasonalItems: ParsedProduct[] = [];

  // Tab 1: Fetch Produk tab independently
  try {
    const csv = await fetchServerTabCsv(
      sheetId,
      ["Produk", "PRODUK", "produk", "Products", "Sheet1", "Catalog", "Katalog"],
      true
    );
    if (csv) {
      const rows = parseCSV(csv);
      produkItems = parseServerTabRows(rows, "produk");
    }
  } catch (e: any) {
    console.warn("Server error fetching Produk tab (handled safely):", e?.message || e);
    produkItems = [];
  }

  // Tab 2: Fetch Alltimepromo tab independently
  try {
    const csv = await fetchServerTabCsv(sheetId, [
      "Alltimepromo",
      "All Time Promo",
      "ALL TIME PROMO",
      "alltimepromo",
      "ALLTIMEPROMO",
      "AllTimePromo",
      "Alltime Promo",
      "All-Time Promo",
      "All_Time_Promo"
    ]);
    if (csv) {
      const rows = parseCSV(csv);
      alltimeItems = parseServerTabRows(rows, "alltimepromo");
    }
  } catch (e: any) {
    console.warn("Server error fetching Alltimepromo tab (handled safely):", e?.message || e);
    alltimeItems = [];
  }

  // Tab 3: Fetch Seasonal tab independently
  try {
    const csv = await fetchServerTabCsv(sheetId, [
      "Seasonal",
      "SEASONAL",
      "seasonal",
      "Seasonalpromo",
      "Seasonal Promo",
      "SEASONAL PROMO",
      "seasonalpromo",
      "SEASONALPROMO",
      "SeasonalPromo",
      "Promosi Musiman",
      "PROMOSI MUSIMAN",
      "Musiman",
      "MUSIMAN"
    ]);
    if (csv) {
      const rows = parseCSV(csv);
      seasonalItems = parseServerTabRows(rows, "seasonal");
    }
  } catch (e: any) {
    console.warn("Server error fetching Seasonal tab (handled safely):", e?.message || e);
    seasonalItems = [];
  }

  // Merge all valid items into the main catalog display
  let mergedProducts = mergeServerProducts(produkItems, alltimeItems, seasonalItems);

  if (mergedProducts.length === 0) {
    // If all tabs returned empty or failed, fallback to default catalog to avoid crashing the app
    console.warn(`Tiada produk ditemui dalam Google Sheet (${sheetId}). Menggunakan katalog lalai.`);
    if (!cachedProducts) {
      const defaultRows = parseCSV(DEFAULT_SERVER_CATALOG_CSV);
      cachedProducts = parseServerTabRows(defaultRows, "produk");
      lastFetchTime = now;
    }
    return { products: cachedProducts, source: "default_catalog_fallback" };
  }

  cachedProducts = mergedProducts;
  lastFetchTime = now;

  return { products: mergedProducts, source: "google_sheet" };
}

async function fetchPromosFromGoogleSheet(forceRefresh = false): Promise<{ promos: ParsedPromo[]; source: string }> {
  const now = Date.now();

  if (!forceRefresh && cachedPromos && (now - lastPromoFetchTime < CACHE_TTL_MS)) {
    return { promos: cachedPromos, source: "cache" };
  }

  // Try Google Apps Script Web App (?action=getPromos)
  const gasJson = await fetchAppsScriptActionJson("getPromos");
  const gasPromos = Array.isArray(gasJson?.promos) ? gasJson.promos : null;
  if (Array.isArray(gasPromos) && gasPromos.length > 0) {
    cachedPromos = gasPromos;
    lastPromoFetchTime = now;
    return { promos: gasPromos, source: "google_apps_script" };
  }
  if (gasJson && gasJson.success === true && Array.isArray(gasPromos) && gasPromos.length === 0) {
    cachedPromos = [];
    lastPromoFetchTime = now;
    return { promos: [], source: "google_apps_script_empty" };
  }

  // Fallback to ?action=getAll in case single-action endpoint had a cold glitch
  const gasAllJson = await fetchAppsScriptActionJson("getAll");
  const gasAllPromos = Array.isArray(gasAllJson?.promos) ? gasAllJson.promos : null;
  if (Array.isArray(gasAllPromos) && gasAllPromos.length > 0) {
    cachedPromos = gasAllPromos;
    lastPromoFetchTime = now;
    return { promos: gasAllPromos, source: "google_apps_script_unified" };
  }

  const sheetIdRaw = process.env.GOOGLE_SHEET_ID || "1c4gL_FAsy5nuw_LQWq4djNA58kGpY1kQoVhDoT3w2Fw";
  if (!sheetIdRaw || !sheetIdRaw.trim()) {
    if (cachedPromos && cachedPromos.length > 0) {
      return { promos: cachedPromos, source: "stale_cache" };
    }
    return { promos: [], source: "none" };
  }

  const sheetId = extractSheetId(sheetIdRaw);

// Attempt to fetch from tab names: "Alltimepromo", "All Time Promo", etc.
  const tabNames = [
    "Alltimepromo",
    "All Time Promo",
    "ALL TIME PROMO",
    "alltimepromo",
    "ALLTIMEPROMO",
    "AllTimePromo",
    "Alltime Promo",
    "all time promo",
    "All-Time Promo",
    "All_Time_Promo",
    "All Time Promos",
    "AllTimePromos"
  ];
  let csvData: string | null = null;

  for (const tab of tabNames) {
    const encodedTab = encodeURIComponent(tab);
    const endpoints = [
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodedTab}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&sheet=${encodedTab}`,
      `https://docs.google.com/spreadsheets/d/e/${sheetId}/pub?output=csv&sheet=${encodedTab}`
    ];

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; FrozenBergerak/1.0)",
            "Accept": "text/csv, text/plain, */*"
          }
        });

        if (response.ok) {
          const text = await response.text();
          if (text && !text.includes("<!DOCTYPE html") && !text.includes("<html") && text.trim().length > 10) {
            csvData = text;
            break;
          }
        }
      } catch {
        // try next endpoint
      }
    }
    if (csvData) break;
  }

  if (!csvData) {
    if (cachedPromos && cachedPromos.length > 0) {
      return { promos: cachedPromos, source: "stale_cache" };
    }
    // No dedicated Alltimepromo tab found — do not fall back to regular discounted products
    cachedPromos = [];
    lastPromoFetchTime = now;
    return { promos: [], source: "alltimepromo_sheet" };
  }

  const rows = parseCSV(csvData);
  if (rows.length < 2) {
    return { promos: [], source: "alltimepromo_sheet" };
  }

  const headerIdx = findServerHeaderRowIndex(rows);
  const headerRow = rows[headerIdx].map(h => h.trim().toUpperCase());

  const findExactOrIncludes = (possibleNames: string[], excludeWords: string[] = []): number => {
    for (const name of possibleNames) {
      const idx = headerRow.findIndex(h => h === name.toUpperCase());
      if (idx !== -1) return idx;
    }
    for (const name of possibleNames) {
      const idx = headerRow.findIndex(h => {
        const matches = h.includes(name.toUpperCase());
        const excluded = excludeWords.some(w => h.includes(w.toUpperCase()));
        return matches && !excluded;
      });
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idIdx = findExactOrIncludes(["ID PROMO", "ID", "KOD", "NO", "CODE", "KOD PRODUK", "ID PRODUK", "PROMO ID", "ITEM ID"]);
  const titleIdx = findExactOrIncludes(["TAJUK PROMO", "TAJUK", "NAMA PROMO", "NAMA PRODUK", "PRODUK", "NAMA", "TITLE", "ITEM", "PRODUCT NAME", "PRODUCT"]);
  const descIdx = findExactOrIncludes(["PENERANGAN", "DESCRIPTION", "DESKRIPSI", "INFO", "MAKLUMAT", "NOTA", "DETAILS", "CATATAN"]);
  const imageIdx = findExactOrIncludes(["GAMBAR PROMO", "GAMBAR SIAP MASAK", "GAMBAR PACKAGING", "GAMBAR", "IMAGE", "FOTO", "LINK GAMBAR", "URL GAMBAR", "PICTURE", "URL", "LINK", "PHOTO"]);
  const originalPriceIdx = findExactOrIncludes(["HARGA ASAL", "HARGA SEBELUM", "HARGA BIASA", "ORIGINAL PRICE", "HARGA (RM)", "HARGA RM", "HARGA", "PRICE"], ["PROMO", "DISKAUN"]);
  const promoPriceIdx = findExactOrIncludes(["HARGA PROMO", "HARGA DISKAUN", "HARGA TAWARAN", "PROMO PRICE", "PROMO", "DISKAUN", "HARGA PROMOSI"]);
  const statusIdx = findExactOrIncludes(["STATUS", "KEADAAN", "STATE", "ACTIVE", "STATUS PROMO", "STATUS STOK", "STOK"]);
  const unitIdx = findExactOrIncludes(["UNIT", "KUANTITI", "PEK", "PACK", "KUANTITI/PEK", "BERAT", "WEIGHT"]);

  const promos: ParsedPromo[] = [];

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0 || row.every(cell => !cell.trim())) continue;

    const rawStatus = (statusIdx !== -1 && row[statusIdx]?.trim()) ? row[statusIdx].trim() : "Aktif";
    const statusNormalized = rawStatus.toLowerCase();

    // Check inactive status
    const isInactive = statusNormalized.includes("tidak") || 
                       statusNormalized.includes("inactive") || 
                       statusNormalized.includes("habis") || 
                       statusNormalized.includes("out") || 
                       statusNormalized.includes("tamat") || 
                       statusNormalized.includes("expired") || 
                       statusNormalized.includes("batal") || 
                       statusNormalized === "off" || 
                       statusNormalized === "no" || 
                       statusNormalized === "false" || 
                       statusNormalized === "0";

    // Matches "Aktif", "Active", "AVAILABLE", "Ada", "Ya", "Yes", "On", "1", or any active status
    const isAktif = !isInactive && (
      statusNormalized.includes("aktif") ||
      statusNormalized.includes("active") ||
      statusNormalized.includes("avail") ||
      statusNormalized.includes("ada") ||
      statusNormalized === "ya" ||
      statusNormalized === "yes" ||
      statusNormalized === "true" ||
      statusNormalized === "1" ||
      statusNormalized === "on" ||
      statusNormalized === ""
    );

    if (!isAktif) {
      continue;
    }

    const rawTitle = (titleIdx !== -1 && row[titleIdx]?.trim()) ? row[titleIdx].trim() : "";
    if (!rawTitle) continue;

    const rawId = (idIdx !== -1 && row[idIdx]?.trim()) ? row[idIdx].trim() : `PROMO-${String(r).padStart(2, '0')}`;
    const rawDesc = (descIdx !== -1 && row[descIdx]?.trim()) ? sanitizeText(row[descIdx]) : "";
    const rawImage = imageIdx !== -1 ? parseOptionalImageUrl(row[imageIdx]) : undefined;
    const rawOriginalPrice = (originalPriceIdx !== -1 && row[originalPriceIdx]) ? formatPriceNumber(row[originalPriceIdx]) : 0;
    const rawPromoPrice = (promoPriceIdx !== -1 && row[promoPriceIdx]) ? formatPriceNumber(row[promoPriceIdx]) : 0;
    const rawUnit = (unitIdx !== -1 && row[unitIdx]?.trim()) ? sanitizeText(row[unitIdx]) : "1 pek";

    const finalImage = rawImage || getFallbackImageByCategory("promo", rawTitle);

    promos.push({
      id: rawId,
      title: rawTitle,
      description: rawDesc || `Promosi istimewa FrozenBergerak berkualiti tinggi. Sedia ditempah terus ke WhatsApp!`,
      imageUrl: finalImage,
      originalPrice: rawOriginalPrice > 0 ? rawOriginalPrice : undefined,
      promoPrice: rawPromoPrice > 0 ? rawPromoPrice : (rawOriginalPrice > 0 ? rawOriginalPrice : undefined),
      status: rawStatus,
      unit: rawUnit
    });
  }

  cachedPromos = promos;
  lastPromoFetchTime = now;

  return { promos, source: "alltimepromo_sheet" };
}

async function fetchSeasonalPromosFromGoogleSheet(forceRefresh = false): Promise<{ promos: ParsedPromo[]; source: string }> {
  const now = Date.now();

  if (!forceRefresh && cachedSeasonalPromos && (now - lastSeasonalPromoFetchTime < CACHE_TTL_MS)) {
    return { promos: cachedSeasonalPromos, source: "cache" };
  }

  // Try Google Apps Script Web App (?action=getSeasonalPromos)
  const gasJson = await fetchAppsScriptActionJson("getSeasonalPromos");
  const gasSeasonal = Array.isArray(gasJson?.seasonalPromos) ? gasJson.seasonalPromos : (Array.isArray(gasJson?.promos) ? gasJson.promos : null);
  if (Array.isArray(gasSeasonal) && gasSeasonal.length > 0) {
    cachedSeasonalPromos = gasSeasonal;
    lastSeasonalPromoFetchTime = now;
    return { promos: gasSeasonal, source: "google_apps_script" };
  }
  if (gasJson && gasJson.success === true && Array.isArray(gasSeasonal) && gasSeasonal.length === 0) {
    cachedSeasonalPromos = [];
    lastSeasonalPromoFetchTime = now;
    return { promos: [], source: "google_apps_script_empty" };
  }

  const sheetIdRaw = process.env.GOOGLE_SHEET_ID || "1c4gL_FAsy5nuw_LQWq4djNA58kGpY1kQoVhDoT3w2Fw";
  if (!sheetIdRaw || !sheetIdRaw.trim()) {
    if (cachedSeasonalPromos && cachedSeasonalPromos.length > 0) {
      return { promos: cachedSeasonalPromos, source: "stale_cache" };
    }
    return { promos: [], source: "none" };
  }

  const sheetId = extractSheetId(sheetIdRaw);

  const tabNames = [
    "Seasonalpromo",
    "Seasonal Promo",
    "SEASONAL PROMO",
    "seasonalpromo",
    "SEASONALPROMO",
    "SeasonalPromo",
    "Seasonal Promos",
    "seasonal promos",
    "Promosi Musiman",
    "PROMOSI MUSIMAN",
    "promosi musiman",
    "Musiman",
    "MUSIMAN",
    "Seasonal",
    "SEASONAL",
    "seasonal"
  ];
  let csvData: string | null = null;

  for (const tab of tabNames) {
    const encodedTab = encodeURIComponent(tab);
    const endpoints = [
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodedTab}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&sheet=${encodedTab}`,
      `https://docs.google.com/spreadsheets/d/e/${sheetId}/pub?output=csv&sheet=${encodedTab}`
    ];

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; FrozenBergerak/1.0)",
            "Accept": "text/csv, text/plain, */*"
          }
        });

        if (response.ok) {
          const text = await response.text();
          if (text && !text.includes("<!DOCTYPE html") && !text.includes("<html") && text.trim().length > 10) {
            csvData = text;
            break;
          }
        }
      } catch {
        // try next endpoint
      }
    }
    if (csvData) break;
  }

  if (!csvData) {
    // If no dedicated Seasonalpromo tab in Google Sheet, check if any product is categorized as Seasonal
    try {
      const { products } = await fetchProductsFromGoogleSheet(forceRefresh);
      const fallbackPromos: ParsedPromo[] = products
        .filter(p => {
          const catLower = (p.category || "").toLowerCase();
          return catLower.includes("seasonal") || catLower.includes("musiman");
        })
        .map(p => ({
          id: p.id,
          title: p.name,
          description: p.description,
          imageUrl: p.cookedImageUrl || p.imageUrl || p.packagingImageUrl,
          originalPrice: p.originalPrice,
          promoPrice: p.promoPrice,
          status: p.inStock ? "Aktif" : "Habis",
          unit: p.unit
        }));
      cachedSeasonalPromos = fallbackPromos;
      lastSeasonalPromoFetchTime = now;
      return { promos: fallbackPromos, source: fallbackPromos.length > 0 ? "products_seasonal_category" : "empty" };
    } catch {
      return { promos: [], source: "empty" };
    }
  }

  const rows = parseCSV(csvData);
  if (rows.length < 2) {
    return { promos: [], source: "empty" };
  }

  const headerIdx = findServerHeaderRowIndex(rows);
  const headerRow = rows[headerIdx].map(h => h.trim().toUpperCase());

  // Distinguish if Google Sheets returned a dedicated promo tab or fell back to the main products table
  const isDedicatedPromoTab = headerRow.some(h => 
    h.includes("TAJUK PROMO") || h.includes("NAMA PROMO") || h.includes("ID PROMO") || h.includes("GAMBAR PROMO") || h.includes("PROMO ID")
  );
  const isMainProductSheet = headerRow.some(h => h.includes("GAMBAR SIAP MASAK") || h.includes("GAMBAR PACKAGING") || h.includes("KATEGORI"));

  if (!isDedicatedPromoTab && isMainProductSheet) {
    // The sheet returned the default main products table because no dedicated Seasonalpromo tab exists.
    try {
      const { products } = await fetchProductsFromGoogleSheet(forceRefresh);
      const seasonalProducts: ParsedPromo[] = products
        .filter(p => {
          const catLower = (p.category || "").toLowerCase();
          return catLower.includes("seasonal") || catLower.includes("musiman");
        })
        .map(p => ({
          id: p.id,
          title: p.name,
          description: p.description,
          imageUrl: p.cookedImageUrl || p.imageUrl || p.packagingImageUrl,
          originalPrice: p.originalPrice,
          promoPrice: p.promoPrice,
          status: p.inStock ? "Aktif" : "Habis",
          unit: p.unit
        }));
      cachedSeasonalPromos = seasonalProducts;
      lastSeasonalPromoFetchTime = now;
      return { promos: seasonalProducts, source: seasonalProducts.length > 0 ? "products_seasonal_category" : "empty" };
    } catch {
      return { promos: [], source: "empty" };
    }
  }

  const findExactOrIncludes = (possibleNames: string[], excludeWords: string[] = []): number => {
    for (const name of possibleNames) {
      const idx = headerRow.findIndex(h => h === name.toUpperCase());
      if (idx !== -1) return idx;
    }
    for (const name of possibleNames) {
      const idx = headerRow.findIndex(h => {
        const matches = h.includes(name.toUpperCase());
        const excluded = excludeWords.some(w => h.includes(w.toUpperCase()));
        return matches && !excluded;
      });
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idIdx = findExactOrIncludes(["ID PROMO", "ID", "KOD", "NO", "CODE", "KOD PRODUK", "ID PRODUK", "PROMO ID", "ITEM ID"]);
  const titleIdx = findExactOrIncludes(["TAJUK PROMO", "TAJUK", "NAMA PROMO", "NAMA PRODUK", "PRODUK", "NAMA", "TITLE", "ITEM", "PRODUCT NAME", "PRODUCT"]);
  const descIdx = findExactOrIncludes(["PENERANGAN", "DESCRIPTION", "DESKRIPSI", "INFO", "MAKLUMAT", "NOTA", "DETAILS", "CATATAN"]);
  const imageIdx = findExactOrIncludes(["GAMBAR PROMO", "GAMBAR SIAP MASAK", "GAMBAR PACKAGING", "GAMBAR", "IMAGE", "FOTO", "LINK GAMBAR", "URL GAMBAR", "PICTURE", "URL", "LINK", "PHOTO"]);
  const originalPriceIdx = findExactOrIncludes(["HARGA ASAL", "HARGA SEBELUM", "HARGA BIASA", "ORIGINAL PRICE", "HARGA (RM)", "HARGA RM", "HARGA", "PRICE"], ["PROMO", "DISKAUN"]);
  const promoPriceIdx = findExactOrIncludes(["HARGA PROMO", "HARGA DISKAUN", "HARGA TAWARAN", "PROMO PRICE", "PROMO", "DISKAUN", "HARGA PROMOSI"]);
  const statusIdx = findExactOrIncludes(["STATUS", "KEADAAN", "STATE", "ACTIVE", "STATUS PROMO", "STATUS STOK", "STOK"]);
  const unitIdx = findExactOrIncludes(["UNIT", "KUANTITI", "PEK", "PACK", "KUANTITI/PEK", "BERAT", "WEIGHT"]);

  const promos: ParsedPromo[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0 || row.every(cell => !cell.trim())) continue;

    const rawStatus = (statusIdx !== -1 && row[statusIdx]?.trim()) ? row[statusIdx].trim() : "Aktif";
    const statusNormalized = rawStatus.toLowerCase();

    const isInactive = statusNormalized.includes("tidak") || 
                       statusNormalized.includes("inactive") || 
                       statusNormalized.includes("habis") || 
                       statusNormalized.includes("out") || 
                       statusNormalized.includes("tamat") || 
                       statusNormalized.includes("expired") || 
                       statusNormalized.includes("batal") || 
                       statusNormalized === "off" || 
                       statusNormalized === "no" || 
                       statusNormalized === "false" || 
                       statusNormalized === "0";

    const isAktif = !isInactive && (
      statusNormalized.includes("aktif") ||
      statusNormalized.includes("active") ||
      statusNormalized.includes("avail") ||
      statusNormalized.includes("ada") ||
      statusNormalized === "ya" ||
      statusNormalized === "yes" ||
      statusNormalized === "true" ||
      statusNormalized === "1" ||
      statusNormalized === "on" ||
      statusNormalized === ""
    );

    if (!isAktif) continue;

    const rawTitle = (titleIdx !== -1 && row[titleIdx]?.trim()) ? row[titleIdx].trim() : "";
    if (!rawTitle) continue;

    const rawId = (idIdx !== -1 && row[idIdx]?.trim()) ? row[idIdx].trim() : `SEASONAL-${String(r).padStart(2, '0')}`;
    const rawDesc = (descIdx !== -1 && row[descIdx]?.trim()) ? sanitizeText(row[descIdx]) : "";
    const rawImage = imageIdx !== -1 ? parseOptionalImageUrl(row[imageIdx]) : undefined;
    const rawOriginalPrice = (originalPriceIdx !== -1 && row[originalPriceIdx]) ? formatPriceNumber(row[originalPriceIdx]) : 0;
    const rawPromoPrice = (promoPriceIdx !== -1 && row[promoPriceIdx]) ? formatPriceNumber(row[promoPriceIdx]) : 0;
    const rawUnit = (unitIdx !== -1 && row[unitIdx]?.trim()) ? sanitizeText(row[unitIdx]) : "1 pek";

    const finalImage = rawImage || getFallbackImageByCategory("promo", rawTitle);

    promos.push({
      id: rawId,
      title: rawTitle,
      description: rawDesc || `Promosi musiman FrozenBergerak berkualiti tinggi. Sedia ditempah terus ke WhatsApp!`,
      imageUrl: finalImage,
      originalPrice: rawOriginalPrice > 0 ? rawOriginalPrice : undefined,
      promoPrice: rawPromoPrice > 0 ? rawPromoPrice : (rawOriginalPrice > 0 ? rawOriginalPrice : undefined),
      status: rawStatus,
      unit: rawUnit
    });
  }

  cachedSeasonalPromos = promos;
  lastSeasonalPromoFetchTime = now;

  return { promos, source: "seasonalpromo_sheet" };
}

function resolveServerBannerImageUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = String(rawUrl).trim();
  if (!trimmed || trimmed === "-" || trimmed.toLowerCase() === "n/a" || trimmed.toLowerCase() === "tiada") {
    return undefined;
  }
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}`;
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return undefined;
}

async function fetchBannersFromGoogleSheet(forceRefresh = false): Promise<{ banners: ParsedBanner[]; source: string }> {
  const now = Date.now();

  if (!forceRefresh && cachedBanners && (now - lastBannerFetchTime < CACHE_TTL_MS)) {
    return { banners: cachedBanners, source: "cache" };
  }

  const sheetIdRaw = process.env.GOOGLE_SHEET_ID || "1c4gL_FAsy5nuw_LQWq4djNA58kGpY1kQoVhDoT3w2Fw";
  if (!sheetIdRaw || !sheetIdRaw.trim()) {
    return { banners: [], source: "banner_tab_not_found" };
  }

  const sheetId = extractSheetId(sheetIdRaw);
  const tabNames = ["Banner", "BANNER", "banner", "Banners", "Banner Promo", "BANNER PROMO"];

  let validRows: string[][] | null = null;
  let validHeaderIdx = 0;

  for (const tab of tabNames) {
    const encodedTab = encodeURIComponent(tab);
    const endpoints = [
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodedTab}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&sheet=${encodedTab}`,
      `https://docs.google.com/spreadsheets/d/e/${sheetId}/pub?output=csv&sheet=${encodedTab}`
    ];

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; FrozenBergerak/1.0)",
            "Accept": "text/csv, text/plain, */*"
          }
        });

        if (response.ok) {
          const text = await response.text();
          if (text && !text.includes("<!DOCTYPE html") && !text.includes("<html") && text.trim().length > 10) {
            const parsed = parseCSV(text);
            if (parsed.length >= 2) {
              let hdrIdx = 0;
              for (let i = 0; i < Math.min(5, parsed.length); i++) {
                const joined = parsed[i].join(" ").toUpperCase();
                if (joined.includes("LINK GAMBAR") || joined.includes("NAMA PROMOSI") || (joined.includes("GAMBAR") && joined.includes("STATUS"))) {
                  hdrIdx = i;
                  break;
                }
              }
              const hdrUpper = parsed[hdrIdx].map(h => h.trim().toUpperCase());
              const hdrJoined = hdrUpper.join(" ");
              const isMainProductFallback = hdrJoined.includes("GAMBAR SIAP MASAK") || hdrJoined.includes("GAMBAR PACKAGING");
              const hasBannerCols = hdrUpper.some(h => h.includes("LINK GAMBAR") || h.includes("GAMBAR") || h.includes("IMAGE")) &&
                                    hdrUpper.some(h => h.includes("STATUS"));
              if (!isMainProductFallback && hasBannerCols) {
                validRows = parsed;
                validHeaderIdx = hdrIdx;
                break;
              }
            }
          }
        }
      } catch {
        // try next endpoint
      }
    }
    if (validRows) break;
  }

  if (!validRows) {
    cachedBanners = [];
    lastBannerFetchTime = now;
    return { banners: [], source: "banner_tab_not_found" };
  }

  const headerRow = validRows[validHeaderIdx].map(h => h.trim().toUpperCase());
  const findColIdx = (aliases: string[]): number => {
    for (const alias of aliases) {
      const idx = headerRow.findIndex(h => h === alias);
      if (idx !== -1) return idx;
    }
    for (const alias of aliases) {
      const idx = headerRow.findIndex(h => h.includes(alias));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const nameIdx = findColIdx(["NAMA PROMOSI", "NAMA BANNER", "NAMA", "TAJUK PROMO", "TAJUK", "PROMOSI", "TITLE"]);
  const imageIdx = findColIdx(["LINK GAMBAR", "PAUTAN GAMBAR", "URL GAMBAR", "GAMBAR", "IMAGE", "LINK", "URL"]);
  const statusIdx = findColIdx(["STATUS", "KEADAAN", "STATE"]);

  if (imageIdx === -1 || statusIdx === -1) {
    cachedBanners = [];
    lastBannerFetchTime = now;
    return { banners: [], source: "banner_tab_not_found" };
  }

  const banners: ParsedBanner[] = [];
  for (let r = validHeaderIdx + 1; r < validRows.length; r++) {
    const row = validRows[r];
    if (!row || row.length === 0 || row.every(cell => !cell.trim())) continue;

    const rawStatus = String(row[statusIdx] || "").trim().toUpperCase();
    if (rawStatus !== "AKTIF") continue;

    const resolvedUrl = resolveServerBannerImageUrl(row[imageIdx]);
    if (!resolvedUrl) continue;

    const rawName = nameIdx !== -1 ? sanitizeText(row[nameIdx]) : "";
    banners.push({
      id: `BANNER-${r}`,
      name: rawName || `Banner Promosi ${banners.length + 1}`,
      imageUrl: resolvedUrl,
      status: rawStatus
    });
  }

  cachedBanners = banners;
  lastBannerFetchTime = now;
  return { banners, source: banners.length > 0 ? "banner_sheet" : "banner_sheet_empty" };
}

// Health endpoint
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    app: "FrozenBergerak",
    googleSheetConfigured: Boolean(process.env.GOOGLE_SHEET_ID),
    timestamp: new Date().toISOString()
  });
});

// Store configuration endpoint
app.get("/api/config", async (_req: Request, res: Response) => {
  res.json({
    name: storeConfig.name,
    tagline: storeConfig.tagline,
    whatsappNumber: storeConfig.whatsappNumber,
    location: storeConfig.location,
    operatingHours: storeConfig.operatingHours,
    deliveryNotice: storeConfig.deliveryNotice,
    heroBannerUrl: storeConfig.heroBannerUrl,
    googleSheetConfigured: Boolean(process.env.GOOGLE_SHEET_ID),
    lastUpdated: lastFetchTime ? new Date(lastFetchTime).toISOString() : null
  });
});

// Serve Hero Banner Image directly with high performance and automatic cache revalidation
app.get(["/api/hero-banner", "/api/banner"], (_req: Request, res: Response) => {
  try {
    let filePath = "";
    if (fs.existsSync(HERO_BANNER_DATA_PATH)) {
      filePath = HERO_BANNER_DATA_PATH;
    } else {
      const publicPath = path.join(process.cwd(), "public", "hero-banner.jpg");
      if (fs.existsSync(publicPath)) {
        filePath = publicPath;
      }
    }

    if (filePath) {
      const stat = fs.statSync(filePath);
      const etag = `"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60, stale-while-revalidate=120");
      res.setHeader("ETag", etag);
      res.setHeader("Last-Modified", stat.mtime.toUTCString());

      if (_req.headers["if-none-match"] === etag) {
        res.status(304).end();
        return;
      }

      const stream = fs.createReadStream(filePath);
      stream.pipe(res);
      return;
    }

    // If file does not exist on disk yet, redirect to public logo or return 404
    res.redirect(302, "/icons/icon-512.png");
  } catch (err: any) {
    console.error("Gagal membaca hero banner:", err);
    res.status(500).json({ error: "Gagal memuatkan gambar banner." });
  }
});

// Upload Hero Banner image directly (Admin maktabahumrr@gmail.com only)
app.post(["/api/upload-banner", "/api/banner"], requireAdminOnlyAuth, async (req: Request, res: Response) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64 || typeof imageBase64 !== "string") {
      res.status(400).json({ error: "Tiada data gambar diberikan." });
      return;
    }

    // Extract base64 payload
    const matches = imageBase64.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    const buffer = matches && matches.length === 3 
      ? Buffer.from(matches[2], "base64")
      : Buffer.from(imageBase64, "base64");

    // Save to persistent data directory
    fs.writeFileSync(HERO_BANNER_DATA_PATH, buffer);

    // Also write to public folder
    const publicPath = path.join(process.cwd(), "public", "hero-banner.jpg");
    try {
      fs.writeFileSync(publicPath, buffer);
    } catch {}

    // Also write to dist folder if running in production bundle
    const distPath = path.join(process.cwd(), "dist", "hero-banner.jpg");
    if (fs.existsSync(path.join(process.cwd(), "dist"))) {
      try {
        fs.writeFileSync(distPath, buffer);
      } catch (e) {}
    }

    const timestamp = Date.now();
    try {
      fs.writeFileSync(HERO_BANNER_META_PATH, JSON.stringify({
        updatedAt: new Date().toISOString(),
        timestamp,
        updatedBy: (req as any).authUser?.email || "Admin",
        size: buffer.length
      }, null, 2));
    } catch {}

    const newUrl = `/api/hero-banner?t=${timestamp}`;

    res.json({
      success: true,
      message: "Gambar Hero Banner berjaya disimpan dan dikemaskini secara automatik untuk semua peranti!",
      url: newUrl
    });
  } catch (error: any) {
    console.error("Gagal muat naik banner:", error);
    res.status(500).json({ error: error.message || "Gagal memproses gambar banner." });
  }
});

// Reset Hero Banner to default (Admin only)
app.all(["/api/reset-banner", "/api/banner/reset"], requireAdminOnlyAuth, async (_req: Request, res: Response) => {
  try {
    if (fs.existsSync(HERO_BANNER_DATA_PATH)) {
      try { fs.unlinkSync(HERO_BANNER_DATA_PATH); } catch {}
    }
    if (fs.existsSync(HERO_BANNER_META_PATH)) {
      try { fs.unlinkSync(HERO_BANNER_META_PATH); } catch {}
    }

    res.json({
      success: true,
      message: "Hero Banner telah diset semula ke lalai untuk semua peranti.",
      url: "/api/hero-banner?t=" + Date.now()
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Gagal set semula banner." });
  }
});

// Unified endpoint: Fetch Produk, All-Time Promo, Seasonal Promo ("Frozen Bergerak") + Jadual ("Jadual Team") serentak
app.get("/api/all", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const forceRefresh = req.query.refresh === "true";
    const deletedIds = loadDeletedScheduleIds();

    // 1. Try single unified Apps Script call (?action=getAll) first
    const gasAll = await fetchAppsScriptActionJson("getAll");
    if (
      gasAll &&
      typeof gasAll === "object" &&
      Array.isArray(gasAll.products) &&
      gasAll.products.length > 0 &&
      Array.isArray(gasAll.schedules)
    ) {
      const normalizedSchedules: ScheduleRecord[] = gasAll.schedules
        .filter((item: any) => item && (item.locations || item.kawasan))
        .map((item: any, i: number) => {
          const id = String(item.id || item.idJadual || `JAD-${String(i + 1).padStart(2, "0")}`).trim();
          const teamName = String(item.teamName || item.team || item.namaTeam || "Team Frozen 1").trim();
          return {
            id,
            teamName,
            driverName: teamName,
            date: String(item.date || item.tarikh || "Hari Ini").trim(),
            timeSlot: String(item.timeSlot || item.masa || "Waktu Operasi").trim(),
            locations: String(item.locations || item.kawasan || "").trim(),
            notes: String(item.notes || item.catatan || "").trim(),
            status: normalizeScheduleStatus(item.status || "Akan Datang"),
            lastUpdated: new Date().toISOString()
          };
        })
        .filter((s: ScheduleRecord) => !deletedIds.includes(s.id));

      res.json({
        success: true,
        source: "google_apps_script_unified",
        products: gasAll.products,
        promos: Array.isArray(gasAll.promos) ? gasAll.promos : [],
        seasonalPromos: Array.isArray(gasAll.seasonalPromos) ? gasAll.seasonalPromos : [],
        schedules: normalizedSchedules,
        deletedIds
      });
      return;
    }

    // 2. Hybrid fallback: resolve both Frozen Bergerak & Jadual Team concurrently
    const [prodRes, promoRes, seasonalRes, schedRes] = await Promise.all([
      fetchProductsFromGoogleSheet(forceRefresh),
      fetchPromosFromGoogleSheet(forceRefresh),
      fetchSeasonalPromosFromGoogleSheet(forceRefresh),
      fetchScheduleFromGoogleSheet()
    ]);

    res.json({
      success: true,
      source: `hybrid:${prodRes.source}+${schedRes.source}`,
      products: prodRes.products,
      promos: promoRes.promos,
      seasonalPromos: seasonalRes.promos,
      schedules: schedRes.schedules,
      deletedIds
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || "Gagal menyegerakkan data produk dan jadual secara serentak."
    });
  }
});

// All Time Promos endpoint strictly from Alltimepromo Google Sheet tab / Apps Script
app.get("/api/promos", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const { refresh } = req.query;
    const { promos, source } = await fetchPromosFromGoogleSheet(refresh === "true");
    res.json({
      total: promos.length,
      source,
      promos
    });
  } catch (error: any) {
    res.status(500).json({
      error: error.message || "Gagal membaca data promosi daripada Google Sheet Alltimepromo."
    });
  }
});

// Seasonal Promos endpoint from Seasonalpromo Google Sheet tab / Apps Script
app.get("/api/seasonal-promos", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const { refresh } = req.query;
    const { promos, source } = await fetchSeasonalPromosFromGoogleSheet(refresh === "true");
    res.json({
      total: promos.length,
      source,
      promos
    });
  } catch (error: any) {
    res.status(500).json({
      error: error.message || "Gagal membaca data promosi musiman daripada Google Sheet."
    });
  }
});

// Dynamic Promo Banners endpoint from "Banner" Google Sheet tab (only STATUS === "AKTIF")
app.get("/api/banners", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const { refresh } = req.query;
    const { banners, source } = await fetchBannersFromGoogleSheet(refresh === "true");
    res.json({
      total: banners.length,
      source,
      banners
    });
  } catch (error: any) {
    res.status(500).json({
      error: error.message || "Gagal membaca data banner promosi daripada Google Sheet."
    });
  }
});

interface ParsedNotiSolatRow {
  waktu_solat: string;
  variasi_1: string;
  variasi_2: string;
  variasi_3: string;
  variasi_4: string;
  variasi_5: string;
  aktif: boolean;
}

let cachedNotiSolatRows: ParsedNotiSolatRow[] | null = null;
let lastNotiSolatFetchTime = 0;

async function fetchNotiSolatFromGoogleSheet(forceRefresh = false): Promise<{ rows: ParsedNotiSolatRow[]; source: string }> {
  const now = Date.now();
  if (!forceRefresh && cachedNotiSolatRows && (now - lastNotiSolatFetchTime < CACHE_TTL_MS)) {
    return { rows: cachedNotiSolatRows, source: "cache" };
  }

  // 1. Try Apps Script Web App (?action=getNotiSolat then ?action=getAll)
  const gasJson = await fetchAppsScriptActionJson("getNotiSolat");
  const gasRows = Array.isArray(gasJson?.notiSolat) ? gasJson.notiSolat : null;
  if (gasRows && gasRows.length > 0) {
    const normalized: ParsedNotiSolatRow[] = gasRows.map((item: any) => ({
      waktu_solat: String(item?.waktu_solat || item?.waktu || "").trim().toLowerCase(),
      variasi_1: String(item?.variasi_1 || "").trim(),
      variasi_2: String(item?.variasi_2 || "").trim(),
      variasi_3: String(item?.variasi_3 || "").trim(),
      variasi_4: String(item?.variasi_4 || "").trim(),
      variasi_5: String(item?.variasi_5 || "").trim(),
      aktif: item?.aktif !== false && String(item?.aktif ?? "TRUE").trim().toUpperCase() !== "FALSE"
    })).filter((r: ParsedNotiSolatRow) => Boolean(r.waktu_solat));
    if (normalized.length > 0) {
      cachedNotiSolatRows = normalized;
      lastNotiSolatFetchTime = now;
      return { rows: normalized, source: "google_apps_script" };
    }
  }

  // 2. Fallback to Google Sheet CSV tab "NotiSolat"
  const sheetIds = Array.from(
    new Set(
      [
        process.env.GOOGLE_SHEET_ID,
        process.env.JADUAL_TEAM_SHEET_ID,
        "1c4gL_FAsy5nuw_LQWq4djNA58kGpY1kQoVhDoT3w2Fw"
      ]
        .filter((s): s is string => Boolean(s && s.trim()))
        .map((s) => extractSheetId(s))
        .filter(Boolean)
    )
  );

  const tabNames = ["NotiSolat", "NOTISOLAT", "Noti Solat", "NOTI SOLAT", "noti_solat"];
  for (const sheetId of sheetIds) {
    for (const tab of tabNames) {
      const csv = await fetchServerTabCsv(sheetId, [tab], false);
      if (!csv) continue;
      const matrix = parseCSV(csv);
      if (matrix.length < 2) continue;

      const hdrIdx = matrix.findIndex((r) =>
        r.some((c) => /waktu_solat|waktu solat|variasi_1/i.test(c || ""))
      );
      if (hdrIdx === -1) continue;

      const headerRow = matrix[hdrIdx].map((h) => (h || "").trim().toUpperCase());
      const col = (aliases: string[]) => {
        for (const a of aliases) {
          const i = headerRow.findIndex((h) => h === a || h.includes(a));
          if (i !== -1) return i;
        }
        return -1;
      };

      const wIdx = col(["WAKTU_SOLAT", "WAKTU SOLAT", "WAKTU", "SOLAT"]);
      const v1Idx = col(["VARIASI_1", "VARIASI 1", "V1"]);
      const v2Idx = col(["VARIASI_2", "VARIASI 2", "V2"]);
      const v3Idx = col(["VARIASI_3", "VARIASI 3", "V3"]);
      const v4Idx = col(["VARIASI_4", "VARIASI 4", "V4"]);
      const v5Idx = col(["VARIASI_5", "VARIASI 5", "V5"]);
      const aIdx = col(["AKTIF", "ACTIVE", "STATUS"]);

      const parsed: ParsedNotiSolatRow[] = [];
      for (let r = hdrIdx + 1; r < matrix.length; r++) {
        const row = matrix[r];
        if (!row || row.every((c) => !String(c || "").trim())) continue;
        const waktu = String((wIdx !== -1 ? row[wIdx] : row[0]) || "").trim().toLowerCase();
        if (!waktu) continue;
        const aktifRaw = String((aIdx !== -1 ? row[aIdx] : row[6]) || "TRUE").trim().toUpperCase();
        const isAktif = aktifRaw !== "FALSE" && aktifRaw !== "0" && aktifRaw !== "TIDAK" && aktifRaw !== "NO" && aktifRaw !== "INACTIVE";
        parsed.push({
          waktu_solat: waktu,
          variasi_1: String((v1Idx !== -1 ? row[v1Idx] : row[1]) || "").trim(),
          variasi_2: String((v2Idx !== -1 ? row[v2Idx] : row[2]) || "").trim(),
          variasi_3: String((v3Idx !== -1 ? row[v3Idx] : row[3]) || "").trim(),
          variasi_4: String((v4Idx !== -1 ? row[v4Idx] : row[4]) || "").trim(),
          variasi_5: String((v5Idx !== -1 ? row[v5Idx] : row[5]) || "").trim(),
          aktif: isAktif
        });
      }

      if (parsed.length > 0) {
        cachedNotiSolatRows = parsed;
        lastNotiSolatFetchTime = now;
        return { rows: parsed, source: "google_sheet_notisolat" };
      }
    }
  }

  return { rows: cachedNotiSolatRows || [], source: cachedNotiSolatRows ? "stale_cache" : "not_found" };
}

app.get("/api/noti-solat", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  try {
    const force = req.query.refresh === "true";
    const result = await fetchNotiSolatFromGoogleSheet(force);
    res.json({
      success: true,
      total: result.rows.length,
      source: result.source,
      rows: result.rows
    });
  } catch (error: any) {
    res.status(200).json({
      success: false,
      total: 0,
      source: "error",
      rows: [],
      error: error?.message || "Gagal membaca tab NotiSolat."
    });
  }
});

// Malaysian Prayer Times Sync (Selangor / KL / Putrajaya SGR01/WLY01 via e-Solat JAKIM + Aladhan fallback)
app.get("/api/prayer-times", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-cache");
  const zone = String(req.query.zone || "SGR01").trim().toUpperCase();
  const todayIso = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });

  try {
    const jakimRes = await fetch(
      `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=today&zone=${encodeURIComponent(zone)}`,
      { signal: AbortSignal.timeout(5000), headers: { Accept: "application/json" } }
    ).catch(() => null);

    if (jakimRes && jakimRes.ok) {
      const j: any = await jakimRes.json().catch(() => null);
      const item = Array.isArray(j?.prayerTime) ? j.prayerTime[0] : null;
      if (item?.fajr && item?.dhuhr && item?.asr && item?.maghrib && item?.isha) {
        const hhmm = (v: string) => String(v || "").slice(0, 5);
        res.json({
          success: true,
          dateIso: todayIso,
          zone: `Selangor / KL / Putrajaya (${zone})`,
          source: "jakim_esolat",
          times: {
            subuh: hhmm(item.fajr),
            zohor: hhmm(item.dhuhr),
            asar: hhmm(item.asr),
            maghrib: hhmm(item.maghrib),
            isyak: hhmm(item.isha)
          }
        });
        return;
      }
    }
  } catch {}

  try {
    const aladhanRes = await fetch(
      `https://api.aladhan.com/v1/timingsByCity?city=Kuala%20Lumpur&country=Malaysia&method=17`,
      { signal: AbortSignal.timeout(5000), headers: { Accept: "application/json" } }
    ).catch(() => null);

    if (aladhanRes && aladhanRes.ok) {
      const a: any = await aladhanRes.json().catch(() => null);
      const t = a?.data?.timings;
      if (t?.Fajr && t?.Dhuhr && t?.Asr && t?.Maghrib && t?.Isha) {
        const hhmm = (v: string) => String(v || "").slice(0, 5);
        res.json({
          success: true,
          dateIso: todayIso,
          zone: `Selangor / KL / Putrajaya (${zone})`,
          source: "aladhan_api",
          times: {
            subuh: hhmm(t.Fajr),
            zohor: hhmm(t.Dhuhr),
            asar: hhmm(t.Asr),
            maghrib: hhmm(t.Maghrib),
            isyak: hhmm(t.Isha)
          }
        });
        return;
      }
    }
  } catch {}

  res.status(200).json({
    success: false,
    dateIso: todayIso,
    zone: `Selangor / KL / Putrajaya (${zone})`,
    source: "offline_fallback_needed",
    times: null
  });
});

// Dynamic Categories endpoint derived directly from Google Sheet products
app.get("/api/categories", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const { refresh, sheetUrl, sheetId } = req.query;
    const targetSheet = (typeof sheetUrl === "string" && sheetUrl) || (typeof sheetId === "string" && sheetId) || undefined;
    const { products } = await fetchProductsFromGoogleSheet(refresh === "true", targetSheet);

    const categoryMap = new Map<string, number>();
    products.forEach(p => {
      const cat = p.category || "Lain-lain";
      categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
    });

    const categoryList = [
      { id: "all", name: "Semua Produk", icon: "Grid", count: products.length },
      ...Array.from(categoryMap.entries()).map(([name, count]) => {
        let icon = "Grid";
        const lower = name.toLowerCase();
        if (lower.includes("ayam") || lower.includes("daging") || lower.includes("meat")) icon = "Flame";
        else if (lower.includes("pastri") || lower.includes("kuih") || lower.includes("karipap")) icon = "Cookie";
        else if (lower.includes("dim sum") || lower.includes("pau") || lower.includes("sup")) icon = "Soup";
        else if (lower.includes("snek") || lower.includes("goreng") || lower.includes("nugget")) icon = "Utensils";
        else if (lower.includes("laut") || lower.includes("ikan") || lower.includes("udang") || lower.includes("fish")) icon = "Fish";
        
        return {
          id: name,
          name,
          icon,
          count
        };
      })
    ];

    res.json(categoryList);
  } catch (error: any) {
    res.status(500).json({
      error: error.message || "Gagal memuatkan kategori daripada Google Sheet"
    });
  }
});

// Products endpoint strictly from Google Sheet / Apps Script
app.get("/api/products", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  try {
    const { category, search, popularOnly, refresh, sheetUrl, sheetId } = req.query;
    const targetSheet = (typeof sheetUrl === "string" && sheetUrl) || (typeof sheetId === "string" && sheetId) || undefined;
    const { products, source } = await fetchProductsFromGoogleSheet(refresh === "true", targetSheet);

    let filtered = [...products];

    if (category && category !== "all") {
      filtered = filtered.filter(p => p.category.toLowerCase() === String(category).toLowerCase());
    }

    if (search && typeof search === "string") {
      const q = search.toLowerCase().trim();
      filtered = filtered.filter(p => 
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    }

    if (popularOnly === "true") {
      filtered = filtered.filter(p => p.isPopular || (p.promoPrice && p.promoPrice > 0));
    }

    res.json({
      total: filtered.length,
      totalUnfiltered: products.length,
      source,
      products: filtered
    });
  } catch (error: any) {
    res.status(500).json({
      error: error.message || "Gagal membaca data produk dari Google Sheet."
    });
  }
});

// Single product endpoint
app.get("/api/products/:id", async (req: Request, res: Response) => {
  try {
    const { products } = await fetchProductsFromGoogleSheet();
    const product = products.find(p => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: "Produk tidak dijumpai" });
      return;
    }
    res.json(product);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================================
// PUSH NOTIFICATION API ENDPOINTS (Web Push / VAPID)
// ============================================================================

// Get Public VAPID Key for client subscription (primary and fallback routes)
app.get(["/api/push/vapid-public-key", "/api/vapid-public-key"], (_req: Request, res: Response) => {
  res.json({
    publicKey: vapidKeys.publicKey || "",
    status: "ok"
  });
});

// Subscribe client device to Web Push
app.post("/api/push/subscribe", (req: Request, res: Response) => {
  try {
    const { subscription, endpoint, keys, userAgent } = req.body;
    const targetSub = subscription || (endpoint ? { endpoint, keys } : null);

    if (!targetSub || !targetSub.endpoint) {
      res.status(400).json({ error: "Objek PushSubscription tidak sah atau tidak lengkap." });
      return;
    }

    const saved = addSubscription(targetSub, userAgent);
    if (saved) {
      const subs = loadSubscriptions();
      res.json({
        success: true,
        message: "Peranti berjaya dilanggan untuk push notification.",
        totalSubscribers: subs.length
      });
    } else {
      res.status(400).json({ error: "Gagal menyimpan langganan. Kunci penyulitan (keys) tidak lengkap." });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Ralat server semasa mendaftar push notification." });
  }
});

// Unsubscribe client device
app.post("/api/push/unsubscribe", (req: Request, res: Response) => {
  try {
    const { endpoint } = req.body;
    if (endpoint) {
      removeSubscription(endpoint);
    }
    res.json({ success: true, message: "Langganan dinyahaktifkan." });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Register Firebase Cloud Messaging (FCM) Web Push Token
app.post("/api/push/fcm-subscribe", (req: Request, res: Response) => {
  try {
    const { token, previousToken, userAgent } = req.body;
    if (!token || typeof token !== "string") {
      res.status(400).json({ success: false, error: "Token FCM diperlukan." });
      return;
    }
    if (previousToken && typeof previousToken === "string" && previousToken !== token) {
      removeFcmToken(previousToken);
    }
    upsertFcmToken(token, userAgent);
    const allTokens = loadActiveFcmTokens();
    const subs = loadSubscriptions();
    res.json({
      success: true,
      message: "Token FCM berjaya didaftarkan.",
      totalFcmTokens: allTokens.length,
      totalSubscribers: subs.length + allTokens.length
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Gagal menyimpan token FCM." });
  }
});

// Unregister FCM Token
app.post("/api/push/fcm-unsubscribe", (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    if (token) {
      removeFcmToken(token);
    }
    res.json({ success: true, message: "Token FCM dinyahaktifkan." });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Push notification system status (global across all active tokens, not filtered by area)
app.get("/api/push/status", async (_req: Request, res: Response) => {
  const subs = loadSubscriptions();
  const fcmTokens = await getMergedActiveFcmTokens();
  res.json({
    isConfigured: Boolean(vapidKeys.publicKey),
    fcmEnabled: true,
    fcmServerConfigured: Boolean(getFcmServiceAccount()),
    totalVapidSubscribers: subs.length,
    totalFcmTokens: fcmTokens.length,
    totalSubscribers: subs.length + fcmTokens.length,
    vapidSubject: VAPID_SUBJECT
  });
});

// Send test push notification (supports both VAPID endpoint and FCM token)
app.post("/api/push/test", async (req: Request, res: Response) => {
  try {
    const { endpoint, fcmToken } = req.body;
    const subscriptions = loadSubscriptions();
    const mergedFcm = await getMergedActiveFcmTokens();
    const fcmTokens = mergedFcm.map((item) => item.token);
    const docNameByToken = new Map<string, string | null>(mergedFcm.map((item) => [item.token, item.docName]));

    if (subscriptions.length === 0 && fcmTokens.length === 0 && !fcmToken) {
      res.status(400).json({
        error: "Tiada peranti yang melanggan notifikasi lagi. Sila klik butang 'Aktifkan Notifikasi' pada peranti anda terlebih dahulu."
      });
      return;
    }

    const targetSubs = endpoint
      ? subscriptions.filter(s => s.endpoint === endpoint)
      : subscriptions;

    const targetFcmTokens = fcmToken
      ? [String(fcmToken)]
      : endpoint
      ? []
      : fcmTokens;

    const testPayloadObj = {
      title: "FrozenBergerak 📍 Jadual Pergerakan",
      body: "Team Frozen sedang bergerak ke kawasan liputan hari ini. Stok sedia dihantar terus ke rumah.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      image: "/icons/icon-512.png",
      url: "/#section-jadual-pergerakan",
      tag: `frozenbergerak-test-${Date.now()}`,
      silent: false,
      renotify: true,
      vibrate: [200, 100, 200]
    };

    const testPayload = JSON.stringify(testPayloadObj);

    let sent = 0;
    for (const sub of targetSubs) {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, testPayload, {
          TTL: 60,
          urgency: "high"
        });
        sent++;
      } catch (err: any) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          removeSubscription(sub.endpoint);
        }
      }
    }

    if (targetFcmTokens.length > 0) {
      const fcmRes = await sendFcmMessagesToTokens(targetFcmTokens, testPayloadObj, docNameByToken);
      sent += fcmRes.sent;
    }

    res.json({
      success: true,
      sent,
      message: `Notifikasi ujian dihantar ke ${sent} peranti.`
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Gagal menghantar notifikasi ujian." });
  }
});

// Express mirror for Netlify Function (/.netlify/functions/send-schedule-notif) in local/Cloud Run server
app.get("/.netlify/functions/send-schedule-notif", requireAdminOrTeamAuth, async (_req: Request, res: Response) => {
  const subs = loadSubscriptions();
  const activeTokens = await getMergedActiveFcmTokens();
  res.json({
    success: true,
    activeFcmTokens: activeTokens.length,
    totalSubscribers: subs.length + activeTokens.length
  });
});

app.post("/.netlify/functions/send-schedule-notif", requireAdminOrTeamAuth, async (req: Request, res: Response) => {
  try {
    const teamName = String(req.body?.teamName || req.body?.driverName || "").trim().slice(0, 120);
    const date = String(req.body?.date || "").trim().slice(0, 100);
    const status = String(req.body?.status || "").trim().slice(0, 60);
    const locations = String(req.body?.locations || "").trim().slice(0, 260);
    const isUpdate = Boolean(req.body?.isUpdate);
    const isMoving = status.toLowerCase().includes("sedang") || status.toLowerCase().includes("bergerak");

    const customTitle = String(req.body?.title || "").trim().slice(0, 120);
    const notifTitle =
      customTitle ||
      (isMoving
        ? "FrozenBergerak 🚗 Sedang Bergerak!"
        : `FrozenBergerak 📍 Jadual Pergerakan ${isUpdate ? "Dikemaskini" : "Baharu"}`);

    const parts: string[] = [];
    const teamStatus = [teamName, status ? `(${status})` : ""].filter(Boolean).join(" ");
    if (teamStatus) parts.push(teamStatus);
    if (locations) parts.push(`Kawasan: ${locations}`);
    if (date) parts.push(`Tarikh: ${date}`);

    const customBody = String(req.body?.body || "").trim().slice(0, 280);
    const notifBody =
      customBody ||
      (parts.length > 0
        ? parts.join(" • ")
        : "Semak lokasi terkini & laluan penghantaran pasukan kami hari ini.");

    const pushResult = await broadcastPushNotification({
      title: notifTitle,
      body: notifBody,
      url: "/#section-jadual-pergerakan"
    });

    res.json({
      success: true,
      sent: pushResult.sent,
      failed: pushResult.failed,
      totalTokens: pushResult.total,
      message: `Notifikasi jadual diproses (${pushResult.sent} berjaya dihantar).`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Gagal menghantar notifikasi jadual." });
  }
});

// ============================================================================
// AUTH & ROLES MANAGEMENT API ENDPOINTS
// ============================================================================

// Get public auth configuration (Google Client ID, status of allowed roles)
app.get("/api/auth/config", (_req: Request, res: Response) => {
  const adminEmails = getMergedAdminEmails();
  const teamEmails = getMergedTeamEmails();
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || "",
    hasAdminEmails: adminEmails.length > 0,
    adminEmailsCount: adminEmails.length,
    hasTeamEmails: teamEmails.length > 0,
    teamEmailsCount: teamEmails.length,
    hasGoogleSheetId: Boolean(process.env.GOOGLE_SHEET_ID && process.env.GOOGLE_SHEET_ID.trim()),
    hasGoogleSheetWebhook: Boolean(process.env.GOOGLE_SHEET_WEBHOOK_URL && process.env.GOOGLE_SHEET_WEBHOOK_URL.trim())
  });
});

// Check Email status (Admin / Team) & whether password has been created
app.post("/api/auth/check-email", (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Sila masukkan alamat email Google anda." });
      return;
    }

    const adminEmails = getMergedAdminEmails();
    const teamEmails = getMergedTeamEmails();
    const approvals = loadTeamApprovals();

    let role: "admin" | "team" | null = null;
    let isPrimaryAdmin = cleanEmail === PRIMARY_ADMIN_EMAIL.toLowerCase();

    if (adminEmails.includes(cleanEmail) || isPrimaryAdmin) {
      role = "admin";
    } else if (teamEmails.includes(cleanEmail) || approvals[cleanEmail]) {
      role = "team";
    } else {
      // Allow any team member to request access through this unified portal
      role = "team";
    }

    const passwords = loadUserPasswords();
    const hasPassword = Boolean(passwords[cleanEmail] && passwords[cleanEmail].hash);

    let approvalStatus: "approved" | "pending" | "rejected" = "approved";
    if (role === "team") {
      if (approvals[cleanEmail]) {
        approvalStatus = approvals[cleanEmail].status;
      } else {
        // If in teamEmails list and already set up by admin
        approvalStatus = teamEmails.includes(cleanEmail) ? "approved" : "pending";
      }
    }

    res.json({
      success: true,
      email: cleanEmail,
      role,
      hasPassword,
      approvalStatus,
      isPrimaryAdmin
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat semasa menyemak akaun." });
  }
});

// Login / Create Custom Password for Admin / Team (with Approval Check for Team)
app.post("/api/auth/login-password", async (req: Request, res: Response) => {
  try {
    const { email, password, newPassword, confirmPassword } = req.body;
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Alamat email Google diperlukan." });
      return;
    }

    const adminEmails = getMergedAdminEmails();
    const teamEmails = getMergedTeamEmails();
    const isPrimaryAdmin = cleanEmail === PRIMARY_ADMIN_EMAIL.toLowerCase();

    let role: "admin" | "team" = (adminEmails.includes(cleanEmail) || isPrimaryAdmin) ? "admin" : "team";

    const passwords = loadUserPasswords();
    const existingPasswordRecord = passwords[cleanEmail];
    let isFirstTimePassword = false;

    // CASE 1: Password belum wujud (Cipta password tersendiri kali pertama)
    if (!existingPasswordRecord) {
      const passToSet = (newPassword || password || "").trim();
      const confirmToSet = (confirmPassword || "").trim();

      if (!passToSet) {
        res.status(400).json({
          success: false,
          error: "Sila masukkan PIN atau Password pilihan anda untuk akaun ini."
        });
        return;
      }

      if (confirmToSet && passToSet !== confirmToSet) {
        res.status(400).json({
          success: false,
          error: "Pengesahan password tidak sepadan. Sila pastikan kedua-dua ruangan sama."
        });
        return;
      }

      if (passToSet.length < 3) {
        res.status(400).json({
          success: false,
          error: "Password / PIN mestilah sekurang-kurangnya 3 aksara/digit."
        });
        return;
      }

      const { hash, salt } = hashPassword(passToSet);
      passwords[cleanEmail] = {
        hash,
        salt,
        updatedAt: new Date().toISOString()
      };
      saveUserPasswords(passwords);
      isFirstTimePassword = true;
    } else {
      // CASE 2: Password sudah wujud (Semak password sepadan)
      const inputPass = (password || "").trim();
      if (!inputPass) {
        res.status(400).json({
          success: false,
          error: "Sila masukkan PIN atau Password akaun anda."
        });
        return;
      }

      const isMatch = verifyPassword(inputPass, existingPasswordRecord);
      if (!isMatch) {
        res.status(401).json({
          success: false,
          error: "Password atau PIN tidak sepadan. Sila semak semula."
        });
        return;
      }
    }

    // CHECK APPROVAL STATUS FOR TEAM ROLE
    if (role === "team") {
      const approvals = loadTeamApprovals();
      let currentApproval = approvals[cleanEmail];

      if (!currentApproval) {
        // If in pre-configured team list from Admin, auto-approve
        if (teamEmails.includes(cleanEmail)) {
          currentApproval = {
            email: cleanEmail,
            name: cleanEmail.split("@")[0],
            status: "approved",
            requestedAt: new Date().toISOString(),
            reviewedAt: new Date().toISOString(),
            reviewedBy: "Admin Pre-approved"
          };
          approvals[cleanEmail] = currentApproval;
          saveTeamApprovals(approvals);
        } else {
          // New team registration request -> set pending and notify maktabahumrr@gmail.com
          currentApproval = {
            email: cleanEmail,
            name: cleanEmail.split("@")[0],
            status: "pending",
            requestedAt: new Date().toISOString()
          };
          approvals[cleanEmail] = currentApproval;
          saveTeamApprovals(approvals);

          // Trigger email notification to admin maktabahumrr@gmail.com
          sendTeamApprovalNotificationToAdmin(cleanEmail, isFirstTimePassword).catch(() => {});

          res.status(403).json({
            success: false,
            pendingApproval: true,
            email: cleanEmail,
            message: `Password telah disimpan. Permohonan akses akaun Pasukan (${cleanEmail}) telah dihantar kepada pihak Admin untuk kelulusan. Sila tunggu kelulusan Admin sebelum log masuk.`,
            error: `Permohonan akses akaun Pasukan (${cleanEmail}) sedang menunggu kelulusan daripada pihak Admin.`
          });
          return;
        }
      }

      if (currentApproval.status === "pending") {
        // Re-notify admin
        sendTeamApprovalNotificationToAdmin(cleanEmail, isFirstTimePassword).catch(() => {});

        res.status(403).json({
          success: false,
          pendingApproval: true,
          email: cleanEmail,
          message: `Permohonan akses akaun Pasukan (${cleanEmail}) sedang menunggu kelulusan daripada pihak Admin. Notifikasi telah dihantar.`,
          error: `Akaun (${cleanEmail}) belum diluluskan oleh pihak Admin.`
        });
        return;
      }

      if (currentApproval.status === "rejected") {
        res.status(403).json({
          success: false,
          isRejected: true,
          email: cleanEmail,
          error: `Akses ditolak: Permohonan akaun (${cleanEmail}) tidak diluluskan oleh pihak Admin.`
        });
        return;
      }
    }

    // GENERATE TOKEN & RETURN SUCCESS
    const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const token = signSessionToken({
      email: cleanEmail,
      name: cleanEmail.split("@")[0],
      role,
      exp
    });

    res.json({
      success: true,
      message: isFirstTimePassword 
        ? "PIN / Password anda berjaya dicipta & log masuk berjaya!" 
        : `Log masuk berjaya sebagai ${role.toUpperCase()}.`,
      token,
      user: {
        email: cleanEmail,
        name: cleanEmail.split("@")[0],
        role
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat log masuk password." });
  }
});

// Admin Get All Team Approvals
app.get("/api/auth/approvals", requireAdminOnlyAuth, (_req: Request, res: Response) => {
  try {
    const approvals = loadTeamApprovals();
    const teamEmails = getMergedTeamEmails();
    const passwords = loadUserPasswords();

    // Merge any teamEmails not yet in approvals map
    teamEmails.forEach(em => {
      if (!approvals[em]) {
        approvals[em] = {
          email: em,
          name: em.split("@")[0],
          status: "approved",
          requestedAt: new Date().toISOString(),
          reviewedAt: new Date().toISOString(),
          reviewedBy: "Admin Pre-configured"
        };
      }
    });

    const list = Object.values(approvals).map(item => ({
      ...item,
      hasPassword: Boolean(passwords[item.email] && passwords[item.email].hash)
    }));

    // Sort: pending first, then by requestedAt desc
    list.sort((a, b) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;
      return new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime();
    });

    res.json({
      success: true,
      approvals: list,
      pendingCount: list.filter(i => i.status === "pending").length,
      approvedCount: list.filter(i => i.status === "approved").length
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat memuat senarai kelulusan." });
  }
});

// Admin Approve / Reject Team Member
app.post("/api/auth/approve-team", requireAdminOnlyAuth, (req: Request, res: Response) => {
  try {
    const admin = (req as any).authUser;
    const { email, status, notes } = req.body;
    const cleanEmail = (email || "").trim().toLowerCase();

    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Alamat email diperlukan." });
      return;
    }

    if (!["approved", "rejected", "pending"].includes(status)) {
      res.status(400).json({ success: false, error: "Status mestilah 'approved', 'rejected' atau 'pending'." });
      return;
    }

    const approvals = loadTeamApprovals();
    const existing: TeamApprovalRecord = approvals[cleanEmail] || {
      email: cleanEmail,
      name: cleanEmail.split("@")[0],
      status: "pending",
      requestedAt: new Date().toISOString()
    };

    approvals[cleanEmail] = {
      ...existing,
      status,
      notes: notes || existing.notes || "",
      reviewedAt: new Date().toISOString(),
      reviewedBy: admin?.email || PRIMARY_ADMIN_EMAIL
    };
    saveTeamApprovals(approvals);

    // If approved, ensure email is also added to roles_config teamEmails
    if (status === "approved") {
      const rolesConfig = loadRolesConfig();
      if (!rolesConfig.teamEmails.includes(cleanEmail)) {
        rolesConfig.teamEmails.push(cleanEmail);
        saveRolesConfig(rolesConfig);
      }
    } else if (status === "rejected") {
      const rolesConfig = loadRolesConfig();
      rolesConfig.teamEmails = rolesConfig.teamEmails.filter(e => e.toLowerCase() !== cleanEmail);
      saveRolesConfig(rolesConfig);
    }

    res.json({
      success: true,
      message: `Status kebenaran untuk ${cleanEmail} telah ditukar kepada ${status.toUpperCase()}.`,
      record: approvals[cleanEmail]
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat menukar status kelulusan." });
  }
});

// Live pending approvals status for all devices and Admin dashboards
app.get("/api/auth/approvals-status", (_req: Request, res: Response) => {
  try {
    const approvals = loadTeamApprovals();
    const passwords = loadUserPasswords();
    const pendingList = Object.values(approvals)
      .filter(item => item.status === "pending")
      .map(item => ({
        email: item.email,
        name: item.name || item.email.split("@")[0],
        requestedAt: item.requestedAt,
        hasPassword: Boolean(passwords[item.email] && passwords[item.email].hash)
      }));

    res.json({
      success: true,
      pendingCount: pendingList.length,
      pendingList,
      adminEmail: PRIMARY_ADMIN_EMAIL
    });
  } catch (error: any) {
    res.status(500).json({ success: false, pendingCount: 0, pendingList: [], error: error.message });
  }
});

// Request / Resend Approval Notification to Admin maktabahumrr@gmail.com
app.post("/api/auth/request-approval", async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    const cleanEmail = (email || "").trim().toLowerCase();

    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Alamat email diperlukan." });
      return;
    }

    const approvals = loadTeamApprovals();
    if (!approvals[cleanEmail]) {
      approvals[cleanEmail] = {
        email: cleanEmail,
        name: cleanEmail.split("@")[0],
        status: "pending",
        requestedAt: new Date().toISOString()
      };
      saveTeamApprovals(approvals);
    }

    await sendTeamApprovalNotificationToAdmin(cleanEmail);

    res.json({
      success: true,
      message: `Notifikasi permohonan akses telah dihantar semula ke email ${PRIMARY_ADMIN_EMAIL}.`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat menghantar permohonan kelulusan." });
  }
});

// Admin Test Email Notification to maktabahumrr@gmail.com
app.post("/api/auth/test-email-notification", requireAdminOnlyAuth, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).authUser;
    await sendTeamApprovalNotificationToAdmin("test-member@frozenbergerak.com", true);
    res.json({
      success: true,
      message: `Notifikasi ujian dan push notification telah dihantar untuk admin (${PRIMARY_ADMIN_EMAIL}).`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Gagal menghantar notifikasi ujian." });
  }
});

// ============================================================================
// AKSES TEAM GOOGLE SHEETS API ENDPOINTS (Tab: AKSES TEAM)
// Columns: ID | NAMA | EMAIL | TARIKH | STATUS (Pending / Approved / Rejected)
// ============================================================================

// Check Team Access status by email (used on login & session restore to block Pending/Rejected)
app.get("/api/team-access/status", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  try {
    const cleanEmail = String(req.query.email || "").trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Email diperlukan." });
      return;
    }
    const result = await checkSingleTeamAccessStatus(cleanEmail);
    res.json({
      success: true,
      email: cleanEmail,
      isAdmin: result.isAdmin,
      status: result.status,
      sheetStatus: result.status === "unregistered" ? "Unregistered" : toSheetTeamAccessStatus(result.status),
      record: result.record,
      source: result.source
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat menyemak status AKSES TEAM." });
  }
});

// Register new team member directly into tab AKSES TEAM (Status: Pending) + Email maktabahumrr@gmail.com
app.post("/api/team-access/register", async (req: Request, res: Response) => {
  try {
    const { email, nama, name, sendEmail = true } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Alamat email diperlukan." });
      return;
    }

    const cleanName = String(nama || name || cleanEmail.split("@")[0]).trim();
    const nowMalay = new Date().toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" });

    // 1. If admin email, auto-approved
    const adminList = getMergedAdminEmails();
    if (cleanEmail === PRIMARY_ADMIN_EMAIL.toLowerCase() || adminList.includes(cleanEmail)) {
      res.json({
        success: true,
        isAdmin: true,
        status: "approved",
        sheetStatus: "Approved",
        message: "Akaun Admin disahkan secara automatik."
      });
      return;
    }

    // 2. Post to Google Apps Script (writes to AKSES TEAM tab + sends MailApp email to maktabahumrr@gmail.com)
    const gasRes = await postToAppsScriptJson({
      action: "TEAM_ACCESS_REGISTER",
      email: cleanEmail,
      nama: cleanName,
      name: cleanName,
      tarikh: nowMalay,
      status: "Pending",
      sendEmail: sendEmail !== false
    });

    const resolvedStatus = gasRes?.status
      ? normalizeTeamAccessStatus(gasRes.status)
      : "pending";

    const record: TeamApprovalRecord = {
      id: gasRes?.record?.id || `AKS-${Date.now().toString().slice(-4)}`,
      email: cleanEmail,
      nama: gasRes?.record?.nama || cleanName,
      name: gasRes?.record?.nama || cleanName,
      tarikh: gasRes?.record?.tarikh || nowMalay,
      requestedAt: gasRes?.record?.tarikh || nowMalay,
      status: resolvedStatus
    };

    // 3. Mirror to local cache
    const approvals = loadTeamApprovals();
    approvals[cleanEmail] = record;
    saveTeamApprovals(approvals);

    // 4. Send Web Push (and fallback email webhook ONLY if GAS TEAM_ACCESS_REGISTER didn't send email itself)
    const gasHandledEmail = Boolean(gasRes && gasRes.success && gasRes.record && gasRes.emailSent);
    if (resolvedStatus === "pending" && sendEmail !== false) {
      sendTeamApprovalNotificationToAdmin(cleanEmail, true, cleanName, !gasHandledEmail).catch(() => {});
    }

    res.json({
      success: true,
      status: resolvedStatus,
      sheetStatus: toSheetTeamAccessStatus(resolvedStatus),
      record,
      sheetsSynced: Boolean(gasRes && gasRes.success && gasRes.record),
      emailSent: gasHandledEmail || Boolean(getAppsScriptUrl()),
      message: resolvedStatus === "approved"
        ? `Akaun (${cleanEmail}) telah diluluskan dalam tab AKSES TEAM.`
        : `Permohonan pendaftaran (${cleanName}) telah dihantar ke tab AKSES TEAM dengan status Pending. Emel notifikasi telah dihantar ke ${PRIMARY_ADMIN_EMAIL}.`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat mendaftar akses team." });
  }
});

// Admin: Fetch full applicants list directly from tab AKSES TEAM
app.get("/api/team-access/list", requireAdminOnlyAuth, async (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  try {
    const { records, source } = await fetchTeamAccessFromGoogleSheets();
    res.json({
      success: true,
      source,
      approvals: records,
      pendingCount: records.filter((r) => r.status === "pending").length,
      approvedCount: records.filter((r) => r.status === "approved").length,
      rejectedCount: records.filter((r) => r.status === "rejected").length,
      adminEmail: PRIMARY_ADMIN_EMAIL
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Gagal memuat senarai daripada tab AKSES TEAM." });
  }
});

// Admin: Update status in tab AKSES TEAM to Approved / Rejected / Pending
app.post("/api/team-access/update", requireAdminOnlyAuth, async (req: Request, res: Response) => {
  try {
    const admin = (req as any).authUser;
    const { email, id, nama, status } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanId = String(id || "").trim();

    if (!cleanEmail && !cleanId) {
      res.status(400).json({ success: false, error: "Email atau ID pemohon diperlukan." });
      return;
    }

    const normalizedStatus = normalizeTeamAccessStatus(status);
    const sheetStatus = toSheetTeamAccessStatus(normalizedStatus);

    // 1. Update Google Sheets tab AKSES TEAM via Apps Script (also sends decision email to applicant)
    const gasRes = await postToAppsScriptJson({
      action: "TEAM_ACCESS_UPDATE",
      email: cleanEmail,
      id: cleanId,
      nama,
      status: sheetStatus,
      sendEmail: req.body?.sendEmail !== false
    });

    // 2. Update local approvals cache
    const approvals = loadTeamApprovals();
    const existing = approvals[cleanEmail] || {
      id: cleanId || undefined,
      email: cleanEmail,
      nama: nama || cleanEmail.split("@")[0],
      name: nama || cleanEmail.split("@")[0],
      tarikh: new Date().toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" }),
      requestedAt: new Date().toISOString(),
      status: normalizedStatus
    };

    const updatedRec: TeamApprovalRecord = {
      ...existing,
      ...(gasRes?.record || {}),
      email: cleanEmail || gasRes?.record?.email || existing.email,
      status: normalizedStatus,
      reviewedAt: new Date().toISOString(),
      reviewedBy: admin?.email || PRIMARY_ADMIN_EMAIL
    };

    if (updatedRec.email) {
      approvals[updatedRec.email] = updatedRec;
      saveTeamApprovals(approvals);

      const rolesConfig = loadRolesConfig();
      if (normalizedStatus === "approved") {
        if (!rolesConfig.teamEmails.includes(updatedRec.email)) {
          rolesConfig.teamEmails.push(updatedRec.email);
          saveRolesConfig(rolesConfig);
        }
      } else {
        rolesConfig.teamEmails = rolesConfig.teamEmails.filter((e) => e.toLowerCase() !== updatedRec.email);
        saveRolesConfig(rolesConfig);
      }
    }

    const applicantEmailSent = Boolean(gasRes && gasRes.applicantEmailSent);
    res.json({
      success: true,
      sheetsSynced: Boolean(gasRes && gasRes.success),
      applicantEmailSent,
      status: normalizedStatus,
      sheetStatus,
      record: updatedRec,
      teamEmails: getMergedTeamEmails(),
      message: (sheetStatus === "Approved" || sheetStatus === "Rejected")
        ? `Status akses untuk ${updatedRec.email} berjaya dikemaskini kepada ${sheetStatus}${applicantEmailSent ? " & emel makluman telah dihantar kepada pemohon" : ""}.`
        : `Status akses untuk ${updatedRec.email} berjaya dikemaskini kepada ${sheetStatus}.`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Gagal mengemaskini status AKSES TEAM." });
  }
});

// Resend Admin email notification for pending team member
app.post("/api/team-access/resend", async (req: Request, res: Response) => {
  try {
    const cleanEmail = String(req.body?.email || "").trim().toLowerCase();
    const cleanName = String(req.body?.nama || req.body?.name || (cleanEmail ? cleanEmail.split("@")[0] : "Ahli Team")).trim();
    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Alamat email diperlukan." });
      return;
    }

    const gasRes = await postToAppsScriptJson({
      action: "TEAM_ACCESS_RESEND",
      email: cleanEmail,
      nama: cleanName
    });

    const gasHandledEmail = Boolean(gasRes && gasRes.success);
    await sendTeamApprovalNotificationToAdmin(cleanEmail, false, cleanName, !gasHandledEmail);

    res.json({
      success: true,
      message: `Notifikasi emel telah dihantar ke ${PRIMARY_ADMIN_EMAIL}.`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Gagal menghantar semula notifikasi emel." });
  }
});

// Admin: Send real test email to maktabahumrr@gmail.com + Web Push
app.post("/api/team-access/test-email", requireAdminOnlyAuth, async (_req: Request, res: Response) => {
  try {
    await sendTeamApprovalNotificationToAdmin("ujian-team@frozenbergerak.com", true, "Ujian Sistem", true);
    res.json({
      success: true,
      message: `Emel ujian & notifikasi push telah dihantar ke ${PRIMARY_ADMIN_EMAIL}.`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Gagal menghantar emel ujian." });
  }
});

// Lightweight pending count for Admin header/schedule badge (reads AKSES TEAM)
app.get("/api/team-access/pending-count", async (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  try {
    const { records, source } = await fetchTeamAccessFromGoogleSheets();
    const pendingList = records
      .filter((r) => r.status === "pending")
      .map((r) => ({
        id: r.id,
        nama: r.nama || r.name,
        email: r.email,
        tarikh: r.tarikh || r.requestedAt,
        status: r.status
      }));
    res.json({
      success: true,
      source,
      pendingCount: pendingList.length,
      pendingList,
      adminEmail: PRIMARY_ADMIN_EMAIL
    });
  } catch (error: any) {
    res.status(500).json({ success: false, pendingCount: 0, pendingList: [], error: error.message });
  }
});

// Change Password for Logged In Admin / Team User
app.post("/api/auth/change-password", requireAdminOrTeamAuth, (req: Request, res: Response) => {
  try {
    const user = (req as any).authUser;
    const { currentPassword, newPassword, confirmPassword } = req.body;

    const cleanPass = (newPassword || "").trim();
    const cleanConfirm = (confirmPassword || "").trim();

    if (!cleanPass) {
      res.status(400).json({ success: false, error: "Sila masukkan password baharu." });
      return;
    }

    if (cleanConfirm && cleanPass !== cleanConfirm) {
      res.status(400).json({ success: false, error: "Pengesahan password tidak sepadan." });
      return;
    }

    if (cleanPass.length < 3) {
      res.status(400).json({ success: false, error: "Password mestilah sekurang-kurangnya 3 aksara/digit." });
      return;
    }

    const passwords = loadUserPasswords();
    const existing = passwords[user.email];

    if (existing && existing.hash) {
      const cur = (currentPassword || "").trim();
      if (!cur) {
        res.status(400).json({ success: false, error: "Sila masukkan password semasa anda." });
        return;
      }
      if (!verifyPassword(cur, existing)) {
        res.status(401).json({ success: false, error: "Password semasa tidak tepat." });
        return;
      }
    }

    const { hash, salt } = hashPassword(cleanPass);
    passwords[user.email] = {
      hash,
      salt,
      updatedAt: new Date().toISOString()
    };
    saveUserPasswords(passwords);

    res.json({
      success: true,
      message: "Password anda telah berjaya dikemaskini!"
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat menukar password." });
  }
});

// Admin Reset Password for Team member
app.post("/api/auth/reset-user-password", requireAdminOnlyAuth, (req: Request, res: Response) => {
  try {
    const { targetEmail } = req.body;
    const cleanEmail = (targetEmail || "").trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Sila nyatakan email pengguna." });
      return;
    }

    const passwords = loadUserPasswords();
    if (passwords[cleanEmail]) {
      delete passwords[cleanEmail];
      saveUserPasswords(passwords);
    }

    res.json({
      success: true,
      message: `Password untuk akaun ${cleanEmail} telah diset semula. Pengguna boleh mencipta password baharu semasa log masuk seterusnya.`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat reset password." });
  }
});

// Verify Google Identity Services Sign-In
app.post("/api/auth/verify-google", (req: Request, res: Response) => {
  try {
    const { email, name, picture, credential } = req.body;
    let verifiedEmail = (email || "").trim().toLowerCase();
    let verifiedName = name || "";
    let verifiedPicture = picture || "";

    // If a Google JWT credential is provided, decode payload safely
    if (credential && typeof credential === "string") {
      try {
        const parts = credential.split(".");
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf-8"));
          if (payload.email) {
            verifiedEmail = String(payload.email).trim().toLowerCase();
            verifiedName = payload.name || verifiedName;
            verifiedPicture = payload.picture || verifiedPicture;
          }
        }
      } catch (err) {
        console.warn("Could not parse Google credential JWT:", err);
      }
    }

    if (!verifiedEmail) {
      res.status(400).json({ success: false, error: "Alamat email Google diperlukan." });
      return;
    }

    const adminEmails = getMergedAdminEmails();
    const teamEmails = getMergedTeamEmails();

    let role: "admin" | "team" | null = null;

    if (adminEmails.includes(verifiedEmail)) {
      role = "admin";
    } else if (teamEmails.includes(verifiedEmail)) {
      role = "team";
    }

    // If no specific emails are set in environment/config yet, allow initial configuration
    if (!role && adminEmails.length === 0 && teamEmails.length === 0) {
      // First user becomes admin and gets registered in roles config
      role = "admin";
      const currentConfig = loadRolesConfig();
      currentConfig.adminEmails.push(verifiedEmail);
      saveRolesConfig(currentConfig);
      console.log(`Initial Admin registered: ${verifiedEmail}`);
    }

    if (!role) {
      res.status(403).json({
        success: false,
        error: `Akses Ditolak: Akaun Google (${verifiedEmail}) tiada dalam senarai ADMIN atau TEAM FrozenBergerak yang dibenarkan.`,
        email: verifiedEmail
      });
      return;
    }

    // 7 days expiration
    const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const token = signSessionToken({
      email: verifiedEmail,
      name: verifiedName || verifiedEmail.split("@")[0],
      picture: verifiedPicture,
      role,
      exp
    });

    res.json({
      success: true,
      message: `Log masuk berjaya sebagai ${role.toUpperCase()}.`,
      token,
      user: {
        email: verifiedEmail,
        name: verifiedName || verifiedEmail.split("@")[0],
        picture: verifiedPicture,
        role
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat semasa mengesahkan akaun Google." });
  }
});

// Verify Firebase Authentication (Email/Password & Token)
app.post("/api/auth/firebase-login", async (req: Request, res: Response) => {
  try {
    const { email, uid, idToken } = req.body;
    const cleanEmail = (email || "").trim().toLowerCase();

    if (!cleanEmail) {
      res.status(400).json({ success: false, error: "Alamat email Firebase diperlukan." });
      return;
    }

    const adminEmails = getMergedAdminEmails();
    const teamEmails = getMergedTeamEmails();
    const isPrimaryAdmin = cleanEmail === PRIMARY_ADMIN_EMAIL.toLowerCase();

    let role: "admin" | "team" = (adminEmails.includes(cleanEmail) || isPrimaryAdmin) ? "admin" : "team";

    // If team, check approval status
    if (role === "team") {
      const approvals = loadTeamApprovals();
      let currentApproval = approvals[cleanEmail];

      if (!currentApproval) {
        if (teamEmails.includes(cleanEmail)) {
          currentApproval = {
            email: cleanEmail,
            name: cleanEmail.split("@")[0],
            status: "approved",
            requestedAt: new Date().toISOString(),
            reviewedAt: new Date().toISOString(),
            reviewedBy: "Admin Pre-approved"
          };
          approvals[cleanEmail] = currentApproval;
          saveTeamApprovals(approvals);
        } else {
          // New team member registering via Firebase
          currentApproval = {
            email: cleanEmail,
            name: cleanEmail.split("@")[0],
            status: "pending",
            requestedAt: new Date().toISOString()
          };
          approvals[cleanEmail] = currentApproval;
          saveTeamApprovals(approvals);

          // Send admin notification
          sendTeamApprovalNotificationToAdmin(cleanEmail, true).catch(() => {});

          res.status(403).json({
            success: false,
            pendingApproval: true,
            email: cleanEmail,
            message: `Akaun Firebase (${cleanEmail}) berjaya didaftarkan. Permohonan akses pasukan sedang menunggu kelulusan daripada Admin (${PRIMARY_ADMIN_EMAIL}). Sila hubungi admin untuk kelulusan sebelum log masuk.`,
            error: `Permohonan akses akaun Pasukan (${cleanEmail}) sedang menunggu kelulusan daripada pihak Admin.`
          });
          return;
        }
      }

      if (currentApproval.status === "pending") {
        sendTeamApprovalNotificationToAdmin(cleanEmail, false).catch(() => {});
        res.status(403).json({
          success: false,
          pendingApproval: true,
          email: cleanEmail,
          message: `Akaun Firebase (${cleanEmail}) sedang menunggu kelulusan daripada pihak Admin (${PRIMARY_ADMIN_EMAIL}). Notifikasi telah dimajukan.`,
          error: `Akaun (${cleanEmail}) belum diluluskan oleh pihak Admin.`
        });
        return;
      }

      if (currentApproval.status === "rejected") {
        res.status(403).json({
          success: false,
          isRejected: true,
          email: cleanEmail,
          error: `Akses ditolak: Permohonan akaun (${cleanEmail}) tidak diluluskan oleh pihak Admin.`
        });
        return;
      }
    }

    // Generate 7-day session token
    const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const token = signSessionToken({
      email: cleanEmail,
      uid: uid || cleanEmail,
      name: cleanEmail.split("@")[0],
      role,
      exp
    });

    res.json({
      success: true,
      message: `Log masuk Firebase Authentication berjaya sebagai ${role.toUpperCase()}.`,
      token,
      user: {
        email: cleanEmail,
        uid: uid || cleanEmail,
        name: cleanEmail.split("@")[0],
        role,
        isPrimaryAdmin
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat semasa log masuk Firebase." });
  }
});

// Verify Team PIN (Strictly for TEAM role, never elevates to ADMIN)
app.post("/api/auth/login-pin", (req: Request, res: Response) => {
  try {
    const { pin, email } = req.body;
    const cleanPin = (pin || "").trim();
    const cleanEmail = (email || "").trim().toLowerCase();

    const allowedPins = [
      process.env.TEAM_PIN,
      "frozen888"
    ].filter(Boolean) as string[];

    if (!cleanPin || !allowedPins.includes(cleanPin)) {
      res.status(401).json({
        success: false,
        error: "PIN Pasukan tidak tepat. Sila hubungi Admin untuk mendapatkan PIN bertugas yang sah."
      });
      return;
    }

    // PIN authentication is strictly for TEAM access
    const role: "team" = "team";
    const finalEmail = cleanEmail || "team@frozenbergerak.local";
    const finalName = "Team FrozenBergerak";

    const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const token = signSessionToken({
      email: finalEmail,
      name: finalName,
      role,
      exp
    });

    res.json({
      success: true,
      message: "Log masuk PIN berjaya sebagai TEAM.",
      token,
      user: {
        email: finalEmail,
        name: finalName,
        role
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat semasa mengesahkan PIN." });
  }
});

// Get current logged in user details
app.get("/api/auth/me", (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const token = (authHeader && authHeader.startsWith("Bearer ")) 
    ? authHeader.slice(7) 
    : (req.headers["x-auth-token"] as string);

  if (!token) {
    res.json({ authenticated: false });
    return;
  }

  const { valid, user } = verifySessionToken(token);
  if (!valid || !user) {
    res.json({ authenticated: false });
    return;
  }

  res.json({
    authenticated: true,
    user
  });
});

// Get configured roles list (Protected for Admin)
app.get("/api/auth/roles", requireAdminOnlyAuth, (_req: Request, res: Response) => {
  const rolesConfig = loadRolesConfig();
  res.json({
    adminEmails: getMergedAdminEmails(),
    teamEmails: getMergedTeamEmails(),
    fileConfig: rolesConfig,
    envAdminEmails: (process.env.ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean),
    envTeamEmails: (process.env.TEAM_EMAILS || "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean)
  });
});

// Update configured roles list (Protected for Admin)
app.post("/api/auth/roles", requireAdminOnlyAuth, (req: Request, res: Response) => {
  try {
    const { adminEmails, teamEmails } = req.body;
    const cleanAdmins = Array.isArray(adminEmails) 
      ? adminEmails.map((e: string) => String(e).trim().toLowerCase()).filter(Boolean) 
      : [];
    const cleanTeams = Array.isArray(teamEmails) 
      ? teamEmails.map((e: string) => String(e).trim().toLowerCase()).filter(Boolean) 
      : [];

    saveRolesConfig({
      adminEmails: cleanAdmins,
      teamEmails: cleanTeams
    });

    res.json({
      success: true,
      message: "Senarai akaun ADMIN & TEAM berjaya dikemaskini.",
      adminEmails: getMergedAdminEmails(),
      teamEmails: getMergedTeamEmails()
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Gagal mengemaskini senarai kebenaran." });
  }
});

// ============================================================================
// JADUAL PERGERAKAN & TEAM UPDATE API ENDPOINTS
// ============================================================================

// Get Active Schedules (Public / Read-only for all customers)
// Columns: ID JADUAL | NAMA TEAM | TARIKH | MASA | KAWASAN | CATATAN | STATUS
app.get("/api/schedule", async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  try {
    const customSheet = req.query.sheet ? String(req.query.sheet).trim() : undefined;
    const fetchResult = await fetchScheduleFromGoogleSheet(customSheet);
    const deletedIds = loadDeletedScheduleIds();
    res.json({
      schedules: fetchResult.schedules,
      total: fetchResult.schedules.length,
      source: fetchResult.source,
      deletedIds,
      webAppUrl: getAppsScriptUrl(),
      webAppStatus: fetchResult.webAppStatus,
      webAppError: fetchResult.webAppError || null,
      hasGoogleSheetId: Boolean(process.env.GOOGLE_SHEET_ID && process.env.GOOGLE_SHEET_ID.trim()),
      hasGoogleSheetWebhook: Boolean(getAppsScriptUrl()),
      lastUpdated: new Date().toISOString()
    });
  } catch (error: any) {
    const deletedIds = loadDeletedScheduleIds();
    res.status(200).json({
      schedules: [],
      total: 0,
      source: "error",
      deletedIds,
      webAppStatus: "error",
      webAppError: error.message || "Gagal membaca data jadual dari Web App.",
      hasGoogleSheetId: Boolean(process.env.GOOGLE_SHEET_ID && process.env.GOOGLE_SHEET_ID.trim()),
      hasGoogleSheetWebhook: Boolean(getAppsScriptUrl()),
      lastUpdated: new Date().toISOString()
    });
  }
});

// Get Deleted Schedule IDs (Public endpoint for client syncing)
app.get("/api/schedule/deleted-ids", (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.json({ deletedIds: loadDeletedScheduleIds() });
});

// Force Sync from Google Sheets tab JADUAL (Protected for Admin/Team)
app.post("/api/schedule/sync", requireAdminOrTeamAuth, async (_req: Request, res: Response) => {
  try {
    const fetchResult = await fetchScheduleFromGoogleSheet();
    if (fetchResult.source !== "error") {
      res.json({
        success: true,
        message: `Berjaya menyegerakkan ${fetchResult.schedules.length} rekod jadual terus dari ${fetchResult.source === 'google_apps_script' ? 'Google Apps Script Web App' : 'tab JADUAL Google Sheets'}!`,
        schedules: fetchResult.schedules,
        source: fetchResult.source,
        webAppStatus: fetchResult.webAppStatus
      });
    } else {
      res.json({
        success: false,
        message: fetchResult.webAppError 
          ? `Status Web App: ${fetchResult.webAppError}` 
          : "Tidak dapat mengambil data baru dari Web App/Sheets.",
        schedules: [],
        source: "error",
        webAppStatus: fetchResult.webAppStatus,
        webAppError: fetchResult.webAppError
      });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Gagal menyegerakkan dengan Google Sheets." });
  }
});

// Team Update Schedule (Tambah / Edit) + Save to Google Sheet JADUAL + Trigger Push Notification
// PROTECTED: Only verified ADMIN or TEAM accounts
app.post("/api/schedule/update", requireAdminOrTeamAuth, async (req: Request, res: Response) => {
  try {
    const {
      id,
      teamName,
      driverName,
      date,
      tarikh,
      timeSlot,
      masa,
      locations,
      kawasan,
      status,
      notes,
      catatan,
      sendPushNotification = true,
      customNotificationTitle,
      customNotificationBody
    } = req.body;

    const finalLocations = (locations || kawasan || "").trim();
    if (!finalLocations) {
      res.status(400).json({ error: "Sila masukkan sekurang-kurangnya kawasan/laluan pergerakan." });
      return;
    }

    const scheduleId = (id && id.trim()) ? id.trim() : `JAD-${(Date.now().toString().slice(-4))}`;
    clearDeletedScheduleId(scheduleId);

    const currentSchedules = loadSchedule();
    const finalTeam = String(teamName || driverName || "Team Frozen 1").replace(/van\s*/gi, "Team ").trim();
    const finalDate = String(date || tarikh || `Hari Ini (${getTodayMalayDate()})`).trim();
    const finalTime = String(timeSlot || masa || "Waktu Operasi").trim();
    const finalNotes = String(notes || catatan || "").replace(/van\s*/gi, "kenderaan ").trim();
    const finalStatus = normalizeScheduleStatus(status || "Akan Datang");

    // Google Sheet JADUAL Schema:
    // ID JADUAL | NAMA TEAM | TARIKH | MASA | KAWASAN | CATATAN | STATUS
    const updatedRecord: ScheduleRecord = {
      id: scheduleId,
      teamName: finalTeam,
      driverName: finalTeam,
      date: finalDate,
      timeSlot: finalTime,
      locations: finalLocations,
      notes: finalNotes,
      status: finalStatus,
      lastUpdated: new Date().toISOString()
    };

    const existingIdx = currentSchedules.findIndex(s => s.id === scheduleId);
    const isNew = existingIdx < 0;

    if (existingIdx >= 0) {
      currentSchedules[existingIdx] = updatedRecord;
    } else {
      currentSchedules.unshift(updatedRecord);
    }

    saveSchedule(currentSchedules);

    // Sync to Google Sheet JADUAL tab via Webhook
    const syncResult = await syncToGoogleSheetWebhook(isNew ? "SCHEDULE_CREATE" : "SCHEDULE_UPDATE", updatedRecord);

    let pushResult = { sent: 0, failed: 0, total: 0 };

    // Trigger Push Notification to all subscribed devices
    if (sendPushNotification) {
      const isMoving = finalStatus.toLowerCase().includes("sedang") || finalStatus.toLowerCase().includes("bergerak");
      const notifTitle =
        customNotificationTitle ||
        (isMoving
          ? "FrozenBergerak 🚗 Sedang Bergerak!"
          : `FrozenBergerak 📍 Jadual Pergerakan ${isNew ? "Baharu" : "Dikemaskini"}`);
      const notifBody = customNotificationBody || `${finalTeam} (${finalStatus}) di ${finalLocations} • ${finalDate}, ${finalTime}.${finalNotes ? ` ${finalNotes}` : ''}`;

      pushResult = await broadcastPushNotification({
        title: notifTitle,
        body: notifBody,
        url: "/#section-jadual-pergerakan"
      });
    }

    res.json({
      success: true,
      message: `Jadual ${scheduleId} (${finalTeam}) berjaya disimpan dan disegerakkan!`,
      schedule: updatedRecord,
      googleSheetSync: syncResult,
      pushResult,
      totalSchedules: currentSchedules.length,
      schedules: currentSchedules
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Gagal mengemaskini jadual." });
  }
});

// Direct proxy to Google Apps Script Web App (Avoids browser CORS & redirect errors)
app.post("/api/schedule/gas-post", async (req: Request, res: Response) => {
  try {
    const payload = req.body;
    const action = payload.action || "SCHEDULE_CREATE";
    const data = payload.data || payload;
    const syncResult = await syncToGoogleSheetWebhook(action, data);
    res.json(syncResult);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || "Ralat proxy ke Google Apps Script." });
  }
});

// Delete a schedule item (Protected: Only verified ADMIN or TEAM accounts)
app.post("/api/schedule/delete", requireAdminOrTeamAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    if (!id) {
      res.status(400).json({ error: "ID Jadual diperlukan untuk memadam rekod." });
      return;
    }

    // Persist deleted ID globally so it is removed everywhere and never resurrected by Google Sheets CSV/cache
    recordDeletedScheduleId(id);

    const currentSchedules = loadSchedule();
    const filtered = currentSchedules.filter(s => s.id !== id);
    saveSchedule(filtered);

    // Sync delete to Google Sheets
    const syncResult = await syncToGoogleSheetWebhook("SCHEDULE_DELETE", { id });

    res.json({
      success: true,
      message: `Jadual ${id} berjaya dipadam daripada sistem secara kekal merentasi semua peranti.`,
      googleSheetSync: syncResult,
      schedules: filtered
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Gagal memadam jadual." });
  }
});

// Helper endpoint: Returns unified 2-spreadsheet Google Apps Script ready code (doGet & doPost)
app.get("/api/schedule/apps-script-code", (_req: Request, res: Response) => {
  const frozenSheetId = process.env.GOOGLE_SHEET_ID?.trim() || "1c4gL_FAsy5nuw_LQWq4djNA58kGpY1kQoVhDoT3w2Fw";
  const scriptCode = buildUnifiedAppsScriptCode(frozenSheetId, "");
  res.json({ scriptCode });
});

// ============================================================================
// MODUL STAMP FROZENBERGERAK (PROXY GOOGLE APPS SCRIPT & PENGESAHAN PIN TEAM)
// ============================================================================
const isAppsScriptExecUrl = (rawUrl: string): boolean =>
  /^https:\/\/script\.google(?:usercontent)?\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/i.test(rawUrl.trim());

const STAMP_GAS_ENDPOINT =
  process.env.STAMP_GAS_URL?.trim() ||
  process.env.VITE_STAMP_GAS_URL?.trim() ||
  (process.env.VITE_API_BASE_URL && isAppsScriptExecUrl(process.env.VITE_API_BASE_URL)
    ? process.env.VITE_API_BASE_URL.trim()
    : "") ||
  "https://script.google.com/macros/s/AKfycbzqZivnRY9YyM3d1I34eugzqpluKfAPfyB2VoVv7YEd2z-qHaYmYNMWhYqcK008ckwqOA/exec";

const STAMP_TEAM_MEMBERS = ["Nazihah", "Ahda", "Husna", "Alia"] as const;
type StampTeamMember = (typeof STAMP_TEAM_MEMBERS)[number];

const STAMP_ACCESS_MEMBERS = [...STAMP_TEAM_MEMBERS, "Pengurusan"] as const;
type StampAccessMember = (typeof STAMP_ACCESS_MEMBERS)[number];

const FIXED_STAMP_TEAM_PIN = process.env.STAMP_TEAM_PIN?.trim() || "929394";
const stampPinAttempts = new Map<string, { count: number; resetAt: number }>();

function normalizeStampTeamMember(rawTeam: unknown): StampTeamMember | null {
  const cleaned = String(rawTeam || "").trim().toLowerCase();
  const match = STAMP_TEAM_MEMBERS.find((member) => member.toLowerCase() === cleaned);
  return match || null;
}

function normalizeStampAccessMember(rawTeam: unknown): StampAccessMember | null {
  const cleaned = String(rawTeam || "").trim().toLowerCase();
  const match = STAMP_ACCESS_MEMBERS.find((member) => member.toLowerCase() === cleaned);
  return match || null;
}

function normalizeMalaysianPhoneServer(rawPhone: unknown): string {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";

  let normalized = digits;
  if (normalized.startsWith("0")) {
    normalized = `6${normalized}`;
  } else if (normalized.startsWith("1")) {
    normalized = `60${normalized}`;
  }

  if (!/^60\d{8,11}$/.test(normalized)) {
    return "";
  }
  return normalized;
}

function isStampPinConfigured(): boolean {
  return true;
}

function verifyStampPinSecret(submittedPin: string): boolean {
  const submittedDigest = crypto.createHash("sha256").update(submittedPin).digest();
  const expectedDigest = crypto.createHash("sha256").update(FIXED_STAMP_TEAM_PIN).digest();
  return crypto.timingSafeEqual(submittedDigest, expectedDigest);
}

const STAMP_CUSTOMERS_INDEX_FILE = path.join(DATA_DIR, "stamp_customers_index.json");

interface IndexedStampCustomer {
  phone: string;
  nama: string;
  kawasan: string;
  baki: number;
  sasaran: number;
  jumlahTebus: number;
  updatedAt: string;
}

function toStampInt(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.trunc(val);
  if (typeof val === "string") {
    const cleaned = val.replace(/[^\d-]/g, "");
    const parsed = Number.parseInt(cleaned, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function readStampCustomersIndex(): IndexedStampCustomer[] {
  if (!fs.existsSync(STAMP_CUSTOMERS_INDEX_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(STAMP_CUSTOMERS_INDEX_FILE, "utf-8"));
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item) => item && typeof item.phone === "string" && typeof item.nama === "string"
      );
    }
  } catch {
    // ignore malformed cache file
  }
  return [];
}

function writeStampCustomersIndex(records: IndexedStampCustomer[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STAMP_CUSTOMERS_INDEX_FILE, JSON.stringify(records, null, 2), "utf-8");
  } catch {
    // non-fatal disk write error
  }
}

function upsertStampCustomerIndex(
  rawGasData: any,
  fallbackPhone: string,
  fallbackNama?: string,
  fallbackKawasan?: string
): void {
  if (!rawGasData || typeof rawGasData !== "object") return;
  const statusStr = String(rawGasData?.status || "").toLowerCase();
  if (statusStr === "not_found" || statusStr === "error" || rawGasData?.found === false) {
    return;
  }

  const source =
    rawGasData?.pelanggan || rawGasData?.customer || rawGasData?.data || rawGasData;
  const phone = normalizeMalaysianPhoneServer(
    source?.phone_id || source?.phone || source?.telefon || source?.no_telefon || source?.no_tel || fallbackPhone
  );
  if (!phone) return;

  const namaRaw = String(
    source?.nama || source?.name || source?.nama_pelanggan || source?.pelanggan || fallbackNama || ""
  ).trim();
  const kawasan = String(
    source?.kawasan || source?.area || source?.lokasi || fallbackKawasan || ""
  ).trim();
  const baki = Math.max(
    0,
    toStampInt(
      source?.baki_stamp ??
        source?.baki ??
        source?.stamp_semasa ??
        source?.stamps ??
        rawGasData?.baki_stamp ??
        rawGasData?.baki,
      0
    )
  );
  const sasaran = Math.max(
    1,
    toStampInt(
      source?.sasaran_tebus ??
        source?.sasaran ??
        rawGasData?.tetapan?.sasaran_tebus ??
        rawGasData?.sasaran_tebus ??
        10,
      10
    )
  );
  const jumlahTebus = Math.max(
    0,
    toStampInt(
      source?.jumlah_tebus ??
        source?.tebus_count ??
        source?.total_tebus ??
        source?.jumlahTebus ??
        rawGasData?.jumlah_tebus,
      0
    )
  );

  const hasCustomerFields =
    Boolean(namaRaw) ||
    Boolean(rawGasData?.pelanggan) ||
    Boolean(rawGasData?.customer) ||
    source?.baki_stamp !== undefined ||
    source?.baki !== undefined ||
    rawGasData?.baki_stamp !== undefined ||
    rawGasData?.baki !== undefined;

  if (!hasCustomerFields) return;

  const existing = readStampCustomersIndex();
  const prev = existing.find((item) => item.phone === phone);
  const nextEntry: IndexedStampCustomer = {
    phone,
    nama: namaRaw || prev?.nama || "Pelanggan FrozenBergerak",
    kawasan: kawasan || prev?.kawasan || "",
    baki,
    sasaran,
    jumlahTebus,
    updatedAt: new Date().toISOString(),
  };

  const filtered = existing.filter((item) => item.phone !== phone);
  filtered.unshift(nextEntry);
  writeStampCustomersIndex(filtered);
}

function signStampTeamToken(team: StampAccessMember): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      scope: "stamp_team",
      team,
      exp: Date.now() + 8 * 60 * 60 * 1000,
    })
  ).toString("base64url");
  const signature = crypto.createHmac("sha256", AUTH_SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function signStampPinVerifiedToken(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      scope: "stamp_pin_verified",
      exp: Date.now() + 15 * 60 * 1000,
    })
  ).toString("base64url");
  const signature = crypto.createHmac("sha256", AUTH_SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function verifyStampPinVerifiedToken(token: string): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [header, body, signature] = parts;

  const expectedSignature = crypto.createHmac("sha256", AUTH_SECRET).update(`${header}.${body}`).digest("base64url");
  try {
    const sigBuf = Buffer.from(signature, "utf-8");
    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return false;
    }
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
    if (payload.scope !== "stamp_pin_verified") return false;
    if (payload.exp && Date.now() > payload.exp) return false;
    return true;
  } catch {
    return false;
  }
}

function verifyStampTeamToken(token: string): { valid: boolean; team?: StampAccessMember } {
  if (!token || typeof token !== "string") return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false };
  const [header, body, signature] = parts;

  const expectedSignature = crypto.createHmac("sha256", AUTH_SECRET).update(`${header}.${body}`).digest("base64url");
  try {
    const sigBuf = Buffer.from(signature, "utf-8");
    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return { valid: false };
    }
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
    if (payload.scope !== "stamp_team") return { valid: false };
    if (payload.exp && Date.now() > payload.exp) return { valid: false };
    const validTeam = normalizeStampAccessMember(payload.team);
    if (!validTeam) return { valid: false };
    return { valid: true, team: validTeam };
  } catch {
    return { valid: false };
  }
}

function resolveStampTeamFromUser(user: { name?: string; email?: string; role?: string }): StampAccessMember {
  const combined = `${String(user.name || "").toLowerCase()} ${String(user.email || "").toLowerCase()}`;
  if (combined.includes("nazihah") || combined.includes("izyan") || combined.includes("anaghurabak")) {
    return "Nazihah";
  }
  if (combined.includes("ahda")) return "Ahda";
  if (combined.includes("husna") || combined.includes("ummuanas")) return "Husna";
  if (combined.includes("alia")) return "Alia";
  return "Nazihah";
}

function requireStampTeamAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    res.status(401).json({
      ok: false,
      success: false,
      error: "Akses disekat: Sila log masuk di Jadual atau masukkan PIN Team terlebih dahulu.",
      code: "STAMP_AUTH_REQUIRED",
    });
    return;
  }

  // 1. Accept dedicated stamp_team PIN token
  const verified = verifyStampTeamToken(token);
  if (verified.valid && verified.team) {
    (req as any).stampTeam = verified.team;
    next();
    return;
  }

  // 2. Accept unified Jadual login session token (fb_auth_token / HMAC or Firebase ID token)
  const unified = verifySessionToken(token);
  if (unified.valid && unified.user && (unified.user.role === "admin" || unified.user.role === "team")) {
    (req as any).stampTeam = resolveStampTeamFromUser(unified.user);
    (req as any).authUser = unified.user;
    next();
    return;
  }

  res.status(403).json({
    ok: false,
    success: false,
    error: "Sesi Panel Team telah tamat atau tidak sah. Sila log masuk semula di Jadual atau masukkan PIN Team.",
    code: "STAMP_SESSION_INVALID",
  });
}

async function callStampGas(
  action: "semak" | "tambah" | "tebus" | "laras" | "senarai",
  params: Record<string, string | number>
): Promise<{ ok: boolean; statusCode: number; data: any }> {
  try {
    let response: globalThis.Response;
    if (action === "semak" || action === "senarai") {
      const url = new URL(STAMP_GAS_ENDPOINT);
      url.searchParams.set("action", action);
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          url.searchParams.set(k, String(v));
        }
      });
      response = await fetch(url.toString(), {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(12000),
      });
    } else {
      response = await fetch(STAMP_GAS_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action, ...params }),
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });
    }

    const contentType = response.headers.get("content-type") || "";
    const rawText = await response.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    if (!parsed || typeof parsed !== "object") {
      console.warn("[StampGAS] Non-JSON response", {
        action,
        status: response.status,
        redirected: response.redirected,
        contentType,
        snippet: rawText.slice(0, 120),
      });
      return {
        ok: false,
        statusCode: 502,
        data: {
          ok: false,
          status: "error",
          success: false,
          message:
            "Pelayan Google Apps Script tidak memulangkan respons JSON yang sah. Pastikan deployment diset kepada Anyone dan cuba sebentar lagi.",
        },
      };
    }

    return {
      ok: response.ok,
      statusCode: response.ok ? 200 : response.status,
      data: parsed,
    };
  } catch (err: any) {
    const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
    console.warn("[StampGAS] Fetch error", {
      action,
      reason: isTimeout ? "timeout" : err?.message || "network_error",
    });
    return {
      ok: false,
      statusCode: 504,
      data: {
        ok: false,
        status: "error",
        success: false,
        message: isTimeout
          ? "Sambungan ke pelayan stamp mengambil masa terlalu lama. Sila cuba lagi."
          : "Gagal menghubungi pelayan stamp FrozenBergerak. Sila semak sambungan internet.",
      },
    };
  }
}

app.get("/api/stamp/pin-status", (_req: Request, res: Response) => {
  res.json({
    isPinConfigured: true,
    requiresFirstRunSetup: false,
  });
});

app.post("/api/stamp/pin-setup", (_req: Request, res: Response) => {
  res.status(409).json({
    success: false,
    error: "PIN Panel Team sudah ditetapkan. Sila log masuk terus menggunakan PIN team.",
  });
});

app.post("/api/stamp/verify-pin", (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  try {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const existingAttempt = stampPinAttempts.get(clientIp);
    if (existingAttempt && existingAttempt.resetAt > now && existingAttempt.count >= 10) {
      res.status(429).json({
        ok: false,
        success: false,
        valid: false,
        code: "RATE_LIMITED",
        error: "Terlalu banyak percubaan PIN salah. Sila tunggu 10 minit sebelum mencuba semula.",
      });
      return;
    }

    const rawPinToken = typeof req.body?.pinToken === "string" ? req.body.pinToken.trim() : "";
    const hasTeamField = req.body?.team !== undefined && req.body?.team !== null && String(req.body.team).trim() !== "";
    const team = hasTeamField ? normalizeStampAccessMember(req.body?.team) : null;

    if (hasTeamField && !team) {
      res.status(400).json({
        ok: false,
        success: false,
        valid: false,
        code: "INVALID_TEAM",
        error: "Sila pilih ahli team atau Pengurusan (Nazihah, Ahda, Husna, Alia, atau Pengurusan).",
      });
      return;
    }

    if (rawPinToken) {
      if (!verifyStampPinVerifiedToken(rawPinToken)) {
        res.status(401).json({
          ok: false,
          success: false,
          valid: false,
          code: "STAMP_SESSION_INVALID",
          error: "Sesi pengesahan PIN telah tamat. Sila masukkan PIN semula.",
        });
        return;
      }

      if (!team) {
        res.status(400).json({
          ok: false,
          success: false,
          valid: false,
          code: "TEAM_REQUIRED",
          error: "Sila pilih ahli team atau Pengurusan.",
        });
        return;
      }

      const token = signStampTeamToken(team);
      res.json({
        ok: true,
        success: true,
        valid: true,
        token,
        team,
        greeting: team === "Pengurusan" ? "Mod Pantauan Pengurusan" : "Semoga murah rezeki",
        message:
          team === "Pengurusan"
            ? "Akses Pengurusan berjaya dibuka."
            : `Selamat bertugas, ${team}. Semoga murah rezeki!`,
      });
      return;
    }

    const cleanPin = String(req.body?.pin || "").trim();
    if (!cleanPin) {
      res.status(400).json({
        ok: false,
        success: false,
        valid: false,
        code: "PIN_REQUIRED",
        error: "Sila masukkan PIN Team.",
      });
      return;
    }

    if (!verifyStampPinSecret(cleanPin)) {
      const nextCount = existingAttempt && existingAttempt.resetAt > now ? existingAttempt.count + 1 : 1;
      stampPinAttempts.set(clientIp, {
        count: nextCount,
        resetAt: now + 10 * 60 * 1000,
      });
      res.status(401).json({
        ok: false,
        success: false,
        valid: false,
        code: "INVALID_PIN",
        error: "PIN tidak tepat. Sila semak semula PIN Panel Team.",
      });
      return;
    }

    stampPinAttempts.delete(clientIp);

    if (!team) {
      const pinToken = signStampPinVerifiedToken();
      res.json({
        ok: true,
        success: true,
        valid: true,
        pinVerified: true,
        pinToken,
      });
      return;
    }

    const token = signStampTeamToken(team);
    res.json({
      ok: true,
      success: true,
      valid: true,
      token,
      team,
      greeting: team === "Pengurusan" ? "Mod Pantauan Pengurusan" : "Semoga murah rezeki",
      message:
        team === "Pengurusan"
          ? "Akses Pengurusan berjaya dibuka."
          : `Selamat bertugas, ${team}. Semoga murah rezeki!`,
    });
  } catch (error: any) {
    console.error("[verify-pin] Unexpected error:", error?.message || error);
    res.status(500).json({
      ok: false,
      success: false,
      valid: false,
      code: "SERVER_ERROR",
      error: "Ralat pengesahan PIN Team. Sila cuba sebentar lagi.",
    });
  }
});

app.get("/api/stamp/semak", async (req: Request, res: Response) => {
  const normalizedPhone = normalizeMalaysianPhoneServer(req.query.phone);
  if (!normalizedPhone) {
    res.status(400).json({
      status: "error",
      success: false,
      message: "Nombor telefon tidak sah. Contoh format: 6012345678.",
    });
    return;
  }

  const result = await callStampGas("semak", { phone: normalizedPhone });
  if (result.ok) {
    upsertStampCustomerIndex(result.data, normalizedPhone);
  }
  res.status(result.statusCode).json({
    ...result.data,
    normalizedPhone,
  });
});

function parseStampCustomerListFromRaw(rawGasData: any): IndexedStampCustomer[] | null {
  if (!rawGasData || typeof rawGasData !== "object") return null;
  const nestedData =
    rawGasData.data && typeof rawGasData.data === "object" && !Array.isArray(rawGasData.data)
      ? rawGasData.data
      : null;
  const candidate = Array.isArray(rawGasData)
    ? rawGasData
    : Array.isArray(rawGasData.customers)
      ? rawGasData.customers
      : Array.isArray(rawGasData.pelanggan)
        ? rawGasData.pelanggan
        : Array.isArray(rawGasData.senarai)
          ? rawGasData.senarai
          : Array.isArray(rawGasData.senarai_pelanggan)
            ? rawGasData.senarai_pelanggan
            : Array.isArray(rawGasData.semua_pelanggan)
              ? rawGasData.semua_pelanggan
              : Array.isArray(rawGasData.records)
                ? rawGasData.records
                : Array.isArray(rawGasData.rows)
                  ? rawGasData.rows
                  : Array.isArray(rawGasData.list)
                    ? rawGasData.list
                    : Array.isArray(rawGasData.result)
                      ? rawGasData.result
                      : Array.isArray(rawGasData.data)
                        ? rawGasData.data
                        : nestedData
                          ? nestedData.customers ||
                            nestedData.pelanggan ||
                            nestedData.senarai ||
                            nestedData.records ||
                            nestedData.rows ||
                            nestedData.list ||
                            null
                          : null;

  if (!Array.isArray(candidate)) return null;

  const defaultSasaran = Math.max(
    1,
    toStampInt(
      rawGasData.tetapan?.sasaran_tebus ??
        rawGasData.tetapan?.sasaran ??
        rawGasData.sasaran_tebus ??
        10,
      10
    )
  );
  const nowIso = new Date().toISOString();
  const seen = new Map<string, IndexedStampCustomer>();
  for (const row of candidate) {
    if (!row || typeof row !== "object") continue;
    const phone = normalizeMalaysianPhoneServer(
      row.phone_id || row.phone || row.telefon || row.no_telefon || row.no_tel || row.noTel || row.hp
    );
    if (!phone) continue;
    const nama =
      String(row.nama || row.name || row.nama_pelanggan || row.pelanggan || "").trim() ||
      "Pelanggan FrozenBergerak";
    const kawasan = String(row.kawasan || row.area || row.lokasi || "").trim();
    const baki = Math.max(
      0,
      toStampInt(row.baki_stamp ?? row.baki ?? row.stamp_semasa ?? row.stamps ?? row.jumlah_stamp_terkumpul, 0)
    );
    const sasaran = Math.max(1, toStampInt(row.sasaran_tebus ?? row.sasaran ?? defaultSasaran, defaultSasaran));
    const jumlahTebus = Math.max(0, toStampInt(row.jumlah_tebus ?? row.tebus_count ?? row.total_tebus ?? row.jumlahTebus, 0));
    seen.set(phone, {
      phone,
      nama,
      kawasan,
      baki,
      sasaran,
      jumlahTebus,
      updatedAt: String(row.kemaskini_terakhir || row.updatedAt || row.tarikh || row.tarikh_daftar || nowIso),
    });
  }
  return Array.from(seen.values());
}

async function fetchStampCustomersFromSheetCsv(): Promise<IndexedStampCustomer[] | null> {
  const rawSheet = process.env.STAMP_SHEET_ID?.trim();
  if (!rawSheet) return null;
  const match = rawSheet.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const sheetId = match ? match[1] : rawSheet;
  if (!sheetId) return null;

  const tabCandidates = ["Pelanggan", "PELANGGAN", "Stamp", "STAMP", ""];
  for (const tab of tabCandidates) {
    try {
      const url = tab
        ? `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`
        : `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const csvText = await res.text();
      if (!csvText || csvText.trim().startsWith("<")) continue;
      const rows = parseCSV(csvText);
      if (rows.length < 2) continue;

      const headers = rows[0].map((h) => h.trim().toLowerCase());
      const phoneIdx = headers.findIndex(
        (h) => h.includes("phone_id") || h.includes("tel") || h.includes("phone") || h.includes("hp")
      );
      if (phoneIdx === -1) continue;
      const nameIdx = headers.findIndex((h) => h.includes("nama") || h.includes("name"));
      const areaIdx = headers.findIndex((h) => h.includes("kawasan") || h.includes("area") || h.includes("lokasi"));
      const bakiIdx = headers.findIndex((h) => h.includes("baki") || h.includes("stamp"));
      const sasaranIdx = headers.findIndex((h) => h.includes("sasaran"));
      const tebusIdx = headers.findIndex((h) => h.includes("tebus"));

      const nowIso = new Date().toISOString();
      const map = new Map<string, IndexedStampCustomer>();
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i];
        const phone = normalizeMalaysianPhoneServer(cols[phoneIdx]);
        if (!phone) continue;
        const nama = (nameIdx >= 0 ? cols[nameIdx] : "").trim() || "Pelanggan FrozenBergerak";
        const kawasan = (areaIdx >= 0 ? cols[areaIdx] : "").trim();
        const baki = Math.max(0, toStampInt(bakiIdx >= 0 ? cols[bakiIdx] : 0, 0));
        const sasaran = Math.max(1, toStampInt(sasaranIdx >= 0 ? cols[sasaranIdx] : 10, 10));
        const jumlahTebus = Math.max(0, toStampInt(tebusIdx >= 0 ? cols[tebusIdx] : 0, 0));
        map.set(phone, { phone, nama, kawasan, baki, sasaran, jumlahTebus, updatedAt: nowIso });
      }
      if (map.size > 0) {
        return Array.from(map.values());
      }
    } catch {
      // try next tab candidate
    }
  }
  return null;
}

app.get("/api/stamp/ringkasan", requireStampTeamAuth, async (_req: Request, res: Response) => {
  let gasListUnsupported = false;

  // 1. Cuba ambil senarai penuh terus daripada Google Apps Script (action=senarai)
  const gasResult = await callStampGas("senarai", { phone: "60123456789" });
  const gasList = gasResult.ok ? parseStampCustomerListFromRaw(gasResult.data) : null;
  if (gasList) {
    writeStampCustomersIndex(gasList);
    const rawTotal = toStampInt(
      gasResult.data?.totalCustomers ??
        gasResult.data?.total ??
        gasResult.data?.jumlah_pelanggan ??
        gasResult.data?.jumlah ??
        gasResult.data?.count,
      gasList.length
    );
    res.json({
      ok: true,
      success: true,
      totalCustomers: Math.max(rawTotal, gasList.length),
      customers: gasList,
      gasListUnsupported: false,
    });
    return;
  }

  const gasMsg = String(gasResult.data?.message || "").toLowerCase();
  if (gasMsg.includes("tindakan") || gasMsg.includes("tidak dikenali")) {
    gasListUnsupported = true;
  }

  // 2. Cuba baca terus daripada Google Sheet CSV jika STAMP_SHEET_ID dikonfigurasi
  const csvList = await fetchStampCustomersFromSheetCsv();
  if (csvList) {
    writeStampCustomersIndex(csvList);
    res.json({
      success: true,
      totalCustomers: csvList.length,
      customers: csvList,
      gasListUnsupported: false,
    });
    return;
  }

  // 3. Rekod pelanggan yang telah disegerakkan melalui sambungan Google Sheets
  const customers = readStampCustomersIndex();
  res.json({
    success: true,
    totalCustomers: customers.length,
    customers,
    gasListUnsupported,
  });
});

app.post("/api/stamp/tambah", requireStampTeamAuth, async (req: Request, res: Response) => {
  if ((req as any).stampTeam === "Pengurusan") {
    res.status(403).json({
      status: "error",
      success: false,
      message: "Mod Pengurusan adalah untuk pantauan bacaan sahaja.",
    });
    return;
  }
  const normalizedPhone = normalizeMalaysianPhoneServer(req.body?.phone);
  const nama = String(req.body?.nama || "").trim().slice(0, 120);
  const kawasan = String(req.body?.kawasan || "").trim().slice(0, 150);
  const catatan = String(req.body?.catatan || "").trim().slice(0, 300);
  const jumlah = Number.parseInt(String(req.body?.jumlah ?? "1"), 10);
  const team = normalizeStampTeamMember(req.body?.team) || normalizeStampTeamMember((req as any).stampTeam) || "Nazihah";

  if (!normalizedPhone) {
    res.status(400).json({
      status: "error",
      success: false,
      message: "Nombor telefon pelanggan tidak sah. Contoh: 6012345678.",
    });
    return;
  }

  if (!nama) {
    res.status(400).json({
      status: "error",
      success: false,
      message: "Sila masukkan nama pelanggan.",
    });
    return;
  }

  if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 50) {
    res.status(400).json({
      status: "error",
      success: false,
      message: "Jumlah stamp mestilah nombor bulat antara 1 hingga 50.",
    });
    return;
  }

  const result = await callStampGas("tambah", {
    phone: normalizedPhone,
    nama,
    kawasan,
    jumlah,
    team,
    catatan,
  });

  if (result.ok && result.data?.status !== "error" && result.data?.success !== false) {
    upsertStampCustomerIndex(result.data, normalizedPhone, nama, kawasan);
  }

  res.status(result.statusCode).json({
    ...result.data,
    normalizedPhone,
  });
});

app.post("/api/stamp/tebus", requireStampTeamAuth, async (req: Request, res: Response) => {
  if ((req as any).stampTeam === "Pengurusan") {
    res.status(403).json({
      status: "error",
      success: false,
      message: "Mod Pengurusan adalah untuk pantauan bacaan sahaja.",
    });
    return;
  }
  const normalizedPhone = normalizeMalaysianPhoneServer(req.body?.phone);
  const catatan = String(req.body?.catatan || "").trim().slice(0, 300);
  const team = normalizeStampTeamMember(req.body?.team) || normalizeStampTeamMember((req as any).stampTeam) || "Nazihah";

  if (!normalizedPhone) {
    res.status(400).json({
      status: "error",
      success: false,
      message: "Nombor telefon pelanggan tidak sah.",
    });
    return;
  }

  const result = await callStampGas("tebus", {
    phone: normalizedPhone,
    team,
    catatan,
  });

  if (result.ok && result.data?.status !== "error" && result.data?.success !== false) {
    upsertStampCustomerIndex(result.data, normalizedPhone);
  }

  res.status(result.statusCode).json({
    ...result.data,
    normalizedPhone,
  });
});

app.post("/api/stamp/laras", requireStampTeamAuth, async (req: Request, res: Response) => {
  if ((req as any).stampTeam === "Pengurusan") {
    res.status(403).json({
      status: "error",
      success: false,
      message: "Mod Pengurusan adalah untuk pantauan bacaan sahaja.",
    });
    return;
  }
  const normalizedPhone = normalizeMalaysianPhoneServer(req.body?.phone);
  const perubahan = Number.parseInt(String(req.body?.perubahan ?? "0"), 10);
  const catatan = String(req.body?.catatan || "").trim().slice(0, 300);
  const team = normalizeStampTeamMember(req.body?.team) || normalizeStampTeamMember((req as any).stampTeam) || "Nazihah";

  if (!normalizedPhone) {
    res.status(400).json({
      status: "error",
      success: false,
      message: "Nombor telefon pelanggan tidak sah.",
    });
    return;
  }

  if (!Number.isInteger(perubahan) || perubahan === 0 || perubahan < -50 || perubahan > 50) {
    res.status(400).json({
      status: "error",
      success: false,
      message: "Nilai pelarasan mestilah nombor bulat bukan sifar antara -50 hingga +50.",
    });
    return;
  }

  const result = await callStampGas("laras", {
    phone: normalizedPhone,
    perubahan,
    team,
    catatan,
  });

  if (result.ok && result.data?.status !== "error" && result.data?.success !== false) {
    upsertStampCustomerIndex(result.data, normalizedPhone);
  }

  res.status(result.statusCode).json({
    ...result.data,
    normalizedPhone,
  });
});

const CUSTOM_COVERAGE_AREAS_FILE = path.join(DATA_DIR, "custom_coverage_areas.json");
const VALID_COVERAGE_TEAM_NAMES = ["Nazihah", "Ahda", "Husna", "Alia"] as const;

interface StoredCustomCoverageArea {
  name: string;
  teams: string[];
  updatedAt?: string;
}

function normalizeCoverageAreaTeams(rawTeams: unknown): string[] {
  if (!Array.isArray(rawTeams)) return [];
  const lowerSet = new Set(
    rawTeams.map((t) => String(t || "").trim().toLowerCase()).filter(Boolean)
  );
  return VALID_COVERAGE_TEAM_NAMES.filter((name) => lowerSet.has(name.toLowerCase()));
}

function readCustomCoverageAreasFile(): StoredCustomCoverageArea[] {
  if (!fs.existsSync(CUSTOM_COVERAGE_AREAS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(CUSTOM_COVERAGE_AREAS_FILE, "utf-8"));
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const list: StoredCustomCoverageArea[] = [];
    for (const item of parsed) {
      const name = String(item?.name || "").trim();
      if (!name) continue;
      const lower = name.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      const teams = normalizeCoverageAreaTeams(item?.teams);
      if (teams.length === 0) continue;
      list.push({
        name,
        teams,
        updatedAt: typeof item?.updatedAt === "string" ? item.updatedAt : undefined,
      });
    }
    return list.sort((a, b) =>
      a.name.localeCompare(b.name, "ms", { sensitivity: "base" })
    );
  } catch {
    return [];
  }
}

function writeCustomCoverageAreasFile(areas: StoredCustomCoverageArea[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const sorted = [...areas].sort((a, b) =>
      a.name.localeCompare(b.name, "ms", { sensitivity: "base" })
    );
    fs.writeFileSync(CUSTOM_COVERAGE_AREAS_FILE, JSON.stringify(sorted, null, 2), "utf-8");
  } catch (err) {
    console.warn("[CoverageAreas] Failed to write custom_coverage_areas.json:", err);
  }
}

app.get("/api/coverage-areas", (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.json({
    success: true,
    areas: readCustomCoverageAreasFile(),
  });
});

app.post("/api/coverage-areas", requireAdminOrTeamAuth, (req: Request, res: Response) => {
  const name = String(req.body?.name || "").trim().slice(0, 120);
  const teams = normalizeCoverageAreaTeams(req.body?.teams);

  if (!name) {
    res.status(400).json({ success: false, error: "Nama kawasan diperlukan." });
    return;
  }
  if (teams.length === 0) {
    res.status(400).json({
      success: false,
      error: "Sila pilih sekurang-kurangnya satu team in-charge.",
    });
    return;
  }

  const current = readCustomCoverageAreasFile();
  const lowerName = name.toLowerCase();
  const existingIdx = current.findIndex((a) => a.name.toLowerCase() === lowerName);
  const nowIso = new Date().toISOString();

  if (existingIdx >= 0) {
    current[existingIdx] = {
      name: current[existingIdx].name,
      teams,
      updatedAt: nowIso,
    };
  } else {
    current.push({
      name,
      teams,
      updatedAt: nowIso,
    });
  }

  writeCustomCoverageAreasFile(current);
  res.json({
    success: true,
    areas: readCustomCoverageAreasFile(),
  });
});

// Ensure unmatched /api/* routes and JSON parse errors return JSON, never HTML SPA fallback
app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({
    ok: false,
    success: false,
    code: "API_NOT_FOUND",
    error: "Endpoint API tidak ditemui.",
  });
});

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith("/api")) {
    next(err);
    return;
  }
  const isBadJson = err instanceof SyntaxError && "body" in err;
  console.error(`[API Error] ${req.method} ${req.path}:`, err?.message || err);
  res.status(isBadJson ? 400 : 500).json({
    ok: false,
    success: false,
    code: isBadJson ? "INVALID_JSON_REQUEST" : "SERVER_ERROR",
    error: isBadJson
      ? "Format permintaan tidak sah."
      : "Pelayan sedang mengalami gangguan sementara. Sila cuba sebentar lagi.",
  });
});

// Vite middleware & Static serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FrozenBergerak server running on http://localhost:${PORT}`);
  });
}

startServer();
