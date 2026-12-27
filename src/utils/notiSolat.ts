import { GOOGLE_APPS_SCRIPT_WEB_APP_URL } from "../config/googleSheets";
import { getLocalTodayIso } from "./scheduleDateHelper";

export type PrayerTimeKey = "subuh" | "zohor" | "asar" | "maghrib" | "isyak";

export const PRAYER_ORDER: PrayerTimeKey[] = [
  "subuh",
  "zohor",
  "asar",
  "maghrib",
  "isyak",
];

export const PRAYER_LABELS: Record<PrayerTimeKey, string> = {
  subuh: "Subuh",
  zohor: "Zohor",
  asar: "Asar",
  maghrib: "Maghrib",
  isyak: "Isyak",
};

export interface NotiSolatSheetRow {
  waktu_solat: string;
  variasi_1?: string;
  variasi_2?: string;
  variasi_3?: string;
  variasi_4?: string;
  variasi_5?: string;
  aktif: boolean | string;
}

export type PrayerVariationsMap = Record<PrayerTimeKey, string[]>;

export interface DailyPrayerTimes {
  dateIso: string;
  zone: string;
  source: "jakim_esolat" | "aladhan_api" | "offline_astronomy";
  times: Record<PrayerTimeKey, string>; // "HH:MM"
  updatedAt: string;
}

export interface NotiSolatStatusSummary {
  enabled: boolean;
  permission: NotificationPermission | "unsupported";
  variationsSource: "google_sheets" | "local_cache" | "default_fallback";
  activeRowCount: number;
  prayerTimesDate: string;
  prayerTimesSource: string;
  zone: string;
  nextPrayer: {
    key: PrayerTimeKey;
    label: string;
    time: string;
    isTomorrow: boolean;
  } | null;
  todayTimes: Record<PrayerTimeKey, string>;
}

const STORAGE_TEMPLATES_KEY = "fb_noti_solat_templates_v1";
const STORAGE_TIMES_KEY = "fb_noti_solat_times_v1";
const STORAGE_ROTATION_KEY = "fb_noti_solat_rotation_v1";
const STORAGE_SENT_KEY = "fb_noti_solat_sent_v1";
const STORAGE_ENABLED_KEY = "fb_noti_solat_enabled_v1";
const CACHE_NAME = "frozenbergerak-notisolat-v1";
const CACHE_TEMPLATES_URL = "/__offline-cache/noti-solat-templates.json";
const CACHE_TIMES_URL = "/__offline-cache/noti-solat-times.json";

/**
 * 25 variasi lalai (5 waktu solat × 5 variasi) apabila data Google Sheets belum sempat disegerakkan / offline.
 */
export const DEFAULT_NOTI_SOLAT_VARIATIONS: PrayerVariationsMap = {
  subuh: [
    "Subuh dah masuk. Jom solat dulu sebelum mulakan pagi anda — moga rezeki hari ini dipermudahkan.",
    "Salam Subuh! Mulakan hari dengan dua rakaat penuh keberkatan sebelum menguruskan aktiviti harian.",
    "Waktu Subuh telah tiba. Semoga langkah anda sekeluarga hari ini sentiasa dilindungi dan dimurahkan rezeki.",
    "Sudah masuk waktu Subuh. Luangkan seketika bersujud sebelum hari bermula dengan urusan dunia.",
    "Selamat menunaikan solat Subuh! Moga pagi yang tenang membawa kelapangan hati dan rezeki yang berkat.",
  ],
  zohor: [
    "Zohor dah masuk. Jom berehat sekejap daripada kerja dan tunaikan kewajipan dengan tenang.",
    "Salam Zohor! Rehatkan minda seketika, tunaikan solat dan kumpul semula tenaga untuk petang nanti.",
    "Waktu Zohor telah tiba. Jangan tangguh solat di tengah kesibukan — insya-Allah urusan selepas ini lebih lancar.",
    "Dah masuk waktu Zohor. Kalau sibuk di dapur atau bekerja, ambil ruang 10 minit untuk solat dahulu ya.",
    "Selamat menunaikan solat Zohor! Moga setiap penat lelah hari ini diganti dengan keberkatan.",
  ],
  asar: [
    "Asar dah masuk. Jom solat dahulu sebelum petang beransur senja dan aktiviti keluarga bermula.",
    "Salam Asar! Segarkan diri seketika dan tunaikan solat Asar sebelum waktu beransur petang.",
    "Waktu Asar telah tiba. Luangkan masa menghadap Ilahi sebelum menyambung persediaan minum petang.",
    "Sudah masuk waktu Asar. Moga segala urusan petang ini berjalan mudah dan penuh ketenangan.",
    "Selamat menunaikan solat Asar! Jangan lupa berehat seketika dan syukuri nikmat hari ini.",
  ],
  maghrib: [
    "Maghrib dah masuk. Hentikan urusan seketika, jom solat Maghrib bersama keluarga tercinta.",
    "Salam Maghrib! Waktu yang singkat ini elok kita utamakan dahulu sebelum makan malam atau berehat.",
    "Waktu Maghrib telah tiba. Tutup tirai siang dengan solat dan doa memohon kesejahteraan seisi rumah.",
    "Dah masuk waktu Maghrib. Jom tunaikan solat dahulu, insya-Allah malam anda lebih tenang dan tenteram.",
    "Selamat menunaikan solat Maghrib! Moga malam yang menjelang membawa rahmat buat anda sekeluarga.",
  ],
  isyak: [
    "Isyak dah masuk. Jom solat Isyak dengan tenang sebelum berehat dan tidur malam ini.",
    "Salam Isyak! Sempurnakan ibadah fardu terakhir hari ini agar tidur malam lebih lena dan diberkati.",
    "Waktu Isyak telah tiba. Tunaikan solat dahulu sebelum melabuhkan tirai hari dengan rehat yang cukup.",
    "Sudah masuk waktu Isyak. Moga segala amalan hari ini diterima dan hari esok lebih baik lagi.",
    "Selamat menunaikan solat Isyak! Rehatlah dengan tenang selepas menunaikan tanggungjawab kepada-Nya.",
  ],
};

function normalizePrayerKey(raw?: string): PrayerTimeKey | null {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("subuh") || s.includes("fajr")) return "subuh";
  if (s.includes("zohor") || s.includes("zuhur") || s.includes("dhuhr")) return "zohor";
  if (s.includes("asar") || s.includes("asr")) return "asar";
  if (s.includes("maghrib")) return "maghrib";
  if (s.includes("isyak") || s.includes("isha")) return "isyak";
  return null;
}

function isRowActive(aktif: unknown): boolean {
  if (typeof aktif === "boolean") return aktif;
  const s = String(aktif ?? "").trim().toLowerCase();
  if (!s) return true;
  if (s === "false" || s === "0" || s === "tidak" || s === "no" || s === "inactive" || s === "off") {
    return false;
  }
  return s === "true" || s === "1" || s === "ya" || s === "yes" || s === "aktif" || s === "active" || s === "on";
}

export function parseNotiSolatRows(rows: NotiSolatSheetRow[]): {
  map: PrayerVariationsMap;
  activeRowCount: number;
} {
  const collected: Record<PrayerTimeKey, string[]> = {
    subuh: [],
    zohor: [],
    asar: [],
    maghrib: [],
    isyak: [],
  };
  let activeRowCount = 0;

  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (!row || !isRowActive(row.aktif)) continue;
      const key = normalizePrayerKey(row.waktu_solat);
      if (!key) continue;

      const rawVars = [
        row.variasi_1,
        row.variasi_2,
        row.variasi_3,
        row.variasi_4,
        row.variasi_5,
      ]
        .map((v) => String(v || "").trim())
        .filter((v) => v.length > 0 && v !== "-");

      if (rawVars.length > 0) {
        activeRowCount++;
        for (const text of rawVars) {
          if (!collected[key].includes(text)) {
            collected[key].push(text);
          }
        }
      }
    }
  }

  const finalMap: PrayerVariationsMap = {
    subuh: collected.subuh.length > 0 ? collected.subuh : [...DEFAULT_NOTI_SOLAT_VARIATIONS.subuh],
    zohor: collected.zohor.length > 0 ? collected.zohor : [...DEFAULT_NOTI_SOLAT_VARIATIONS.zohor],
    asar: collected.asar.length > 0 ? collected.asar : [...DEFAULT_NOTI_SOLAT_VARIATIONS.asar],
    maghrib: collected.maghrib.length > 0 ? collected.maghrib : [...DEFAULT_NOTI_SOLAT_VARIATIONS.maghrib],
    isyak: collected.isyak.length > 0 ? collected.isyak : [...DEFAULT_NOTI_SOLAT_VARIATIONS.isyak],
  };

  return { map: finalMap, activeRowCount };
}

interface StoredTemplatesPayload {
  map: PrayerVariationsMap;
  source: "google_sheets" | "local_cache" | "default_fallback";
  activeRowCount: number;
  updatedAt: string;
}

function readStoredTemplates(): StoredTemplatesPayload {
  try {
    const raw = localStorage.getItem(STORAGE_TEMPLATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.map) {
        return {
          map: {
            subuh: parsed.map.subuh?.length ? parsed.map.subuh : [...DEFAULT_NOTI_SOLAT_VARIATIONS.subuh],
            zohor: parsed.map.zohor?.length ? parsed.map.zohor : [...DEFAULT_NOTI_SOLAT_VARIATIONS.zohor],
            asar: parsed.map.asar?.length ? parsed.map.asar : [...DEFAULT_NOTI_SOLAT_VARIATIONS.asar],
            maghrib: parsed.map.maghrib?.length ? parsed.map.maghrib : [...DEFAULT_NOTI_SOLAT_VARIATIONS.maghrib],
            isyak: parsed.map.isyak?.length ? parsed.map.isyak : [...DEFAULT_NOTI_SOLAT_VARIATIONS.isyak],
          },
          source: parsed.source === "google_sheets" ? "google_sheets" : "local_cache",
          activeRowCount: Number(parsed.activeRowCount) || 0,
          updatedAt: parsed.updatedAt || "",
        };
      }
    }
  } catch {}
  return {
    map: DEFAULT_NOTI_SOLAT_VARIATIONS,
    source: "default_fallback",
    activeRowCount: 0,
    updatedAt: "",
  };
}

async function writeToCacheStorage(url: string, data: unknown): Promise<void> {
  try {
    if (typeof window === "undefined" || !("caches" in window)) return;
    const cache = await caches.open(CACHE_NAME);
    const response = new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json" },
    });
    await cache.put(url, response);
  } catch {}
}

async function readFromCacheStorage<T>(url: string): Promise<T | null> {
  try {
    if (typeof window === "undefined" || !("caches" in window)) return null;
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(url);
    if (!match) return null;
    return (await match.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Kiraan astronomi waktu solat Malaysia (Zon SGR01/WLY01: Selangor, Kuala Lumpur & Putrajaya)
 * Sudut Subuh 20°, Isyak 18°, Asar Mazhab Syafi'i (shadow factor = 1), +2 minit ihtiyat.
 * Berfungsi 100% secara offline tanpa sambungan internet.
 */
export function calculateOfflineMalaysiaPrayerTimes(date: Date = new Date()): DailyPrayerTimes {
  const lat = 3.139;
  const lng = 101.6869;
  const tz = 8; // Asia/Kuala_Lumpur (UTC+8)

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();

  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;

  const d = jd - 2451545.0;
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;

  const g = (357.529 + 0.98560028 * d) % 360;
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = (q + 1.915 * Math.sin(g * rad) + 0.02 * Math.sin(2 * g * rad)) % 360;
  const e = 23.439 - 0.00000036 * d;

  const RA = Math.atan2(Math.cos(e * rad) * Math.sin(L * rad), Math.cos(L * rad)) * deg / 15;
  const decl = Math.asin(Math.sin(e * rad) * Math.sin(L * rad)) * deg;
  const eqt = q / 15 - (((RA % 24) + 24) % 24);
  const eqtFixed = eqt > 12 ? eqt - 24 : eqt < -12 ? eqt + 24 : eqt;

  const noon = 12 + tz - lng / 15 - eqtFixed;

  const sunAngleTime = (angleDeg: number, isMorning: boolean) => {
    const cosH =
      (-Math.sin(angleDeg * rad) - Math.sin(lat * rad) * Math.sin(decl * rad)) /
      (Math.cos(lat * rad) * Math.cos(decl * rad));
    const clamped = Math.max(-1, Math.min(1, cosH));
    const H = Math.acos(clamped) * deg / 15;
    return isMorning ? noon - H : noon + H;
  };

  const asarTime = () => {
    const angle = Math.atan(1 / (1 + Math.tan(Math.abs(lat - decl) * rad))) * deg;
    const cosH =
      (Math.sin(angle * rad) - Math.sin(lat * rad) * Math.sin(decl * rad)) /
      (Math.cos(lat * rad) * Math.cos(decl * rad));
    const clamped = Math.max(-1, Math.min(1, cosH));
    return noon + (Math.acos(clamped) * deg) / 15;
  };

  const formatHours = (hoursDecimal: number, addMinutes = 2) => {
    const totalMins = Math.round(hoursDecimal * 60 + addMinutes);
    const wrapped = ((totalMins % 1440) + 1440) % 1440;
    const hh = Math.floor(wrapped / 60);
    const mm = wrapped % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  };

  const dateIso = getLocalTodayIso(date);

  return {
    dateIso,
    zone: "Selangor / KL / Putrajaya (SGR01)",
    source: "offline_astronomy",
    times: {
      subuh: formatHours(sunAngleTime(20, true), 2),
      zohor: formatHours(noon, 2),
      asar: formatHours(asarTime(), 2),
      maghrib: formatHours(sunAngleTime(0.833, false), 2),
      isyak: formatHours(sunAngleTime(18, false), 2),
    },
    updatedAt: new Date().toISOString(),
  };
}

function normalizeTimeString(raw?: string): string | null {
  const m = String(raw || "").trim().match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh > 23 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function getCachedPrayerTimes(date: Date = new Date()): DailyPrayerTimes {
  const todayIso = getLocalTodayIso(date);
  try {
    const raw = localStorage.getItem(STORAGE_TIMES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyPrayerTimes;
      if (parsed && parsed.dateIso === todayIso && parsed.times?.subuh && parsed.times?.isyak) {
        return parsed;
      }
    }
  } catch {}
  return calculateOfflineMalaysiaPrayerTimes(date);
}

export function getNotiSolatEnabled(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_ENABLED_KEY);
    if (raw === null) return true; // Aktif secara lalai apabila kebenaran notifikasi diberi
    return raw === "true";
  } catch {
    return true;
  }
}

export function setNotiSolatEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_ENABLED_KEY, enabled ? "true" : "false");
  } catch {}
}

/**
 * Segerakkan mesej tab "NotiSolat" & waktu solat harian apabila online dan simpan ke localStorage + Cache Storage
 */
export async function syncNotiSolatData(force = false): Promise<{
  templates: StoredTemplatesPayload;
  times: DailyPrayerTimes;
}> {
  let storedTemplates = readStoredTemplates();
  let currentTimes = getCachedPrayerTimes();

  if (typeof navigator !== "undefined" && !navigator.onLine && !force) {
    // Jika offline, cuba pulihkan daripada Cache Storage sekiranya localStorage kosong
    if (storedTemplates.source === "default_fallback") {
      const cachedTpl = await readFromCacheStorage<StoredTemplatesPayload>(CACHE_TEMPLATES_URL);
      if (cachedTpl?.map) {
        storedTemplates = cachedTpl;
        try {
          localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(cachedTpl));
        } catch {}
      }
    }
    const cachedTimes = await readFromCacheStorage<DailyPrayerTimes>(CACHE_TIMES_URL);
    if (cachedTimes?.dateIso === getLocalTodayIso()) {
      currentTimes = cachedTimes;
      try {
        localStorage.setItem(STORAGE_TIMES_KEY, JSON.stringify(cachedTimes));
      } catch {}
    }
    return { templates: storedTemplates, times: currentTimes };
  }

  // 1. Fetch "NotiSolat" dari backend (/api/noti-solat) atau Apps Script langsung
  try {
    let sheetRows: NotiSolatSheetRow[] | null = null;

    const apiRes = await fetch(`/api/noti-solat?_t=${Date.now()}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    }).catch(() => null);

    if (apiRes && apiRes.ok) {
      const json = await apiRes.json().catch(() => null);
      if (json && Array.isArray(json.rows) && json.rows.length > 0) {
        sheetRows = json.rows;
      }
    }

    if ((!sheetRows || sheetRows.length === 0) && GOOGLE_APPS_SCRIPT_WEB_APP_URL) {
      const gasRes = await fetch(
        `${GOOGLE_APPS_SCRIPT_WEB_APP_URL}?action=getNotiSolat&_t=${Date.now()}`,
        { cache: "no-store", signal: AbortSignal.timeout(7000) }
      ).catch(() => null);
      if (gasRes && gasRes.ok) {
        const gasJson = await gasRes.json().catch(() => null);
        if (gasJson && Array.isArray(gasJson.notiSolat) && gasJson.notiSolat.length > 0) {
          sheetRows = gasJson.notiSolat;
        }
      }
    }

    if (sheetRows && sheetRows.length > 0) {
      const parsed = parseNotiSolatRows(sheetRows);
      if (parsed.activeRowCount > 0) {
        storedTemplates = {
          map: parsed.map,
          source: "google_sheets",
          activeRowCount: parsed.activeRowCount,
          updatedAt: new Date().toISOString(),
        };
        try {
          localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(storedTemplates));
        } catch {}
        await writeToCacheStorage(CACHE_TEMPLATES_URL, storedTemplates);
      }
    }
  } catch (err) {
    console.warn("[NotiSolat] Sheet sync fallback:", err);
  }

  // 2. Fetch waktu solat harian (Selangor / KL / Putrajaya) untuk simpanan offline
  try {
    const timesRes = await fetch(`/api/prayer-times?zone=SGR01&_t=${Date.now()}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    }).catch(() => null);

    if (timesRes && timesRes.ok) {
      const json = await timesRes.json().catch(() => null);
      if (json?.times) {
        const s = normalizeTimeString(json.times.subuh);
        const z = normalizeTimeString(json.times.zohor);
        const a = normalizeTimeString(json.times.asar);
        const m = normalizeTimeString(json.times.maghrib);
        const i = normalizeTimeString(json.times.isyak);
        if (s && z && a && m && i) {
          currentTimes = {
            dateIso: json.dateIso || getLocalTodayIso(),
            zone: json.zone || "Selangor / KL / Putrajaya (SGR01)",
            source: json.source || "jakim_esolat",
            times: { subuh: s, zohor: z, asar: a, maghrib: m, isyak: i },
            updatedAt: new Date().toISOString(),
          };
          try {
            localStorage.setItem(STORAGE_TIMES_KEY, JSON.stringify(currentTimes));
          } catch {}
          await writeToCacheStorage(CACHE_TIMES_URL, currentTimes);
        }
      }
    }
  } catch (err) {
    console.warn("[NotiSolat] Prayer time sync fallback:", err);
  }

  return { templates: storedTemplates, times: currentTimes };
}

/**
 * Pilih mesej mengikut giliran 5 variasi bagi waktu solat tertentu tanpa mengulang variasi sama berturut-turut.
 */
export function getNextRotatedSolatMessage(waktu: PrayerTimeKey): {
  title: string;
  body: string;
  variationIndex: number;
  totalVariations: number;
} {
  const stored = readStoredTemplates();
  const list =
    stored.map[waktu] && stored.map[waktu].length > 0
      ? stored.map[waktu]
      : DEFAULT_NOTI_SOLAT_VARIATIONS[waktu];

  let rotationState: Record<string, number> = {};
  try {
    const raw = localStorage.getItem(STORAGE_ROTATION_KEY);
    if (raw) rotationState = JSON.parse(raw) || {};
  } catch {}

  const currentIdx = Number.isInteger(rotationState[waktu]) ? rotationState[waktu] % list.length : 0;
  const nextIdx = (currentIdx + 1) % list.length;
  rotationState[waktu] = nextIdx;

  try {
    localStorage.setItem(STORAGE_ROTATION_KEY, JSON.stringify(rotationState));
  } catch {}

  const prayerName = PRAYER_LABELS[waktu];
  return {
    title: `🕌 Masuk Waktu ${prayerName} • FrozenBergerak`,
    body: list[currentIdx] || DEFAULT_NOTI_SOLAT_VARIATIONS[waktu][0],
    variationIndex: currentIdx + 1,
    totalVariations: list.length,
  };
}

function parseMinutesFromHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

async function showLocalPrayerNotification(
  title: string,
  body: string,
  tag: string
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  const notifOptions: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag,
    renotify: true,
    silent: false,
    vibrate: [200, 100, 200],
    data: { url: "/#section-jadual-pergerakan", type: "noti_solat" },
  } as NotificationOptions;

  try {
    if ("serviceWorker" in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration("/")) ||
        (await navigator.serviceWorker.getRegistration());
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, notifOptions);
        return true;
      }
    }
  } catch {}

  try {
    new Notification(title, {
      body,
      icon: "/icons/icon-192.png",
      tag,
      silent: false,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Semak waktu semasa (offline-capable) dan paparkan notifikasi jika masuk waktu solat
 * dalam tetingkap 0..20 minit selepas azan & belum dihantar hari ini.
 */
export async function checkAndTriggerDuePrayerNotification(
  now: Date = new Date()
): Promise<{ triggered: PrayerTimeKey | null; title?: string; body?: string }> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { triggered: null };
  }
  if (!getNotiSolatEnabled() || Notification.permission !== "granted") {
    return { triggered: null };
  }

  const todayIso = getLocalTodayIso(now);
  const daily = getCachedPrayerTimes(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let sentMap: Record<string, string> = {};
  try {
    const raw = localStorage.getItem(STORAGE_SENT_KEY);
    if (raw) sentMap = JSON.parse(raw) || {};
  } catch {}

  for (const key of PRAYER_ORDER) {
    const sentKey = `${todayIso}_${key}`;
    if (sentMap[sentKey]) continue;

    const prayerTimeStr = daily.times[key];
    if (!prayerTimeStr) continue;
    const prayerMinutes = parseMinutesFromHHMM(prayerTimeStr);
    const diff = nowMinutes - prayerMinutes;

    // Trigger dalam julat 0 hingga 20 minit selepas masuk waktu
    if (diff >= 0 && diff <= 20) {
      const msg = getNextRotatedSolatMessage(key);
      const shown = await showLocalPrayerNotification(
        msg.title,
        msg.body,
        `frozenbergerak-solat-${todayIso}-${key}`
      );
      if (shown) {
        // Simpan hanya rekod 7 hari terkini supaya localStorage sentiasa ringan
        const pruned: Record<string, string> = { [sentKey]: new Date().toISOString() };
        for (const [k, v] of Object.entries(sentMap)) {
          if (k.startsWith(todayIso)) pruned[k] = v;
        }
        try {
          localStorage.setItem(STORAGE_SENT_KEY, JSON.stringify(pruned));
        } catch {}

        window.dispatchEvent(
          new CustomEvent("frozen_live_notification", {
            detail: {
              title: msg.title,
              body: msg.body,
              url: "/#section-jadual-pergerakan",
              timestamp: Date.now(),
            },
          })
        );
        return { triggered: key, title: msg.title, body: msg.body };
      }
    }
  }

  return { triggered: null };
}

/**
 * Uji notifikasi solat secara manual (berfungsi walaupun telefon sedang offline).
 */
export async function triggerTestPrayerNotification(
  waktuOverride?: PrayerTimeKey
): Promise<{
  success: boolean;
  waktu: PrayerTimeKey;
  title?: string;
  body?: string;
  variationLabel?: string;
  message: string;
}> {
  const summary = getNotiSolatStatusSummary();
  const targetWaktu = waktuOverride || summary.nextPrayer?.key || "zohor";

  if (typeof window === "undefined" || !("Notification" in window)) {
    return {
      success: false,
      waktu: targetWaktu,
      message: "Pelayar ini tidak menyokong API Notifikasi.",
    };
  }

  let perm = Notification.permission;
  if (perm === "default") {
    perm = await Notification.requestPermission();
  }
  if (perm !== "granted") {
    return {
      success: false,
      waktu: targetWaktu,
      message:
        perm === "denied"
          ? "Kebenaran notifikasi disekat oleh pelayar/telefon. Sila benarkan notifikasi dalam tetapan pelayar terlebih dahulu."
          : "Kebenaran notifikasi diperlukan untuk menguji Notifikasi Solat.",
    };
  }

  const msg = getNextRotatedSolatMessage(targetWaktu);
  const shown = await showLocalPrayerNotification(
    msg.title,
    msg.body,
    `frozenbergerak-solat-test-${Date.now()}`
  );

  if (shown) {
    window.dispatchEvent(
      new CustomEvent("frozen_live_notification", {
        detail: {
          title: msg.title,
          body: msg.body,
          url: "/#section-jadual-pergerakan",
          timestamp: Date.now(),
        },
      })
    );
    return {
      success: true,
      waktu: targetWaktu,
      title: msg.title,
      body: msg.body,
      variationLabel: `Variasi ${msg.variationIndex}/${msg.totalVariations}`,
      message: `Notifikasi ujian promosi (Variasi ${msg.variationIndex}/${msg.totalVariations}) berjaya dipaparkan!`,
    };
  }

  return {
    success: false,
    waktu: targetWaktu,
    message: "Gagal memaparkan notifikasi tempatan pada peranti ini.",
  };
}

export function getNotiSolatStatusSummary(now: Date = new Date()): NotiSolatStatusSummary {
  const templates = readStoredTemplates();
  const daily = getCachedPrayerTimes(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let nextPrayer: NotiSolatStatusSummary["nextPrayer"] = null;
  for (const key of PRAYER_ORDER) {
    const t = daily.times[key];
    if (parseMinutesFromHHMM(t) >= nowMinutes) {
      nextPrayer = {
        key,
        label: PRAYER_LABELS[key],
        time: t,
        isTomorrow: false,
      };
      break;
    }
  }

  if (!nextPrayer) {
    nextPrayer = {
      key: "subuh",
      label: PRAYER_LABELS.subuh,
      time: daily.times.subuh,
      isTomorrow: true,
    };
  }

  const perm: NotificationPermission | "unsupported" =
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";

  return {
    enabled: getNotiSolatEnabled(),
    permission: perm,
    variationsSource: templates.source,
    activeRowCount: templates.activeRowCount,
    prayerTimesDate: daily.dateIso,
    prayerTimesSource: daily.source,
    zone: daily.zone,
    nextPrayer,
    todayTimes: daily.times,
  };
}
