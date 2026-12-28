import crypto from "crypto";

const DEFAULT_STAMP_GAS_URL =
  "https://script.google.com/macros/s/AKfycbzqZivnRY9YyM3d1I34eugzqpluKfAPfyB2VoVv7YEd2z-qHaYmYNMWhYqcK008ckwqOA/exec";

const STAMP_TEAM_MEMBERS = ["Nazihah", "Ahda", "Husna", "Alia"];
const STAMP_ACCESS_MEMBERS = [...STAMP_TEAM_MEMBERS, "Pengurusan"];

function isAppsScriptExecUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return false;
  return /^https:\/\/script\.google(?:usercontent)?\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/i.test(value);
}

function getStampGasEndpoint() {
  const fromStampGas = String(process.env.STAMP_GAS_URL || "").trim();
  if (fromStampGas) return fromStampGas;

  const fromViteStampGas = String(process.env.VITE_STAMP_GAS_URL || "").trim();
  if (fromViteStampGas) return fromViteStampGas;

  // Support deployments that placed the Apps Script /exec URL in VITE_API_BASE_URL
  const fromApiBase = String(process.env.VITE_API_BASE_URL || "").trim();
  if (isAppsScriptExecUrl(fromApiBase)) return fromApiBase;

  return DEFAULT_STAMP_GAS_URL;
}

function getStampTeamPin() {
  return String(process.env.STAMP_TEAM_PIN || "").trim() || "929394";
}

function getAuthSecret() {
  const explicit = String(process.env.AUTH_SECRET || process.env.STAMP_AUTH_SECRET || "").trim();
  if (explicit) return explicit;
  // Deterministic fallback across stateless serverless cold starts when AUTH_SECRET is not set
  return crypto
    .createHash("sha256")
    .update(`frozenbergerak-stamp:${getStampTeamPin()}:${getStampGasEndpoint()}`)
    .digest("hex");
}

function getCorsHeaders(event) {
  const origin = event?.headers?.origin || event?.headers?.Origin || "";
  const configuredOrigin = process.env.URL || process.env.DEPLOY_PRIME_URL || process.env.APP_URL || "";
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization",
  };

  if (
    origin &&
    (!configuredOrigin ||
      origin === configuredOrigin ||
      origin.endsWith(".netlify.app") ||
      origin.endsWith(".netlify.live"))
  ) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(statusCode, payload, headers) {
  return {
    statusCode,
    headers,
    body: JSON.stringify(payload),
  };
}

function normalizeStampTeamMember(rawTeam) {
  const cleaned = String(rawTeam || "").trim().toLowerCase();
  return STAMP_TEAM_MEMBERS.find((member) => member.toLowerCase() === cleaned) || null;
}

function normalizeStampAccessMember(rawTeam) {
  const cleaned = String(rawTeam || "").trim().toLowerCase();
  return STAMP_ACCESS_MEMBERS.find((member) => member.toLowerCase() === cleaned) || null;
}

function normalizeMalaysianPhone(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  let normalized = digits;
  if (normalized.startsWith("0")) {
    normalized = `6${normalized}`;
  } else if (normalized.startsWith("1")) {
    normalized = `60${normalized}`;
  }
  return /^60\d{8,11}$/.test(normalized) ? normalized : "";
}

function verifyPinSecret(submittedPin) {
  const submittedDigest = crypto.createHash("sha256").update(String(submittedPin || "")).digest();
  const expectedDigest = crypto.createHash("sha256").update(getStampTeamPin()).digest();
  return crypto.timingSafeEqual(submittedDigest, expectedDigest);
}

function signToken(payloadObj) {
  const secret = getAuthSecret();
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

function verifyToken(token, expectedScope) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expectedSignature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`${header}.${body}`)
    .digest("base64url");

  try {
    const sigBuf = Buffer.from(signature, "utf-8");
    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
    if (payload.scope !== expectedScope) return null;
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function resolveStampTeamFromIdentity(rawName, rawEmail) {
  const combined = `${String(rawName || "").toLowerCase()} ${String(rawEmail || "").toLowerCase()}`;
  if (combined.includes("nazihah") || combined.includes("izyan") || combined.includes("anaghurabak")) {
    return "Nazihah";
  }
  if (combined.includes("ahda")) return "Ahda";
  if (combined.includes("husna") || combined.includes("ummuanas")) return "Husna";
  if (combined.includes("alia")) return "Alia";
  return "Nazihah";
}

function verifyUnifiedSessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;

  // 1. HMAC-signed session token from Jadual login
  const expectedSignature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`${header}.${body}`)
    .digest("base64url");
  try {
    const sigBuf = Buffer.from(signature, "utf-8");
    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
      if (payload.exp && Date.now() > payload.exp) return null;
      if (payload.role === "admin" || payload.role === "team") {
        return {
          team: resolveStampTeamFromIdentity(payload.name, payload.email),
          role: payload.role,
        };
      }
    }
  } catch {
    // continue to Firebase ID token check
  }

  // 2. Firebase ID token from Jadual Google/Email login
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
    const email = String(payload.email || "").toLowerCase();
    const isFirebase =
      (payload.iss && String(payload.iss).includes("securetoken.google.com")) ||
      (payload.aud && String(payload.aud).includes("frozen-bergerak"));
    const expMs = payload.exp ? (payload.exp > 1e11 ? payload.exp : payload.exp * 1000) : 0;
    if (expMs && Date.now() > expMs) return null;
    if (email || isFirebase) {
      return {
        team: resolveStampTeamFromIdentity(payload.name, email || payload.sub),
        role: email === "maktabahumrr@gmail.com" ? "admin" : "team",
      };
    }
  } catch {
    return null;
  }

  return null;
}

function extractBearerToken(event) {
  const authHeader = event?.headers?.authorization || event?.headers?.Authorization || "";
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return "";
}

function parseBodySafe(event) {
  if (!event?.body) return { ok: true, data: {} };
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString("utf-8")
      : String(event.body);
    if (!raw.trim()) return { ok: true, data: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { ok: false, data: null };
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, data: null };
  }
}

function extractRoute(event) {
  const fromQuery = String(event?.queryStringParameters?.route || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
  if (fromQuery) return fromQuery;

  const rawPath = String(event?.path || "").trim();
  const match = rawPath.match(/(?:stamp-api|api\/stamp)\/([^/?#]+)/i);
  if (match && match[1]) {
    return match[1].toLowerCase();
  }
  return "";
}

async function callStampGas(action, params) {
  const endpoint = getStampGasEndpoint();
  try {
    let response;
    if (action === "semak" || action === "senarai") {
      const url = new URL(endpoint);
      url.searchParams.set("action", action);
      Object.entries(params || {}).forEach(([k, v]) => {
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
      // text/plain avoids CORS preflight issues and matches Google Apps Script doPost handling
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action, ...params }),
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });
    }

    const contentType = response.headers.get("content-type") || "";
    const rawText = await response.text();
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    if (!parsed || typeof parsed !== "object") {
      console.warn("[Netlify Stamp] Non-JSON response from Apps Script", {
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
  } catch (err) {
    const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
    console.warn("[Netlify Stamp] Apps Script fetch error", {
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
          ? "Sambungan ke pelayan setem mengambil masa terlalu lama. Sila cuba lagi."
          : "Gagal menghubungi pelayan setem FrozenBergerak. Sila cuba sebentar lagi.",
      },
    };
  }
}

function toStampInt(val, fallback = 0) {
  if (typeof val === "number" && Number.isFinite(val)) return Math.trunc(val);
  if (typeof val === "string") {
    const cleaned = val.replace(/[^\d-]/g, "");
    const parsed = Number.parseInt(cleaned, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

const warmCustomerCache = new Map();

function upsertWarmCustomer(rawGasData, fallbackPhone, fallbackNama, fallbackKawasan) {
  if (!rawGasData || typeof rawGasData !== "object") return;
  const statusStr = String(rawGasData.status || "").toLowerCase();
  if (statusStr === "not_found" || statusStr === "error" || rawGasData.found === false) return;

  const source = rawGasData.pelanggan || rawGasData.customer || rawGasData.data || rawGasData;
  const phone = normalizeMalaysianPhone(
    source?.phone_id ||
      source?.phone ||
      source?.telefon ||
      source?.no_telefon ||
      source?.no_tel ||
      source?.noTel ||
      source?.hp ||
      fallbackPhone
  );
  if (!phone) return;

  const hasCustomerFields =
    Boolean(source?.nama || source?.name || source?.nama_pelanggan || fallbackNama) ||
    Boolean(rawGasData.pelanggan || rawGasData.customer) ||
    source?.baki_stamp !== undefined ||
    source?.baki !== undefined;
  if (!hasCustomerFields) return;

  const prev = warmCustomerCache.get(phone);
  warmCustomerCache.set(phone, {
    phone,
    nama:
      String(source?.nama || source?.name || source?.nama_pelanggan || fallbackNama || prev?.nama || "").trim() ||
      "Pelanggan FrozenBergerak",
    kawasan: String(source?.kawasan || source?.area || source?.lokasi || fallbackKawasan || prev?.kawasan || "").trim(),
    baki: Math.max(
      0,
      toStampInt(
        source?.baki_stamp ??
          source?.baki ??
          source?.stamp_semasa ??
          source?.stamps ??
          rawGasData.baki_stamp ??
          rawGasData.baki ??
          prev?.baki,
        0
      )
    ),
    sasaran: Math.max(
      1,
      toStampInt(
        source?.sasaran_tebus ??
          source?.sasaran ??
          rawGasData.tetapan?.sasaran_tebus ??
          rawGasData.tetapan?.sasaran ??
          rawGasData.sasaran_tebus ??
          prev?.sasaran,
        10
      )
    ),
    jumlahTebus: Math.max(
      0,
      toStampInt(
        source?.jumlah_tebus ??
          source?.tebus_count ??
          source?.total_tebus ??
          source?.jumlahTebus ??
          rawGasData.jumlah_tebus ??
          prev?.jumlahTebus,
        0
      )
    ),
    updatedAt: String(
      source?.kemaskini_terakhir ||
        source?.updatedAt ||
        source?.tarikh ||
        source?.tarikh_daftar ||
        new Date().toISOString()
    ),
  });
}

function parseCustomerList(rawGasData) {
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
        nestedData?.tetapan?.sasaran_tebus ??
        rawGasData.sasaran_tebus ??
        10,
      10
    )
  );
  const nowIso = new Date().toISOString();
  const seen = new Map();
  for (const row of candidate) {
    if (!row || typeof row !== "object") continue;
    const phone = normalizeMalaysianPhone(
      row.phone_id ||
        row.phone ||
        row.telefon ||
        row.no_telefon ||
        row.no_tel ||
        row.noTel ||
        row.hp
    );
    if (!phone) continue;
    seen.set(phone, {
      phone,
      nama:
        String(row.nama || row.name || row.nama_pelanggan || row.pelanggan || "").trim() ||
        "Pelanggan FrozenBergerak",
      kawasan: String(row.kawasan || row.area || row.lokasi || "").trim(),
      baki: Math.max(
        0,
        toStampInt(
          row.baki_stamp ??
            row.baki ??
            row.stamp_semasa ??
            row.stamps ??
            row.jumlah_stamp_terkumpul,
          0
        )
      ),
      sasaran: Math.max(1, toStampInt(row.sasaran_tebus ?? row.sasaran ?? defaultSasaran, defaultSasaran)),
      jumlahTebus: Math.max(
        0,
        toStampInt(row.jumlah_tebus ?? row.tebus_count ?? row.total_tebus ?? row.jumlahTebus, 0)
      ),
      updatedAt: String(row.kemaskini_terakhir || row.updatedAt || row.tarikh || row.tarikh_daftar || nowIso),
    });
  }
  return Array.from(seen.values());
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      row.push(cell);
      cell = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

async function fetchCustomersFromSheetCsv() {
  const rawSheet = String(process.env.STAMP_SHEET_ID || "").trim();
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
      const rows = parseCsvRows(csvText);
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
      const map = new Map();
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i];
        const phone = normalizeMalaysianPhone(cols[phoneIdx]);
        if (!phone) continue;
        map.set(phone, {
          phone,
          nama: (nameIdx >= 0 ? cols[nameIdx] : "").trim() || "Pelanggan FrozenBergerak",
          kawasan: (areaIdx >= 0 ? cols[areaIdx] : "").trim(),
          baki: Math.max(0, toStampInt(bakiIdx >= 0 ? cols[bakiIdx] : 0, 0)),
          sasaran: Math.max(1, toStampInt(sasaranIdx >= 0 ? cols[sasaranIdx] : 10, 10)),
          jumlahTebus: Math.max(0, toStampInt(tebusIdx >= 0 ? cols[tebusIdx] : 0, 0)),
          updatedAt: nowIso,
        });
      }
      if (map.size > 0) return Array.from(map.values());
    } catch {
      // try next tab candidate
    }
  }
  return null;
}

const pinAttempts = new Map();

export const handler = async (event) => {
  const headers = getCorsHeaders(event);

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers, body: "" };
  }

  const route = extractRoute(event);

  try {
    if (route === "pin-status" && event.httpMethod === "GET") {
      return jsonResponse(
        200,
        { ok: true, success: true, isPinConfigured: true, requiresFirstRunSetup: false },
        headers
      );
    }

    if (route === "pin-setup" && event.httpMethod === "POST") {
      return jsonResponse(
        409,
        {
          ok: false,
          success: false,
          error: "PIN Panel Team sudah ditetapkan. Sila log masuk terus menggunakan PIN team.",
        },
        headers
      );
    }

    if (route === "verify-pin" && event.httpMethod === "POST") {
      const parsedBody = parseBodySafe(event);
      if (!parsedBody.ok) {
        return jsonResponse(
          400,
          { ok: false, success: false, valid: false, code: "INVALID_JSON_REQUEST", error: "Format permintaan tidak sah." },
          headers
        );
      }

      const body = parsedBody.data;
      const clientIp =
        String(event?.headers?.["x-nf-client-connection-ip"] || event?.headers?.["x-forwarded-for"] || "unknown")
          .split(",")[0]
          .trim() || "unknown";
      const now = Date.now();
      const attempt = pinAttempts.get(clientIp);
      if (attempt && attempt.resetAt > now && attempt.count >= 10) {
        return jsonResponse(
          429,
          {
            ok: false,
            success: false,
            valid: false,
            code: "RATE_LIMITED",
            error: "Terlalu banyak percubaan PIN salah. Sila tunggu 10 minit sebelum mencuba semula.",
          },
          headers
        );
      }

      const rawPinToken = typeof body?.pinToken === "string" ? body.pinToken.trim() : "";
      const hasTeamField = body?.team !== undefined && body?.team !== null && String(body.team).trim() !== "";
      const team = hasTeamField ? normalizeStampAccessMember(body?.team) : null;

      if (hasTeamField && !team) {
        return jsonResponse(
          400,
          {
            ok: false,
            success: false,
            valid: false,
            code: "INVALID_TEAM",
            error: "Sila pilih ahli team atau Pengurusan (Nazihah, Ahda, Husna, Alia, atau Pengurusan).",
          },
          headers
        );
      }

      if (rawPinToken) {
        const verifiedPin = verifyToken(rawPinToken, "stamp_pin_verified");
        if (!verifiedPin) {
          return jsonResponse(
            401,
            {
              ok: false,
              success: false,
              valid: false,
              code: "STAMP_SESSION_INVALID",
              error: "Sesi pengesahan PIN telah tamat. Sila masukkan PIN semula.",
            },
            headers
          );
        }
        if (!team) {
          return jsonResponse(
            400,
            { ok: false, success: false, valid: false, code: "TEAM_REQUIRED", error: "Sila pilih ahli team atau Pengurusan." },
            headers
          );
        }

        const token = signToken({
          scope: "stamp_team",
          team,
          exp: Date.now() + 8 * 60 * 60 * 1000,
        });
        return jsonResponse(
          200,
          {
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
          },
          headers
        );
      }

      const cleanPin = String(body?.pin || "").trim();
      if (!cleanPin) {
        return jsonResponse(
          400,
          { ok: false, success: false, valid: false, code: "PIN_REQUIRED", error: "Sila masukkan PIN Team." },
          headers
        );
      }

      if (!verifyPinSecret(cleanPin)) {
        const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
        pinAttempts.set(clientIp, { count: nextCount, resetAt: now + 10 * 60 * 1000 });
        return jsonResponse(
          401,
          {
            ok: false,
            success: false,
            valid: false,
            code: "INVALID_PIN",
            error: "PIN tidak tepat. Sila semak semula PIN Panel Team.",
          },
          headers
        );
      }

      pinAttempts.delete(clientIp);

      if (!team) {
        const pinToken = signToken({
          scope: "stamp_pin_verified",
          exp: Date.now() + 15 * 60 * 1000,
        });
        return jsonResponse(
          200,
          { ok: true, success: true, valid: true, pinVerified: true, pinToken },
          headers
        );
      }

      const token = signToken({
        scope: "stamp_team",
        team,
        exp: Date.now() + 8 * 60 * 60 * 1000,
      });
      return jsonResponse(
        200,
        {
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
        },
        headers
      );
    }

    if (route === "semak" && event.httpMethod === "GET") {
      const normalizedPhone = normalizeMalaysianPhone(event?.queryStringParameters?.phone);
      if (!normalizedPhone) {
        return jsonResponse(
          400,
          { ok: false, status: "error", success: false, message: "Nombor telefon tidak sah. Contoh format: 60123456789." },
          headers
        );
      }
      const result = await callStampGas("semak", { phone: normalizedPhone });
      if (result.ok) {
        upsertWarmCustomer(result.data, normalizedPhone);
      }
      return jsonResponse(result.statusCode, { ...result.data, normalizedPhone }, headers);
    }

    // Protected routes require valid Bearer team token
    const bearer = extractBearerToken(event);
    if (!bearer) {
      return jsonResponse(
        401,
        {
          ok: false,
          success: false,
          code: "STAMP_AUTH_REQUIRED",
          error: "Akses disekat: Sila masukkan PIN Team terlebih dahulu untuk menguruskan setem.",
        },
        headers
      );
    }
    const verifiedSession = verifyToken(bearer, "stamp_team");
    const unifiedSession = verifiedSession ? null : verifyUnifiedSessionToken(bearer);
    const sessionTeam =
      normalizeStampAccessMember(verifiedSession?.team) ||
      normalizeStampAccessMember(unifiedSession?.team);
    if ((!verifiedSession && !unifiedSession) || !sessionTeam) {
      return jsonResponse(
        403,
        {
          ok: false,
          success: false,
          code: "STAMP_SESSION_INVALID",
          error: "Sesi Panel Team telah tamat atau tidak sah. Sila log masuk semula di Jadual atau masukkan PIN Team.",
        },
        headers
      );
    }

    if (route === "ringkasan" && event.httpMethod === "GET") {
      // 1. Try action=senarai directly from Google Apps Script
      const gasResult = await callStampGas("senarai", { phone: "60123456789" });
      const gasList = gasResult.ok ? parseCustomerList(gasResult.data) : null;
      if (gasList) {
        gasList.forEach((c) => warmCustomerCache.set(c.phone, c));
        const rawTotal = toStampInt(
          gasResult.data?.totalCustomers ??
            gasResult.data?.total ??
            gasResult.data?.jumlah_pelanggan ??
            gasResult.data?.jumlah ??
            gasResult.data?.count,
          gasList.length
        );
        return jsonResponse(
          200,
          {
            ok: true,
            success: true,
            totalCustomers: Math.max(rawTotal, gasList.length),
            customers: gasList,
            gasListUnsupported: false,
          },
          headers
        );
      }

      const gasMsg = String(gasResult.data?.message || gasResult.data?.error || "").toLowerCase();
      const gasListUnsupported =
        gasMsg.includes("tindakan") || gasMsg.includes("tidak dikenali") || !gasList;

      // 2. Try Google Sheet CSV fallback if STAMP_SHEET_ID is configured
      const csvList = await fetchCustomersFromSheetCsv();
      if (csvList) {
        csvList.forEach((c) => warmCustomerCache.set(c.phone, c));
        return jsonResponse(
          200,
          {
            ok: true,
            success: true,
            totalCustomers: csvList.length,
            customers: csvList,
            gasListUnsupported: false,
          },
          headers
        );
      }

      // 3. Fallback to warm-instance cache of customers seen during semak/tambah/tebus/laras
      const cachedList = Array.from(warmCustomerCache.values());
      return jsonResponse(
        200,
        {
          ok: true,
          success: true,
          totalCustomers: cachedList.length,
          customers: cachedList,
          gasListUnsupported,
        },
        headers
      );
    }

    if ((route === "tambah" || route === "tebus" || route === "laras") && event.httpMethod === "POST") {
      if (sessionTeam === "Pengurusan") {
        return jsonResponse(
          403,
          { ok: false, status: "error", success: false, message: "Mod Pengurusan adalah untuk pantauan bacaan sahaja." },
          headers
        );
      }

      const parsedBody = parseBodySafe(event);
      if (!parsedBody.ok) {
        return jsonResponse(
          400,
          { ok: false, status: "error", success: false, message: "Format permintaan tidak sah." },
          headers
        );
      }

      const body = parsedBody.data;
      const normalizedPhone = normalizeMalaysianPhone(body?.phone);
      const catatan = String(body?.catatan || "").trim().slice(0, 300);
      const team = normalizeStampTeamMember(body?.team) || normalizeStampTeamMember(sessionTeam) || "Nazihah";

      if (!normalizedPhone) {
        return jsonResponse(
          400,
          { ok: false, status: "error", success: false, message: "Nombor telefon pelanggan tidak sah." },
          headers
        );
      }

      if (route === "tambah") {
        const nama = String(body?.nama || "").trim().slice(0, 120);
        const kawasan = String(body?.kawasan || "").trim().slice(0, 150);
        const jumlah = Number.parseInt(String(body?.jumlah ?? "1"), 10);
        if (!nama) {
          return jsonResponse(400, { ok: false, status: "error", success: false, message: "Sila masukkan nama pelanggan." }, headers);
        }
        if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 50) {
          return jsonResponse(
            400,
            { ok: false, status: "error", success: false, message: "Jumlah setem mestilah nombor bulat antara 1 hingga 50." },
            headers
          );
        }
        const result = await callStampGas("tambah", { phone: normalizedPhone, nama, kawasan, jumlah, team, catatan });
        if (result.ok) {
          upsertWarmCustomer(result.data, normalizedPhone, nama, kawasan);
        }
        return jsonResponse(result.statusCode, { ...result.data, normalizedPhone }, headers);
      }

      if (route === "tebus") {
        const result = await callStampGas("tebus", { phone: normalizedPhone, team, catatan });
        if (result.ok) {
          upsertWarmCustomer(result.data, normalizedPhone);
        }
        return jsonResponse(result.statusCode, { ...result.data, normalizedPhone }, headers);
      }

      const perubahan = Number.parseInt(String(body?.perubahan ?? "0"), 10);
      if (!Number.isInteger(perubahan) || perubahan === 0 || perubahan < -50 || perubahan > 50) {
        return jsonResponse(
          400,
          { ok: false, status: "error", success: false, message: "Nilai pelarasan mestilah nombor bulat bukan sifar antara -50 hingga +50." },
          headers
        );
      }
      const result = await callStampGas("laras", { phone: normalizedPhone, perubahan, team, catatan });
      if (result.ok) {
        upsertWarmCustomer(result.data, normalizedPhone);
      }
      return jsonResponse(result.statusCode, { ...result.data, normalizedPhone }, headers);
    }

    return jsonResponse(
      404,
      { ok: false, success: false, code: "API_NOT_FOUND", error: "Endpoint setem tidak ditemui." },
      headers
    );
  } catch (err) {
    console.error("[Netlify Stamp] Unexpected handler error:", err?.message || err);
    return jsonResponse(
      500,
      {
        ok: false,
        success: false,
        code: "SERVER_ERROR",
        error: "Pelayan sedang mengalami gangguan sementara. Sila cuba sebentar lagi.",
      },
      headers
    );
  }
};
