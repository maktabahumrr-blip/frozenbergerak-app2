export const STAMP_TEAM_MEMBERS = ["Nazihah", "Ahda", "Husna", "Alia"] as const;
export type StampTeamMember = (typeof STAMP_TEAM_MEMBERS)[number];

export const STAMP_ACCESS_MEMBERS = [...STAMP_TEAM_MEMBERS, "Pengurusan"] as const;
export type StampAccessMember = (typeof STAMP_ACCESS_MEMBERS)[number];

export interface StampTransaction {
  id: string;
  tarikh: string;
  tindakan: string;
  perubahan: number;
  bakiSelepas?: number;
  team?: string;
  kawasan?: string;
  catatan?: string;
}

export interface StampCustomerRecord {
  found: boolean;
  phone: string;
  nama: string;
  kawasan: string;
  baki: number;
  sasaran: number;
  namaGanjaran: string;
  jumlahTebus: number;
  statusSistem: string;
  layakTebus: boolean;
  transaksi: StampTransaction[];
  message?: string;
}

export interface StampPinStatusResponse {
  isPinConfigured: boolean;
  requiresFirstRunSetup: boolean;
}

export interface StampPinAuthResponse {
  success: boolean;
  token: string;
  team: StampAccessMember;
  greeting: string;
  message?: string;
}

export interface StampMutationResult {
  success: boolean;
  message: string;
  customer?: StampCustomerRecord;
}

export interface StampCustomerSummaryItem {
  phone: string;
  nama: string;
  kawasan: string;
  baki: number;
  sasaran: number;
  jumlahTebus: number;
  updatedAt: string;
}

export interface StampSummaryResponse {
  success: boolean;
  totalCustomers: number;
  customers: StampCustomerSummaryItem[];
  gasListUnsupported?: boolean;
}

export function normalizeMalaysianPhone(rawInput: string): string {
  const digits = String(rawInput || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return `6${digits}`;
  }
  if (digits.startsWith("1")) {
    return `60${digits}`;
  }
  return digits;
}

export function isValidMalaysianPhone(normalizedPhone: string): boolean {
  return /^60\d{8,11}$/.test(normalizedPhone);
}

function toFiniteInt(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.trunc(val);
  if (typeof val === "string") {
    const cleaned = val.replace(/[^\d-]/g, "");
    const parsed = Number.parseInt(cleaned, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function normalizeTransactions(rawList: unknown): StampTransaction[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item === "object")
    .map((item: any, idx: number) => {
      const tindakan = String(
        item.tindakan ||
          item.action ||
          item.jenis ||
          item.type ||
          "Transaksi Setem"
      ).trim();

      const perubahanRaw =
        item.perubahan ??
        item.jumlah ??
        item.delta ??
        item.change ??
        item.nilai ??
        0;

      let perubahan = toFiniteInt(perubahanRaw, 0);
      if (
        perubahan > 0 &&
        (tindakan.toLowerCase().includes("tebus") ||
          tindakan.toLowerCase().includes("tolak"))
      ) {
        perubahan = -Math.abs(perubahan);
      }

      const bakiSelepasRaw =
        item.baki_selepas ?? item.bakiSelepas ?? item.baki ?? item.balance;

      return {
        id: String(item.id || item.id_transaksi || `trx-${idx}-${item.tarikh || Date.now()}`),
        tarikh: String(
          item.tarikh ||
            item.masa ||
            item.timestamp ||
            item.created_at ||
            item.date ||
            "-"
        ).trim(),
        tindakan,
        perubahan,
        bakiSelepas:
          bakiSelepasRaw !== undefined && bakiSelepasRaw !== null && bakiSelepasRaw !== ""
            ? toFiniteInt(bakiSelepasRaw, 0)
            : undefined,
        team: String(item.team || item.ahli_team || item.agent || "").trim() || undefined,
        kawasan: String(item.kawasan || item.route || item.area || "").trim() || undefined,
        catatan: String(item.catatan || item.notes || item.nota || "").trim() || undefined,
      };
    });
}

export function parseStampApiResponse(raw: any, requestedPhone: string): StampCustomerRecord {
  const statusStr = String(raw?.status || "").toLowerCase().trim();
  const tetapan = raw?.tetapan || raw?.settings || {};
  const sasaran = Math.max(
    1,
    toFiniteInt(
      tetapan?.sasaran_tebus ??
        tetapan?.sasaran ??
        raw?.sasaran_tebus ??
        raw?.sasaran ??
        raw?.target,
      10
    )
  );
  const namaGanjaran = String(
    tetapan?.nama_ganjaran || raw?.nama_ganjaran || raw?.ganjaran || "PERCUMA"
  ).trim();
  const statusSistem = String(
    tetapan?.status_sistem || raw?.status_sistem || "AKTIF"
  ).trim();

  const customerSource =
    raw?.pelanggan || raw?.customer || raw?.data || raw?.rekod || raw || {};

  const isNotFound =
    statusStr === "not_found" ||
    statusStr === "tiada" ||
    raw?.found === false;

  const nama = String(
    customerSource?.nama ||
      customerSource?.name ||
      customerSource?.nama_pelanggan ||
      ""
  ).trim();

  const phone =
    normalizeMalaysianPhone(
      String(
        customerSource?.phone ||
          customerSource?.telefon ||
          customerSource?.no_telefon ||
          raw?.normalizedPhone ||
          requestedPhone
      )
    ) || requestedPhone;

  const kawasan = String(
    customerSource?.kawasan ||
      customerSource?.route ||
      customerSource?.area ||
      ""
  ).trim();

  const baki = Math.max(
    0,
    toFiniteInt(
      customerSource?.baki_stamp ??
        customerSource?.baki ??
        customerSource?.stamp_semasa ??
        customerSource?.stamps ??
        customerSource?.currentStamps ??
        customerSource?.balance ??
        raw?.baki_stamp ??
        raw?.baki,
      0
    )
  );

  const jumlahTebus = Math.max(
    0,
    toFiniteInt(
      customerSource?.jumlah_tebus ??
        customerSource?.tebus_count ??
        customerSource?.total_tebus ??
        customerSource?.redemptions ??
        customerSource?.jumlahTebus ??
        raw?.jumlah_tebus,
      0
    )
  );

  const rawHistory =
    raw?.transaksi ??
    raw?.sejarah ??
    raw?.history ??
    raw?.transactions ??
    raw?.logs ??
    customerSource?.transaksi ??
    customerSource?.sejarah ??
    customerSource?.history;

  const transaksi = normalizeTransactions(rawHistory);
  const found = !isNotFound && (Boolean(nama) || statusStr === "ok" || statusStr === "success" || statusStr === "found" || raw?.found === true || baki > 0 || jumlahTebus > 0 || transaksi.length > 0);

  return {
    found,
    phone,
    nama: nama || "Pelanggan FrozenBergerak",
    kawasan,
    baki,
    sasaran,
    namaGanjaran,
    jumlahTebus,
    statusSistem,
    layakTebus: baki >= sasaran,
    transaksi,
    message: typeof raw?.message === "string" ? raw.message : undefined,
  };
}

const STAMP_API_BASE_URL = String(
  (import.meta as any).env?.VITE_API_BASE_URL || ""
)
  .trim()
  .replace(/\/+$/, "");

function resolveStampApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return STAMP_API_BASE_URL ? `${STAMP_API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export interface StampApiError extends Error {
  status?: number;
  code?: string;
  requiresPinReset?: boolean;
  requiresFirstRunSetup?: boolean;
  isConnectionError?: boolean;
}

function createStampApiError(
  message: string,
  options: {
    status?: number;
    code?: string;
    requiresPinReset?: boolean;
    requiresFirstRunSetup?: boolean;
    isConnectionError?: boolean;
  } = {}
): StampApiError {
  const err = new Error(message) as StampApiError;
  if (options.status !== undefined) err.status = options.status;
  if (options.code) err.code = options.code;
  if (options.requiresPinReset !== undefined) err.requiresPinReset = options.requiresPinReset;
  if (options.requiresFirstRunSetup !== undefined) {
    err.requiresFirstRunSetup = options.requiresFirstRunSetup;
  }
  if (options.isConnectionError !== undefined) err.isConnectionError = options.isConnectionError;
  return err;
}

function isDevEnvironment(): boolean {
  try {
    return Boolean((import.meta as any).env?.DEV);
  } catch {
    return false;
  }
}

function logStampApiIssue(
  context: string,
  details: {
    endpoint: string;
    status?: number;
    contentType?: string;
    reason: string;
    snippet?: string;
  }
): void {
  if (!isDevEnvironment()) return;
  console.warn(`[stampApi:${context}]`, {
    endpoint: details.endpoint,
    status: details.status,
    contentType: details.contentType,
    reason: details.reason,
    ...(details.snippet ? { snippet: details.snippet } : {}),
  });
}

function looksLikeHtml(text: string, contentType: string): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes("text/html") || ct.includes("application/xhtml")) return true;
  const trimmed = text.trimStart().toLowerCase();
  return (
    trimmed.startsWith("<!doctype") ||
    trimmed.startsWith("<html") ||
    trimmed.startsWith("<head") ||
    trimmed.startsWith("<body")
  );
}

function getFriendlyStatusMessage(status: number, context: string): string {
  if (status === 429) {
    return "Terlalu banyak percubaan. Sila tunggu sebentar sebelum mencuba semula.";
  }
  if (status === 404 || status === 405) {
    return context.includes("pin")
      ? "Perkhidmatan pengesahan Panel Team tidak ditemui pada pelayan ini. Sila cuba sebentar lagi."
      : "Perkhidmatan setem tidak ditemui pada pelayan ini. Sila cuba sebentar lagi.";
  }
  if (status >= 500) {
    return "Pelayan sedang mengalami gangguan sementara. Sila cuba sebentar lagi.";
  }
  return "Respons pelayan tidak sah. Sila cuba sebentar lagi.";
}

function isResponseSuccess(data: any): boolean {
  if (!data || typeof data !== "object") return false;
  if (data.success === true || data.ok === true || data.valid === true) return true;
  if (data.success === false || data.ok === false || data.valid === false) return false;
  const statusStr = String(data.status || "").toLowerCase().trim();
  if (statusStr === "ok" || statusStr === "success" || statusStr === "valid") return true;
  return false;
}

function extractApiErrorMessage(data: any): string {
  if (!data || typeof data !== "object") return "";
  const candidate = data.error || data.message;
  return typeof candidate === "string" ? candidate.trim() : "";
}

async function fetchStampJson(
  path: string,
  init: RequestInit,
  context: string
): Promise<{ res: Response; data: any }> {
  const endpoint = resolveStampApiUrl(path);
  let res: Response;

  try {
    res = await fetch(endpoint, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.headers || {}),
      },
    });
  } catch (networkErr: any) {
    const isAbort = networkErr?.name === "AbortError" || networkErr?.name === "TimeoutError";
    logStampApiIssue(context, {
      endpoint: path,
      reason: isAbort ? "timeout" : "network_error",
    });
    throw createStampApiError(
      isAbort
        ? "Sambungan ke pelayan mengambil masa terlalu lama. Sila cuba lagi."
        : "Gagal menghubungi pelayan. Sila semak sambungan internet anda dan cuba lagi.",
      { isConnectionError: true }
    );
  }

  const contentType = res.headers.get("content-type") || "";
  let rawText = "";
  try {
    rawText = await res.text();
  } catch {
    logStampApiIssue(context, {
      endpoint: path,
      status: res.status,
      contentType,
      reason: "body_read_error",
    });
    throw createStampApiError(getFriendlyStatusMessage(res.status, context), {
      status: res.status,
      isConnectionError: true,
    });
  }

  if (!rawText.trim()) {
    logStampApiIssue(context, {
      endpoint: path,
      status: res.status,
      contentType,
      reason: "empty_body",
    });
    throw createStampApiError(getFriendlyStatusMessage(res.status, context), {
      status: res.status,
      isConnectionError: res.status >= 500 || res.status === 404 || res.status === 405 || res.ok,
    });
  }

  if (looksLikeHtml(rawText, contentType)) {
    logStampApiIssue(context, {
      endpoint: path,
      status: res.status,
      contentType,
      reason: "html_response",
      snippet: rawText.slice(0, 120),
    });
    throw createStampApiError(
      res.status === 429
        ? getFriendlyStatusMessage(429, context)
        : context.includes("pin")
          ? "Perkhidmatan pengesahan Panel Team tidak dapat dicapai pada pelayan ini. Sila cuba sebentar lagi."
          : "Perkhidmatan setem tidak dapat dicapai pada pelayan ini. Sila cuba sebentar lagi.",
      {
        status: res.status,
        isConnectionError: true,
      }
    );
  }

  let data: any;
  try {
    data = JSON.parse(rawText);
  } catch {
    logStampApiIssue(context, {
      endpoint: path,
      status: res.status,
      contentType,
      reason: "invalid_json",
      snippet: rawText.slice(0, 120),
    });
    throw createStampApiError(getFriendlyStatusMessage(res.status, context), {
      status: res.status,
      isConnectionError: true,
    });
  }

  if (!res.ok) {
    const serverMsg = extractApiErrorMessage(data);
    logStampApiIssue(context, {
      endpoint: path,
      status: res.status,
      contentType,
      reason: "http_error",
    });
    if (res.status === 429) {
      throw createStampApiError(serverMsg || getFriendlyStatusMessage(429, context), {
        status: 429,
        code: typeof data?.code === "string" ? data.code : "RATE_LIMITED",
      });
    }
    if (res.status === 404 || res.status === 405 || res.status >= 500) {
      throw createStampApiError(serverMsg || getFriendlyStatusMessage(res.status, context), {
        status: res.status,
        code: typeof data?.code === "string" ? data.code : undefined,
        isConnectionError: true,
      });
    }
  }

  return { res, data };
}

export async function semakStamp(rawPhone: string): Promise<StampCustomerRecord> {
  const normalizedPhone = normalizeMalaysianPhone(rawPhone);
  if (!isValidMalaysianPhone(normalizedPhone)) {
    throw createStampApiError("Format nombor telefon tidak sah. Contoh: 60123456789.");
  }

  const { res, data } = await fetchStampJson(
    `/api/stamp/semak?phone=${encodeURIComponent(normalizedPhone)}`,
    {
      method: "GET",
      cache: "no-store",
    },
    "semak"
  );

  const statusStr = String(data?.status || "").toLowerCase();

  if (!res.ok || (statusStr === "error" && !data?.pelanggan)) {
    throw createStampApiError(
      extractApiErrorMessage(data) || "Gagal menyemak rekod setem buat masa ini.",
      { status: res.status }
    );
  }

  return parseStampApiResponse(data, normalizedPhone);
}

export async function getStampPinStatus(): Promise<StampPinStatusResponse> {
  const { res, data } = await fetchStampJson(
    "/api/stamp/pin-status",
    {
      method: "GET",
      cache: "no-store",
    },
    "pin-status"
  );
  if (!res.ok) {
    throw createStampApiError(
      extractApiErrorMessage(data) || "Gagal menyemak status keselamatan PIN.",
      { status: res.status }
    );
  }
  return {
    isPinConfigured: Boolean(data?.isPinConfigured),
    requiresFirstRunSetup: Boolean(data?.requiresFirstRunSetup),
  };
}

export async function setupStampPin(pin: string, team: StampTeamMember): Promise<StampPinAuthResponse> {
  const { res, data } = await fetchStampJson(
    "/api/stamp/pin-setup",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin, team }),
    },
    "pin-setup"
  );
  const authToken = String(data?.token || data?.accessToken || "").trim();
  if (!res.ok || !isResponseSuccess(data) || !authToken) {
    throw createStampApiError(
      extractApiErrorMessage(data) || "Gagal menetapkan PIN keselamatan team.",
      { status: res.status }
    );
  }
  return {
    ...data,
    success: true,
    token: authToken,
    team: data?.team || team,
  };
}

export async function verifyStampPinOnly(pin: string): Promise<{ success: boolean; pinToken: string }> {
  const { res, data } = await fetchStampJson(
    "/api/stamp/verify-pin",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
      cache: "no-store",
    },
    "verify-pin"
  );
  const pinToken = String(data?.pinToken || data?.token || "").trim();
  if (!res.ok || !isResponseSuccess(data) || !pinToken) {
    const serverMsg = extractApiErrorMessage(data);
    if (res.ok && isResponseSuccess(data) && !pinToken) {
      logStampApiIssue("verify-pin", {
        endpoint: "/api/stamp/verify-pin",
        status: res.status,
        reason: "missing_pin_token",
      });
      throw createStampApiError("Respons pelayan tidak sah. Sila cuba sebentar lagi.", {
        status: res.status,
        isConnectionError: true,
      });
    }
    throw createStampApiError(
      serverMsg || (res.status === 401 || res.status === 403 ? "PIN tidak tepat. Sila cuba lagi." : "Pengesahan PIN gagal. Sila cuba sebentar lagi."),
      {
        status: res.status,
        code: typeof data?.code === "string" ? data.code : undefined,
        requiresPinReset: res.status === 401 || res.status === 403,
      }
    );
  }
  return {
    success: true,
    pinToken,
  };
}

export async function selectStampAccessRole(
  pinToken: string,
  team: StampAccessMember
): Promise<StampPinAuthResponse> {
  const { res, data } = await fetchStampJson(
    "/api/stamp/verify-pin",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pinToken, team }),
      cache: "no-store",
    },
    "verify-pin-role"
  );
  const authToken = String(data?.token || data?.accessToken || "").trim();
  if (!res.ok || !isResponseSuccess(data) || !authToken) {
    const serverMsg = extractApiErrorMessage(data);
    if (res.ok && isResponseSuccess(data) && !authToken) {
      logStampApiIssue("verify-pin-role", {
        endpoint: "/api/stamp/verify-pin",
        status: res.status,
        reason: "missing_session_token",
      });
      throw createStampApiError("Respons pelayan tidak sah. Sila cuba sebentar lagi.", {
        status: res.status,
        isConnectionError: true,
      });
    }
    throw createStampApiError(serverMsg || "Gagal memilih akses panel.", {
      status: res.status,
      code: typeof data?.code === "string" ? data.code : undefined,
      requiresPinReset: res.status === 401 || res.status === 403 || data?.code === "STAMP_SESSION_INVALID",
    });
  }
  return {
    ...data,
    success: true,
    token: authToken,
    team: data?.team || team,
  };
}

export async function verifyStampPin(pin: string, team: StampAccessMember): Promise<StampPinAuthResponse> {
  const { res, data } = await fetchStampJson(
    "/api/stamp/verify-pin",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin, team }),
      cache: "no-store",
    },
    "verify-pin"
  );
  const authToken = String(data?.token || data?.accessToken || "").trim();
  if (!res.ok || !isResponseSuccess(data) || !authToken) {
    throw createStampApiError(
      extractApiErrorMessage(data) ||
        (res.status === 401 || res.status === 403 ? "PIN Team tidak sah." : "Pengesahan PIN gagal. Sila cuba sebentar lagi."),
      {
        status: res.status,
        code: typeof data?.code === "string" ? data.code : undefined,
        requiresFirstRunSetup: Boolean(data?.requiresFirstRunSetup),
        requiresPinReset: res.status === 401 || res.status === 403,
      }
    );
  }
  return {
    ...data,
    success: true,
    token: authToken,
    team: data?.team || team,
  };
}

export async function tambahStamp(
  payload: {
    phone: string;
    nama: string;
    kawasan: string;
    jumlah: number;
    team: StampTeamMember;
    catatan?: string;
  },
  authToken: string
): Promise<StampMutationResult> {
  const normalizedPhone = normalizeMalaysianPhone(payload.phone);
  if (!isValidMalaysianPhone(normalizedPhone)) {
    throw createStampApiError("Format nombor telefon tidak sah. Contoh: 60123456789.");
  }

  const { res, data } = await fetchStampJson(
    "/api/stamp/tambah",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        ...payload,
        phone: normalizedPhone,
      }),
    },
    "tambah"
  );

  const statusStr = String(data?.status || "").toLowerCase();

  if (!res.ok || statusStr === "error" || data?.success === false || data?.ok === false) {
    throw createStampApiError(
      extractApiErrorMessage(data) || "Gagal menambah setem pelanggan.",
      { status: res.status, code: typeof data?.code === "string" ? data.code : undefined }
    );
  }

  return {
    success: true,
    message:
      data?.message ||
      `Berjaya menambah ${payload.jumlah} setem untuk ${payload.nama || normalizedPhone}.`,
    customer:
      data?.pelanggan || data?.customer || data?.baki !== undefined || data?.baki_stamp !== undefined
        ? parseStampApiResponse(data, normalizedPhone)
        : undefined,
  };
}

export async function tebusStamp(
  payload: {
    phone: string;
    team: StampTeamMember;
    catatan?: string;
  },
  authToken: string
): Promise<StampMutationResult> {
  const normalizedPhone = normalizeMalaysianPhone(payload.phone);
  if (!isValidMalaysianPhone(normalizedPhone)) {
    throw createStampApiError("Format nombor telefon tidak sah.");
  }

  const { res, data } = await fetchStampJson(
    "/api/stamp/tebus",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        ...payload,
        phone: normalizedPhone,
      }),
    },
    "tebus"
  );

  const statusStr = String(data?.status || "").toLowerCase();

  if (!res.ok || statusStr === "error" || data?.success === false || data?.ok === false) {
    throw createStampApiError(
      extractApiErrorMessage(data) || "Gagal menebus ganjaran setem.",
      { status: res.status, code: typeof data?.code === "string" ? data.code : undefined }
    );
  }

  return {
    success: true,
    message:
      data?.message || "Penebusan ganjaran setem berjaya direkodkan!",
    customer:
      data?.pelanggan || data?.customer || data?.baki !== undefined || data?.baki_stamp !== undefined
        ? parseStampApiResponse(data, normalizedPhone)
        : undefined,
  };
}

export async function larasStamp(
  payload: {
    phone: string;
    perubahan: number;
    team: StampTeamMember;
    catatan?: string;
  },
  authToken: string
): Promise<StampMutationResult> {
  const normalizedPhone = normalizeMalaysianPhone(payload.phone);
  if (!isValidMalaysianPhone(normalizedPhone)) {
    throw createStampApiError("Format nombor telefon tidak sah.");
  }

  const { res, data } = await fetchStampJson(
    "/api/stamp/laras",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        ...payload,
        phone: normalizedPhone,
      }),
    },
    "laras"
  );

  const statusStr = String(data?.status || "").toLowerCase();

  if (!res.ok || statusStr === "error" || data?.success === false || data?.ok === false) {
    throw createStampApiError(
      extractApiErrorMessage(data) || "Gagal melakukan pelarasan manual setem.",
      { status: res.status, code: typeof data?.code === "string" ? data.code : undefined }
    );
  }

  return {
    success: true,
    message:
      data?.message ||
      `Pelarasan manual (${payload.perubahan > 0 ? `+${payload.perubahan}` : payload.perubahan} setem) berjaya disimpan.`,
    customer:
      data?.pelanggan || data?.customer || data?.baki !== undefined || data?.baki_stamp !== undefined
        ? parseStampApiResponse(data, normalizedPhone)
        : undefined,
  };
}

export async function fetchStampSummary(authToken: string): Promise<StampSummaryResponse> {
  const { res, data } = await fetchStampJson(
    "/api/stamp/ringkasan",
    {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    },
    "ringkasan"
  );

  if (!res.ok || data?.success === false || data?.ok === false) {
    throw createStampApiError(
      extractApiErrorMessage(data) || "Gagal memuatkan ringkasan pelanggan.",
      { status: res.status, code: typeof data?.code === "string" ? data.code : undefined }
    );
  }

  return {
    success: true,
    totalCustomers: toFiniteInt(data?.totalCustomers, Array.isArray(data?.customers) ? data.customers.length : 0),
    gasListUnsupported: Boolean(data?.gasListUnsupported),
    customers: Array.isArray(data?.customers)
      ? data.customers.map((item: any) => ({
          phone: String(item?.phone || ""),
          nama: String(item?.nama || "Pelanggan FrozenBergerak"),
          kawasan: String(item?.kawasan || ""),
          baki: Math.max(0, toFiniteInt(item?.baki, 0)),
          sasaran: Math.max(1, toFiniteInt(item?.sasaran, 10)),
          jumlahTebus: Math.max(0, toFiniteInt(item?.jumlahTebus, 0)),
          updatedAt: String(item?.updatedAt || ""),
        }))
      : [],
  };
}
