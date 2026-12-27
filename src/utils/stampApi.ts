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

async function parseJsonSafe(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Respons pelayan tidak sah. Sila cuba sebentar lagi.");
  }
}

export async function semakStamp(rawPhone: string): Promise<StampCustomerRecord> {
  const normalizedPhone = normalizeMalaysianPhone(rawPhone);
  if (!isValidMalaysianPhone(normalizedPhone)) {
    throw new Error("Format nombor telefon tidak sah. Contoh: 60123456789.");
  }

  const res = await fetch(`/api/stamp/semak?phone=${encodeURIComponent(normalizedPhone)}`, {
    method: "GET",
    cache: "no-store",
  });

  const data = await parseJsonSafe(res);
  const statusStr = String(data?.status || "").toLowerCase();

  if (!res.ok || (statusStr === "error" && !data?.pelanggan)) {
    throw new Error(
      data?.message || data?.error || "Gagal menyemak rekod setem buat masa ini."
    );
  }

  return parseStampApiResponse(data, normalizedPhone);
}

export async function getStampPinStatus(): Promise<StampPinStatusResponse> {
  const res = await fetch("/api/stamp/pin-status", {
    method: "GET",
    cache: "no-store",
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(data?.error || "Gagal menyemak status keselamatan PIN.");
  }
  return {
    isPinConfigured: Boolean(data?.isPinConfigured),
    requiresFirstRunSetup: Boolean(data?.requiresFirstRunSetup),
  };
}

export async function setupStampPin(pin: string, team: StampTeamMember): Promise<StampPinAuthResponse> {
  const res = await fetch("/api/stamp/pin-setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin, team }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success || !data?.token) {
    throw new Error(data?.error || "Gagal menetapkan PIN keselamatan team.");
  }
  return data;
}

export async function verifyStampPinOnly(pin: string): Promise<{ success: boolean; pinToken: string }> {
  const res = await fetch("/api/stamp/verify-pin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success || !data?.pinToken) {
    throw new Error(data?.error || "PIN tidak tepat. Sila cuba lagi.");
  }
  return {
    success: true,
    pinToken: String(data.pinToken),
  };
}

export async function selectStampAccessRole(
  pinToken: string,
  team: StampAccessMember
): Promise<StampPinAuthResponse> {
  const res = await fetch("/api/stamp/verify-pin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pinToken, team }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success || !data?.token) {
    throw new Error(data?.error || "Gagal memilih akses panel.");
  }
  return data;
}

export async function verifyStampPin(pin: string, team: StampAccessMember): Promise<StampPinAuthResponse> {
  const res = await fetch("/api/stamp/verify-pin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin, team }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success || !data?.token) {
    const err: any = new Error(data?.error || "PIN Team tidak sah.");
    if (data?.requiresFirstRunSetup) {
      err.requiresFirstRunSetup = true;
    }
    throw err;
  }
  return data;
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
    throw new Error("Format nombor telefon tidak sah. Contoh: 60123456789.");
  }

  const res = await fetch("/api/stamp/tambah", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      ...payload,
      phone: normalizedPhone,
    }),
  });

  const data = await parseJsonSafe(res);
  const statusStr = String(data?.status || "").toLowerCase();

  if (!res.ok || statusStr === "error" || data?.success === false) {
    throw new Error(
      data?.message || data?.error || "Gagal menambah setem pelanggan."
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
    throw new Error("Format nombor telefon tidak sah.");
  }

  const res = await fetch("/api/stamp/tebus", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      ...payload,
      phone: normalizedPhone,
    }),
  });

  const data = await parseJsonSafe(res);
  const statusStr = String(data?.status || "").toLowerCase();

  if (!res.ok || statusStr === "error" || data?.success === false) {
    throw new Error(
      data?.message || data?.error || "Gagal menebus ganjaran setem."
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
    throw new Error("Format nombor telefon tidak sah.");
  }

  const res = await fetch("/api/stamp/laras", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      ...payload,
      phone: normalizedPhone,
    }),
  });

  const data = await parseJsonSafe(res);
  const statusStr = String(data?.status || "").toLowerCase();

  if (!res.ok || statusStr === "error" || data?.success === false) {
    throw new Error(
      data?.message || data?.error || "Gagal melakukan pelarasan manual setem."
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
  const res = await fetch("/api/stamp/ringkasan", {
    method: "GET",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${authToken}`,
    },
  });

  const data = await parseJsonSafe(res);
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || data?.message || "Gagal memuatkan ringkasan pelanggan.");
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
