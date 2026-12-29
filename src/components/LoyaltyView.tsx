import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  History,
  Link2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { StoreConfig } from "../types";
import { DigitalStampCard } from "./DigitalStampCard";
import { OceanSelectSheet } from "./OceanSelectSheet";
import { COVERAGE_AREA_FULL_NAMES, TEAM_WHATSAPP_CONTACTS } from "../data/deliveryAgents";
import {
  STAMP_TEAM_MEMBERS,
  StampCustomerRecord,
  StampCustomerSummaryItem,
  StampTeamMember,
  fetchStampSummary,
  isValidMalaysianPhone,
  larasStamp,
  normalizeMalaysianPhone,
  selectStampAccessRole,
  semakStamp,
  tambahStamp,
  tebusStamp,
  verifyStampPinOnly,
} from "../utils/stampApi";

interface LoyaltyViewProps {
  storeConfig: StoreConfig | null;
  stampCount?: number;
  loggedInMember?: { name: string; role: "admin" | "team" } | null;
  onNavigateToCatalog: () => void;
}

type LoyaltyMode = "customer" | "team";

const CUSTOM_AREA_VALUE = "__custom__";
const STAMP_SUMMARY_CACHE_KEY = "fb_stamp_customers_cache_v1";

function readCachedStampSummary(): StampCustomerSummaryItem[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    const raw = localStorage.getItem(STAMP_SUMMARY_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.phone === "string" && item.phone.trim());
  } catch {
    return [];
  }
}

function writeCachedStampSummary(items: StampCustomerSummaryItem[]): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    localStorage.setItem(STAMP_SUMMARY_CACHE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function mergeStampSummaryLists(
  primary: StampCustomerSummaryItem[],
  secondary: StampCustomerSummaryItem[]
): StampCustomerSummaryItem[] {
  const map = new Map<string, StampCustomerSummaryItem>();
  for (const item of [...secondary, ...primary]) {
    const phone = normalizeMalaysianPhone(item.phone);
    if (!phone) continue;
    const prev = map.get(phone);
    map.set(phone, {
      ...item,
      phone,
      nama: item.nama || prev?.nama || "Pelanggan FrozenBergerak",
      kawasan: item.kawasan || prev?.kawasan || "",
      updatedAt: item.updatedAt || prev?.updatedAt || "",
    });
  }
  return Array.from(map.values()).sort((a, b) => {
    const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
    const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
    if (tb !== ta) return tb - ta;
    return a.nama.localeCompare(b.nama, "ms");
  });
}

interface PostActionShareData {
  phone: string;
  nama: string;
  baki: number;
  sasaran: number;
  namaGanjaran: string;
  actionLabel: string;
  link: string;
  message: string;
}

function extractPhoneFromLoyaltyUrl(): string {
  if (typeof window === "undefined") return "";
  const hash = window.location.hash || "";
  let rawPhone = "";
  if (hash.includes("?")) {
    const queryPart = hash.slice(hash.indexOf("?") + 1);
    rawPhone = new URLSearchParams(queryPart).get("phone") || "";
  }
  if (!rawPhone && window.location.search) {
    rawPhone = new URLSearchParams(window.location.search).get("phone") || "";
  }
  const normalized = normalizeMalaysianPhone(rawPhone);
  return isValidMalaysianPhone(normalized) ? normalized : "";
}

function resolveStampTeamMember(rawName?: string | null, rawEmail?: string | null): StampTeamMember | null {
  const combined = `${String(rawName || "").toLowerCase()} ${String(rawEmail || "").toLowerCase()}`;
  if (combined.includes("nazihah") || combined.includes("izyan") || combined.includes("anaghurabak")) {
    return "Nazihah";
  }
  if (combined.includes("ahda")) return "Ahda";
  if (combined.includes("husna") || combined.includes("ummuanas")) return "Husna";
  if (combined.includes("alia")) return "Alia";
  return null;
}

function readUnifiedScheduleAuth(loggedInMember?: { name: string; role: "admin" | "team" } | null): {
  token: string;
  team: StampTeamMember | null;
  displayName: string;
  role: "admin" | "team";
} | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const rawToken = localStorage.getItem("fb_auth_token")?.trim() || "";
    if (!rawToken) return null;

    if (loggedInMember) {
      return {
        token: rawToken,
        team: resolveStampTeamMember(loggedInMember.name),
        displayName: loggedInMember.name,
        role: loggedInMember.role,
      };
    }

    const rawUser = localStorage.getItem("fb_auth_user");
    if (!rawUser) return null;
    const parsed = JSON.parse(rawUser);
    if (!parsed || !parsed.email) return null;
    const role: "admin" | "team" =
      parsed.role === "admin" || String(parsed.email).toLowerCase() === "maktabahumrr@gmail.com"
        ? "admin"
        : "team";
    if (parsed.role !== "team" && role !== "admin") return null;
    const team = resolveStampTeamMember(parsed.name, parsed.email);
    return {
      token: rawToken,
      team,
      displayName: team || String(parsed.name || parsed.email).trim(),
      role,
    };
  } catch {
    return null;
  }
}

export const LoyaltyView: React.FC<LoyaltyViewProps> = ({
  storeConfig: _storeConfig,
  loggedInMember = null,
  onNavigateToCatalog,
}) => {
  const [directLinkPhone, setDirectLinkPhone] = useState<string>(() =>
    extractPhoneFromLoyaltyUrl()
  );
  const [activeMode, setActiveMode] = useState<LoyaltyMode>("customer");
  const [isWaModalOpen, setIsWaModalOpen] = useState<boolean>(false);

  // =========================================================================
  // 1. PAPARAN SEMAKAN PELANGGAN (BOLEH DIAKSES TANPA INSTALL PWA)
  // =========================================================================
  const [customerPhoneInput, setCustomerPhoneInput] = useState<string>(() =>
    extractPhoneFromLoyaltyUrl()
  );
  const [customerLoading, setCustomerLoading] = useState<boolean>(false);
  const [customerError, setCustomerError] = useState<string>("");
  const [customerRecord, setCustomerRecord] = useState<StampCustomerRecord | null>(null);
  const [lastCheckedPhone, setLastCheckedPhone] = useState<string>("");

  const normalizedCustomerPreview = useMemo(
    () => normalizeMalaysianPhone(customerPhoneInput),
    [customerPhoneInput]
  );

  const handleCustomerLookup = async (e?: React.FormEvent, explicitPhone?: string) => {
    if (e) e.preventDefault();
    const targetRaw = explicitPhone !== undefined ? explicitPhone : customerPhoneInput;
    const normalized = normalizeMalaysianPhone(targetRaw);

    if (!isValidMalaysianPhone(normalized)) {
      setCustomerError(
        "Sila masukkan nombor telefon Malaysia yang sah (contoh: 60123456789)."
      );
      return;
    }

    setCustomerLoading(true);
    setCustomerError("");
    try {
      const result = await semakStamp(normalized);
      setCustomerRecord(result);
      setLastCheckedPhone(normalized);
    } catch (err: any) {
      setCustomerError(err?.message || "Gagal menyemak maklumat setem pelanggan.");
    } finally {
      setCustomerLoading(false);
    }
  };

  useEffect(() => {
    const syncDirectPhone = () => {
      setDirectLinkPhone(extractPhoneFromLoyaltyUrl());
    };
    window.addEventListener("hashchange", syncDirectPhone);
    window.addEventListener("popstate", syncDirectPhone);
    return () => {
      window.removeEventListener("hashchange", syncDirectPhone);
      window.removeEventListener("popstate", syncDirectPhone);
    };
  }, []);

  useEffect(() => {
    if (!directLinkPhone) return;
    setActiveMode("customer");
    setCustomerPhoneInput(directLinkPhone);
    void handleCustomerLookup(undefined, directLinkPhone);
  }, [directLinkPhone]);

  const handleClearCustomerSearch = () => {
    setCustomerPhoneInput("");
    setCustomerError("");
    setCustomerRecord(null);
    setLastCheckedPhone("");
  };

  const handleExitDirectLink = () => {
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "#loyalti");
    }
    setDirectLinkPhone("");
    handleClearCustomerSearch();
  };

  // =========================================================================
  // 2. PANEL TEAM (BERKONGSI SESI LOG MASUK JADUAL / FALLBACK PIN)
  // =========================================================================
  const [unifiedAuth, setUnifiedAuth] = useState(() => readUnifiedScheduleAuth(loggedInMember));
  const [unifiedSessionRejected, setUnifiedSessionRejected] = useState<boolean>(false);
  const [selectedTeam, setSelectedTeam] = useState<StampTeamMember>(
    () => readUnifiedScheduleAuth(loggedInMember)?.team || "Nazihah"
  );
  const [verifiedPinToken, setVerifiedPinToken] = useState<string>("");
  const [roleSelectLoading, setRoleSelectLoading] = useState<StampTeamMember | null>(null);
  const [teamAuthToken, setTeamAuthToken] = useState<string>("");

  const activeUnifiedToken = !unifiedSessionRejected ? unifiedAuth?.token || "" : "";
  const isUsingUnifiedSession = Boolean(activeUnifiedToken);
  const effectiveTeamToken = activeUnifiedToken || teamAuthToken;

  const [pinInput, setPinInput] = useState<string>("");
  const [showPin, setShowPin] = useState<boolean>(false);
  const [pinAuthLoading, setPinAuthLoading] = useState<boolean>(false);
  const [pinAuthError, setPinAuthError] = useState<string>("");

  useEffect(() => {
    const syncUnifiedSession = () => {
      const next = readUnifiedScheduleAuth(loggedInMember);
      setUnifiedAuth(next);
      if (next?.team) {
        setSelectedTeam(next.team);
      }
      if (!next) {
        setUnifiedSessionRejected(false);
      }
    };
    syncUnifiedSession();
    window.addEventListener("storage", syncUnifiedSession);
    window.addEventListener("focus", syncUnifiedSession);
    return () => {
      window.removeEventListener("storage", syncUnifiedSession);
      window.removeEventListener("focus", syncUnifiedSession);
    };
  }, [loggedInMember]);

  // Team workspace search & active customer
  const [teamSearchPhone, setTeamSearchPhone] = useState<string>("");
  const [teamSearchLoading, setTeamSearchLoading] = useState<boolean>(false);
  const [teamCustomer, setTeamCustomer] = useState<StampCustomerRecord | null>(null);

  // Add stamp / register customer form
  const [formPhone, setFormPhone] = useState<string>("");
  const [formNama, setFormNama] = useState<string>("");
  const [formAreaSelect, setFormAreaSelect] = useState<string>("");
  const [formCustomArea, setFormCustomArea] = useState<string>("");
  const [formJumlah, setFormJumlah] = useState<number>(1);
  const [formCatatan, setFormCatatan] = useState<string>("");

  // Redeem reward form
  const [tebusCatatan, setTebusCatatan] = useState<string>("");
  const [confirmingTebus, setConfirmingTebus] = useState<boolean>(false);

  // Manual adjustment form
  const [larasJenis, setLarasJenis] = useState<"tambah" | "tolak">("tambah");
  const [larasNilai, setLarasNilai] = useState<number>(1);
  const [larasCatatan, setLarasCatatan] = useState<string>("");

  // Team action tabs & feedback states
  const [teamActionTab, setTeamActionTab] = useState<"tambah" | "tebus" | "laras">("tambah");
  const [teamActionLoading, setTeamActionLoading] = useState<string | null>(null);
  const [teamNotice, setTeamNotice] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [postActionShare, setPostActionShare] = useState<PostActionShareData | null>(null);
  const [copiedShareField, setCopiedShareField] = useState<"text" | "link" | null>(null);

  // Customer summary visible to all team members inside unlocked Team Panel
  const [summaryCustomers, setSummaryCustomers] = useState<StampCustomerSummaryItem[]>(() =>
    readCachedStampSummary()
  );
  const [summaryTotalCount, setSummaryTotalCount] = useState<number>(
    () => readCachedStampSummary().length
  );
  const [summaryLoading, setSummaryLoading] = useState<boolean>(false);
  const [summaryError, setSummaryError] = useState<string>("");
  const [summaryGasUnsupported, setSummaryGasUnsupported] = useState<boolean>(false);
  const [summaryQuery, setSummaryQuery] = useState<string>("");
  const [isSummaryOpen, setIsSummaryOpen] = useState<boolean>(false);

  const upsertCustomerIntoSummary = (record: StampCustomerRecord) => {
    if (!record || !record.found || !record.phone) return;
    const entry: StampCustomerSummaryItem = {
      phone: normalizeMalaysianPhone(record.phone),
      nama: record.nama || "Pelanggan FrozenBergerak",
      kawasan: record.kawasan || "",
      baki: record.baki,
      sasaran: record.sasaran,
      jumlahTebus: record.jumlahTebus,
      updatedAt: new Date().toISOString(),
    };
    setSummaryCustomers((prev) => {
      const merged = mergeStampSummaryLists([entry], prev);
      writeCachedStampSummary(merged);
      setSummaryTotalCount((count) => Math.max(count, merged.length));
      return merged;
    });
  };

  const filteredSummaryCustomers = useMemo(() => {
    const raw = summaryQuery.trim().toLowerCase();
    if (!raw) return summaryCustomers;
    const digitsQuery = raw.replace(/\D/g, "");
    const normalizedQueryPhone = digitsQuery ? normalizeMalaysianPhone(digitsQuery) : "";

    return summaryCustomers.filter((item) => {
      const nameMatch = item.nama.toLowerCase().includes(raw);
      const areaMatch = item.kawasan.toLowerCase().includes(raw);
      const phoneMatch =
        item.phone.toLowerCase().includes(raw) ||
        (digitsQuery.length > 0 && item.phone.includes(digitsQuery)) ||
        (normalizedQueryPhone.length > 0 && item.phone.includes(normalizedQueryPhone));
      return nameMatch || areaMatch || phoneMatch;
    });
  }, [summaryCustomers, summaryQuery]);

  const refreshTeamSummary = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || effectiveTeamToken;
    if (!activeToken) return;
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const res = await fetchStampSummary(activeToken);
      const unsupported = Boolean(res.gasListUnsupported);
      setSummaryGasUnsupported(unsupported);
      if (res.customers.length > 0) {
        const merged = unsupported
          ? mergeStampSummaryLists(res.customers, readCachedStampSummary())
          : res.customers;
        setSummaryCustomers(merged);
        writeCachedStampSummary(merged);
        setSummaryTotalCount(Math.max(res.totalCustomers, merged.length));
      } else {
        const cached = readCachedStampSummary();
        setSummaryCustomers(cached);
        setSummaryTotalCount(Math.max(res.totalCustomers, cached.length));
      }
    } catch (err: any) {
      setSummaryError(err?.message || "Gagal memuatkan ringkasan pelanggan.");
    } finally {
      setSummaryLoading(false);
    }
  };

  useEffect(() => {
    if (!effectiveTeamToken) return;
    void refreshTeamSummary(effectiveTeamToken);
  }, [effectiveTeamToken]);

  const applyAreaToForm = (areaText: string) => {
    const trimmed = areaText.trim();
    if (!trimmed) {
      setFormAreaSelect("");
      setFormCustomArea("");
      return;
    }
    const exactMatch = COVERAGE_AREA_FULL_NAMES.find(
      (a) => a.toLowerCase() === trimmed.toLowerCase()
    );
    if (exactMatch) {
      setFormAreaSelect(exactMatch);
      setFormCustomArea("");
    } else {
      setFormAreaSelect(CUSTOM_AREA_VALUE);
      setFormCustomArea(trimmed);
    }
  };

  const resolveEffectiveArea = (): string => {
    if (formAreaSelect === CUSTOM_AREA_VALUE) {
      return formCustomArea.trim();
    }
    return formAreaSelect.trim();
  };

  const handleTeamPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinAuthError("");
    const cleanPin = pinInput.trim();

    if (!cleanPin) {
      setPinAuthError("Sila masukkan PIN keselamatan team.");
      return;
    }

    setPinAuthLoading(true);
    try {
      const res = await verifyStampPinOnly(cleanPin);
      setVerifiedPinToken(res.pinToken);
      setPinInput("");
      setPinAuthError("");
    } catch (err: any) {
      setPinAuthError(err?.message || "PIN tidak tepat. Sila cuba lagi.");
    } finally {
      setPinAuthLoading(false);
    }
  };

  const handleSelectAccessRole = async (member: StampTeamMember) => {
    if (!verifiedPinToken || roleSelectLoading) return;
    setPinAuthError("");
    setRoleSelectLoading(member);
    try {
      const res = await selectStampAccessRole(verifiedPinToken, member);
      setTeamAuthToken(res.token);
      setVerifiedPinToken("");
      const resolvedMember: StampTeamMember =
        res.team === "Pengurusan" ? member : res.team;
      setSelectedTeam(resolvedMember);
      setTeamNotice({
        type: "success",
        text: `Selamat bertugas, ${resolvedMember}. Semoga murah rezeki!`,
      });
    } catch (err: any) {
      const msg = err?.message || "Sesi pengesahan PIN tamat. Sila masukkan PIN semula.";
      const shouldResetPin =
        Boolean(err?.requiresPinReset) ||
        err?.status === 401 ||
        err?.status === 403 ||
        err?.code === "STAMP_SESSION_INVALID";
      if (shouldResetPin) {
        setVerifiedPinToken("");
      }
      setPinAuthError(msg);
    } finally {
      setRoleSelectLoading(null);
    }
  };

  const handleLockTeamPanel = () => {
    setTeamAuthToken("");
    setVerifiedPinToken("");
    setRoleSelectLoading(null);
    setTeamNotice(null);
    setPostActionShare(null);
    setCopiedShareField(null);
    setConfirmingTebus(false);
    setSummaryCustomers([]);
    setSummaryQuery("");
    setSummaryError("");
    setIsSummaryOpen(false);
  };

  const buildPostActionShare = (params: {
    phone: string;
    nama: string;
    baki: number;
    sasaran: number;
    namaGanjaran: string;
    actionType: "tambah" | "tebus" | "laras";
  }): PostActionShareData => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const link = `${origin}/#loyalti?phone=${encodeURIComponent(params.phone)}`;
    const displayName =
      params.nama && params.nama !== "Pelanggan FrozenBergerak"
        ? params.nama
        : "Pelanggan";
    const bakiClamped = Math.max(0, params.baki);
    const sasaranSafe = Math.max(1, params.sasaran || 10);
    const remaining = Math.max(0, sasaranSafe - bakiClamped);
    const rewardTitle = params.namaGanjaran || "PERCUMA";

    const filledVisual = Math.min(sasaranSafe, bakiClamped);
    const emptyVisual = Math.max(0, sasaranSafe - filledVisual);
    const stampVisual = `${"🚚".repeat(filledVisual)}${"⬜".repeat(emptyVisual)}`;

    const statusLine =
      bakiClamped >= sasaranSafe
        ? `Tahniah! Layak tebus ganjaran ${rewardTitle}!`
        : `Lagi ${remaining} setem untuk ganjaran ${rewardTitle}.`;

    const actionHeader =
      params.actionType === "tebus"
        ? `Hai ${displayName}! Ganjaran FrozenBergerak anda berjaya ditebus.`
        : params.actionType === "laras"
        ? `Hai ${displayName}! Baki setem FrozenBergerak anda dikemas kini.`
        : `Hai ${displayName}! Terima kasih sokong FrozenBergerak 💙`;

    const actionLabel =
      params.actionType === "tebus"
        ? "Penebusan Direkodkan"
        : params.actionType === "laras"
        ? "Pelarasan Disimpan"
        : "Setem Ditambah";

    const message = [
      actionHeader,
      "",
      `${stampVisual} (${bakiClamped}/${sasaranSafe})`,
      "",
      statusLine,
      "",
      "Kad setem:",
      link,
    ].join("\n");

    return {
      phone: params.phone,
      nama: displayName,
      baki: bakiClamped,
      sasaran: sasaranSafe,
      namaGanjaran: rewardTitle,
      actionLabel,
      link,
      message,
    };
  };

  const handleCopyShareField = async (field: "text" | "link", value: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = value;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopiedShareField(field);
      window.setTimeout(() => {
        setCopiedShareField((curr) => (curr === field ? null : curr));
      }, 2200);
    } catch {
      setTeamNotice({
        type: "error",
        text: "Tidak dapat menyalin secara automatik. Sila salin teks dari kotak di bawah.",
      });
    }
  };

  const loadCustomerForTeam = async (
    rawPhone: string,
    syncFormFields = true,
    preserveNotice = false
  ) => {
    const normalized = normalizeMalaysianPhone(rawPhone);
    if (!isValidMalaysianPhone(normalized)) {
      setTeamNotice({
        type: "error",
        text: "Nombor telefon tidak sah. Contoh: 60123456789.",
      });
      return null;
    }

    setTeamSearchLoading(true);
    if (!preserveNotice) {
      setTeamNotice(null);
    }
    setConfirmingTebus(false);
    try {
      const record = await semakStamp(normalized);
      setTeamCustomer(record);
      setTeamSearchPhone(normalized);

      if (syncFormFields) {
        setFormPhone(normalized);
        if (record.found) {
          setFormNama(record.nama === "Pelanggan FrozenBergerak" ? "" : record.nama);
          applyAreaToForm(record.kawasan);
        } else {
          setFormNama("");
          setFormAreaSelect("");
          setFormCustomArea("");
        }
      }

      if (lastCheckedPhone === normalized) {
        setCustomerRecord(record);
      }
      if (record.found) {
        upsertCustomerIntoSummary(record);
      }
      if (record.found && effectiveTeamToken) {
        void refreshTeamSummary(effectiveTeamToken);
      }
      return record;
    } catch (err: any) {
      if (!preserveNotice) {
        setTeamNotice({
          type: "error",
          text: err?.message || "Gagal mencari maklumat pelanggan.",
        });
      }
      return null;
    } finally {
      setTeamSearchLoading(false);
    }
  };

  const handleTeamSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostActionShare(null);
    setCopiedShareField(null);
    await loadCustomerForTeam(teamSearchPhone, true, false);
  };

  const handleTambahStamp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTeamToken) return;
    setTeamNotice(null);

    const targetPhone = normalizeMalaysianPhone(formPhone || teamSearchPhone);
    if (!isValidMalaysianPhone(targetPhone)) {
      setTeamNotice({
        type: "error",
        text: "Sila masukkan nombor telefon pelanggan yang sah (contoh: 60123456789).",
      });
      return;
    }

    const cleanNama = formNama.trim();
    if (!cleanNama) {
      setTeamNotice({
        type: "error",
        text: "Sila masukkan nama pelanggan sebelum menambah setem.",
      });
      return;
    }

    const previousCustomer = teamCustomer?.phone === targetPhone ? teamCustomer : null;
    const addedCount = formJumlah;
    const kawasan = resolveEffectiveArea();
    setTeamActionLoading("tambah");
    setPostActionShare(null);
    setCopiedShareField(null);
    try {
      const res = await tambahStamp(
        {
          phone: targetPhone,
          nama: cleanNama,
          kawasan,
          jumlah: addedCount,
          team: selectedTeam,
          catatan: formCatatan.trim(),
        },
        effectiveTeamToken
      );

      setTeamNotice({ type: "success", text: res.message });
      setFormCatatan("");
      setFormJumlah(1);
      setTeamSearchPhone(targetPhone);
      setFormPhone(targetPhone);

      const refreshed = await loadCustomerForTeam(targetPhone, false, true);
      if (!refreshed && res.customer) {
        setTeamCustomer(res.customer);
      }

      const latest = refreshed || res.customer;
      const latestBaki =
        latest?.baki ?? Math.max(0, (previousCustomer?.baki ?? 0) + addedCount);
      const latestSasaran = latest?.sasaran || previousCustomer?.sasaran || 10;
      const latestNama = latest?.nama || cleanNama || previousCustomer?.nama || "Pelanggan";
      const latestGanjaran =
        latest?.namaGanjaran || previousCustomer?.namaGanjaran || "PERCUMA";

      setPostActionShare(
        buildPostActionShare({
          phone: targetPhone,
          nama: latestNama,
          baki: latestBaki,
          sasaran: latestSasaran,
          namaGanjaran: latestGanjaran,
          actionType: "tambah",
        })
      );
    } catch (err: any) {
      const msg = err?.message || "Gagal menambah setem pelanggan.";
      if (err?.status === 401 || err?.status === 403 || err?.code === "STAMP_SESSION_INVALID") {
        if (isUsingUnifiedSession) {
          setUnifiedSessionRejected(true);
        } else {
          setTeamAuthToken("");
        }
        setPinAuthError(msg);
      }
      setTeamNotice({ type: "error", text: msg });
    } finally {
      setTeamActionLoading(null);
    }
  };

  const handleTebusGanjaran = async () => {
    if (!effectiveTeamToken) return;
    const targetPhone = normalizeMalaysianPhone(
      teamCustomer?.phone || formPhone || teamSearchPhone
    );
    if (!isValidMalaysianPhone(targetPhone)) {
      setTeamNotice({
        type: "error",
        text: "Sila cari dan pilih nombor telefon pelanggan terlebih dahulu.",
      });
      return;
    }

    const previousCustomer = teamCustomer?.phone === targetPhone ? teamCustomer : null;
    setTeamActionLoading("tebus");
    setTeamNotice(null);
    setPostActionShare(null);
    setCopiedShareField(null);
    try {
      const res = await tebusStamp(
        {
          phone: targetPhone,
          team: selectedTeam,
          catatan: tebusCatatan.trim() || `Penebusan ganjaran oleh ${selectedTeam}`,
        },
        effectiveTeamToken
      );

      setConfirmingTebus(false);
      setTebusCatatan("");
      setTeamNotice({ type: "success", text: res.message });

      const refreshed = await loadCustomerForTeam(targetPhone, false, true);
      if (!refreshed && res.customer) {
        setTeamCustomer(res.customer);
      }

      const latest = refreshed || res.customer;
      const latestSasaran = latest?.sasaran || previousCustomer?.sasaran || 10;
      const latestBaki =
        latest?.baki ?? Math.max(0, (previousCustomer?.baki ?? latestSasaran) - latestSasaran);
      const latestNama = latest?.nama || previousCustomer?.nama || formNama.trim() || "Pelanggan";
      const latestGanjaran =
        latest?.namaGanjaran || previousCustomer?.namaGanjaran || "PERCUMA";

      setPostActionShare(
        buildPostActionShare({
          phone: targetPhone,
          nama: latestNama,
          baki: latestBaki,
          sasaran: latestSasaran,
          namaGanjaran: latestGanjaran,
          actionType: "tebus",
        })
      );
    } catch (err: any) {
      const msg = err?.message || "Gagal memproses penebusan ganjaran.";
      if (err?.status === 401 || err?.status === 403 || err?.code === "STAMP_SESSION_INVALID") {
        if (isUsingUnifiedSession) {
          setUnifiedSessionRejected(true);
        } else {
          setTeamAuthToken("");
        }
        setPinAuthError(msg);
      }
      setTeamNotice({ type: "error", text: msg });
    } finally {
      setTeamActionLoading(null);
    }
  };

  const handleLarasStamp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTeamToken) return;

    const targetPhone = normalizeMalaysianPhone(
      teamCustomer?.phone || formPhone || teamSearchPhone
    );
    if (!isValidMalaysianPhone(targetPhone)) {
      setTeamNotice({
        type: "error",
        text: "Sila cari nombor telefon pelanggan terlebih dahulu sebelum membuat pelarasan.",
      });
      return;
    }

    const perubahan = larasJenis === "tolak" ? -Math.abs(larasNilai) : Math.abs(larasNilai);
    if (!perubahan) {
      setTeamNotice({
        type: "error",
        text: "Nilai pelarasan mestilah sekurang-kurangnya 1 setem.",
      });
      return;
    }

    const previousCustomer = teamCustomer?.phone === targetPhone ? teamCustomer : null;
    setTeamActionLoading("laras");
    setTeamNotice(null);
    setPostActionShare(null);
    setCopiedShareField(null);
    try {
      const res = await larasStamp(
        {
          phone: targetPhone,
          perubahan,
          team: selectedTeam,
          catatan: larasCatatan.trim() || "Pelarasan manual oleh team",
        },
        effectiveTeamToken
      );

      setLarasCatatan("");
      setLarasNilai(1);
      setTeamNotice({ type: "success", text: res.message });

      const refreshed = await loadCustomerForTeam(targetPhone, false, true);
      if (!refreshed && res.customer) {
        setTeamCustomer(res.customer);
      }

      const latest = refreshed || res.customer;
      const latestBaki =
        latest?.baki ?? Math.max(0, (previousCustomer?.baki ?? 0) + perubahan);
      const latestSasaran = latest?.sasaran || previousCustomer?.sasaran || 10;
      const latestNama = latest?.nama || previousCustomer?.nama || formNama.trim() || "Pelanggan";
      const latestGanjaran =
        latest?.namaGanjaran || previousCustomer?.namaGanjaran || "PERCUMA";

      setPostActionShare(
        buildPostActionShare({
          phone: targetPhone,
          nama: latestNama,
          baki: latestBaki,
          sasaran: latestSasaran,
          namaGanjaran: latestGanjaran,
          actionType: "laras",
        })
      );
    } catch (err: any) {
      const msg = err?.message || "Gagal menyimpan pelarasan manual.";
      if (err?.status === 401 || err?.status === 403 || err?.code === "STAMP_SESSION_INVALID") {
        if (isUsingUnifiedSession) {
          setUnifiedSessionRejected(true);
        } else {
          setTeamAuthToken("");
        }
        setPinAuthError(msg);
      }
      setTeamNotice({ type: "error", text: msg });
    } finally {
      setTeamActionLoading(null);
    }
  };

  const loyaltyWaMessage = encodeURIComponent(
    "Salam FrozenBergerak! Saya ingin menyemak status setem loyalti atau membuat pesanan baharu untuk kumpul setem."
  );

  const teamWaModal = isWaModalOpen ? (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loyalty-team-wa-title"
    >
      <div className="fixed inset-0" onClick={() => setIsWaModalOpen(false)} />
      <div className="relative z-10 w-full sm:max-w-sm my-4 max-h-[calc(100dvh-2rem)] bg-white rounded-2xl shadow-[0_16px_48px_rgba(11,61,145,0.18)] border border-[#3BA7F2]/25 overflow-hidden flex flex-col">
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-[#7FE7D6]/40 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5 text-[#7FE7D6]" />
            </div>
            <div className="min-w-0">
              <h3 id="loyalty-team-wa-title" className="text-sm sm:text-base font-extrabold leading-tight">
                Hubungi Team FrozenBergerak
              </h3>
              <p className="text-[11px] text-[#E8F6FF]/90 mt-0.5">
                Pilih team untuk bantuan setem.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsWaModalOpen(false)}
            aria-label="Tutup pilihan WhatsApp team"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-3.5 space-y-3 bg-[#E8F6FF]/45 overflow-y-auto overscroll-contain">
          {TEAM_WHATSAPP_CONTACTS.map((member) => (
            <a
              key={member.id}
              id={`loyalty-wa-team-${member.id}`}
              href={`https://wa.me/${member.phone}?text=${loyaltyWaMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsWaModalOpen(false)}
              className="w-full min-h-[56px] px-4 py-3.5 bg-white hover:bg-[#E8F6FF]/80 border border-slate-200 hover:border-[#3BA7F2] rounded-2xl flex items-center justify-between gap-3 shadow-2xs transition-all group active:scale-[0.98]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#E8F6FF] text-[#0B3D91] font-extrabold text-sm flex items-center justify-center shrink-0 group-hover:bg-[#0B3D91] group-hover:text-white transition-colors">
                  {member.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#0B3D91] transition-colors">
                    {member.name}
                  </div>
                  <div className="text-xs font-mono font-semibold text-slate-500 mt-0.5 tabular-nums">
                    +{member.phone}
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B3D91] bg-[#E8F6FF] border border-[#3BA7F2]/30 group-hover:bg-[#0B3D91] group-hover:text-white group-hover:border-[#0B3D91] px-3 py-2 rounded-xl transition-colors shrink-0">
                <span>WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  ) : null;

  // Helper to render the visual stamp progress card
  const renderStampCardVisual = (record: StampCustomerRecord) => {
    const remaining = Math.max(0, record.sasaran - record.baki);
    const progressPct = Math.min(100, Math.round((record.baki / record.sasaran) * 100));

    return (
      <div className="space-y-5">
        {/* Customer Summary Header */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-extrabold text-lg shrink-0 shadow-xs">
                {record.nama.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 space-y-1">
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                  {record.nama}
                </h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums">
                    <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    +{record.phone}
                  </span>
                  {record.kawasan && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="truncate">{record.kawasan}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Key Metrics Strip */}
            <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center shrink-0">
              <div className="px-4 py-2.5 rounded-2xl bg-blue-50 border border-blue-100 text-center">
                <div className="text-[11px] font-semibold text-blue-700">Baki Semasa</div>
                <div className="text-lg font-extrabold text-blue-900 tabular-nums">
                  {record.baki} / {record.sasaran}
                </div>
              </div>
              <div className="px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <div className="text-[11px] font-semibold text-slate-600">Jumlah Tebus</div>
                <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {record.jumlahTebus}x
                </div>
              </div>
            </div>
          </div>

          {/* Status Kemajuan Ganjaran */}
          <div
            className={`rounded-2xl p-4 border flex items-start sm:items-center justify-between gap-3 ${
              record.layakTebus
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-blue-50/70 border-blue-200 text-blue-950"
            }`}
          >
            <div className="flex items-start sm:items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  record.layakTebus
                    ? "bg-emerald-600 text-white"
                    : "bg-blue-600 text-white"
                }`}
              >
                {record.layakTebus ? (
                  <Gift className="w-5 h-5" />
                ) : (
                  <Award className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="text-sm font-extrabold">
                  {record.layakTebus
                    ? `Tahniah! Layak Tebus Ganjaran (${record.namaGanjaran})`
                    : `Lagi ${remaining} Setem untuk Ganjaran ${record.namaGanjaran}`}
                </div>
                <p className="text-xs opacity-85 mt-0.5">
                  {record.layakTebus
                    ? "Tunjukkan skrin ini kepada team untuk menebus."
                    : `Kumpul ${record.sasaran} setem untuk ganjaran percuma.`}
                </p>
              </div>
            </div>
            <span className="text-sm font-extrabold tabular-nums shrink-0">
              {progressPct}%
            </span>
          </div>
        </div>

        {/* Kad Stamp Loyalti 10 Bulatan Putus-putus + Lori & Kuih Frozen */}
        <DigitalStampCard
          filledCount={record.baki}
          totalSlots={record.sasaran}
          rewardLabel={record.namaGanjaran}
        />

        {/* Recent Transaction History */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-blue-600" />
              <span>Sejarah Transaksi Terkini</span>
            </h3>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {record.transaksi.length} rekod
            </span>
          </div>

          {record.transaksi.length === 0 ? (
            <div className="py-5 text-center text-xs sm:text-sm text-slate-500">
              Tiada transaksi terkini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {record.transaksi.map((trx) => {
                const isPositive = trx.perubahan > 0;
                const isNegative = trx.perubahan < 0;
                return (
                  <div
                    key={trx.id}
                    className="py-3 flex items-start justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="font-bold text-slate-900 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{trx.tindakan}</span>
                        {trx.team && (
                          <span className="text-[11px] font-semibold text-blue-700">
                            • Team {trx.team}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {trx.tarikh}
                        </span>
                        {trx.kawasan && <span>{trx.kawasan}</span>}
                      </div>
                      {trx.catatan && (
                        <p className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1 inline-block">
                          {trx.catatan}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0 space-y-0.5 tabular-nums">
                      <div
                        className={`text-sm font-extrabold ${
                          isPositive
                            ? "text-emerald-600"
                            : isNegative
                            ? "text-blue-700"
                            : "text-slate-700"
                        }`}
                      >
                        {isPositive ? `+${trx.perubahan}` : trx.perubahan} Setem
                      </div>
                      {trx.bakiSelepas !== undefined && (
                        <div className="text-[11px] text-slate-500">
                          Baki: {trx.bakiSelepas}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (directLinkPhone) {
    const directRemaining = customerRecord
      ? Math.max(0, customerRecord.sasaran - customerRecord.baki)
      : 0;

    return (
      <>
        <div id="loyalty-direct-card-view" className="max-w-3xl mx-auto space-y-5 pb-10">
          {customerLoading && !customerRecord && (
            <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-xs text-center space-y-3">
              <RefreshCw className="w-7 h-7 text-blue-600 animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                Memuatkan kad setem loyalti anda...
              </p>
            </div>
          )}

          {customerError && (
            <div className="bg-white rounded-3xl p-6 border border-red-200 shadow-xs space-y-4">
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-semibold"
              >
                {customerError}
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCustomerLookup(undefined, directLinkPhone)}
                  className="min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-xl flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Cuba Semula</span>
                </button>
                <button
                  type="button"
                  onClick={handleExitDirectLink}
                  className="min-h-[44px] px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
                >
                  Semak Nombor Lain
                </button>
              </div>
            </div>
          )}

          {!customerLoading && customerRecord && !customerRecord.found && (
            <div className="bg-white rounded-3xl p-6 border border-blue-200 shadow-xs space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Nombor Belum Berdaftar
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    {customerRecord.message ||
                      `Nombor +${customerRecord.phone} belum mempunyai rekod setem.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExitDirectLink}
                className="min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
              >
                Semak Nombor Lain
              </button>
            </div>
          )}

          {customerRecord && customerRecord.found && (
            <div className="space-y-4">
              {/* Ringkasan Pelanggan & Jumlah Stamp Terkumpul */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-blue-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-extrabold text-lg shrink-0 shadow-xs">
                      {customerRecord.nama.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                        {customerRecord.nama}
                      </h1>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          +{customerRecord.phone}
                        </span>
                        {customerRecord.kawasan && (
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="truncate">{customerRecord.kawasan}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-center shrink-0">
                    <div className="text-[11px] font-semibold text-blue-700">
                      Setem Terkumpul
                    </div>
                    <div className="text-xl font-extrabold text-blue-900 tabular-nums">
                      {customerRecord.baki} / {customerRecord.sasaran}
                    </div>
                  </div>
                </div>

                <div
                  className={`rounded-2xl px-4 py-3 border flex items-center justify-between gap-3 text-xs sm:text-sm font-bold ${
                    customerRecord.layakTebus
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-blue-50/70 border-blue-200 text-blue-950"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {customerRecord.layakTebus ? (
                      <Gift className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Award className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                    <span>
                      {customerRecord.layakTebus
                        ? `Tahniah! Layak Tebus Ganjaran (${customerRecord.namaGanjaran})`
                        : `Lagi ${directRemaining} setem untuk tebus ganjaran ${customerRecord.namaGanjaran}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCustomerLookup(undefined, directLinkPhone)}
                    disabled={customerLoading}
                    aria-label="Segar semula kad setem"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-blue-700 hover:border-blue-300 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${customerLoading ? "animate-spin" : ""}`} />
                    <span>Segar Semula</span>
                  </button>
                </div>
              </div>

              {/* Kad Stamp Loyalti Pelanggan */}
              <DigitalStampCard
                filledCount={customerRecord.baki}
                totalSlots={customerRecord.sasaran}
                rewardLabel={customerRecord.namaGanjaran}
              />

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={handleExitDirectLink}
                  className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-500 hover:text-blue-700 transition-colors cursor-pointer"
                >
                  Semak Nombor Telefon Lain
                </button>
              </div>
            </div>
          )}
        </div>
        {typeof document !== "undefined" && teamWaModal
          ? createPortal(teamWaModal, document.body)
          : null}
      </>
    );
  }

  const showTambahFloatingBar =
    activeMode === "team" &&
    Boolean(effectiveTeamToken) &&
    teamActionTab === "tambah";

  const isExistingFormCustomer = Boolean(
    teamCustomer?.found &&
      formPhone.trim() &&
      normalizeMalaysianPhone(formPhone) === teamCustomer.phone
  );

  return (
    <>
      <div
        id="loyalty-view-container"
        className={`max-w-5xl mx-auto space-y-5 ${showTambahFloatingBar ? "pb-40" : "pb-10"}`}
      >
        {/* Hero Banner (Tema Ocean Breeze FrozenBergerak) */}
        <div className="bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white rounded-3xl p-6 sm:p-8 shadow-[0_8px_24px_rgba(11,61,145,0.16)] border border-[#3BA7F2]/30 relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-56 h-56 bg-[#7FE7D6]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#E8F6FF] bg-white/15 border border-[#7FE7D6]/50 px-3 py-1 rounded-full">
                <Award className="w-4 h-4 text-[#7FE7D6]" />
                <span>Kad Setem Loyalti FrozenBergerak</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Setem Loyalti (Akan Datang)
              </h1>
              <p className="text-xs sm:text-sm text-[#E8F6FF]/95 leading-snug">
                Semak baki setem guna no. telefon &amp; tebus ganjaran percuma.
              </p>
            </div>

            {/* Segmented Mode Switcher */}
            <div
              className="grid grid-cols-2 bg-[#0B3D91]/45 border border-white/25 backdrop-blur-xs p-1.5 rounded-2xl gap-1.5 shrink-0"
              role="tablist"
              aria-label="Mod Paparan Setem Loyalti"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === "customer"}
                onClick={() => setActiveMode("customer")}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer active:scale-[0.98] ${
                  activeMode === "customer"
                    ? "bg-white text-[#0B3D91] shadow-sm ring-2 ring-[#7FE7D6]/70"
                    : "text-white/90 hover:bg-white/15"
                }`}
              >
                <Search className="w-4 h-4 shrink-0" />
                <span>Semak Setem</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeMode === "team"}
                onClick={() => setActiveMode("team")}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer active:scale-[0.98] ${
                  activeMode === "team"
                    ? "bg-white text-[#0B3D91] shadow-sm ring-2 ring-[#7FE7D6]/70"
                    : "text-white/90 hover:bg-white/15"
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Panel Team</span>
              </button>
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* MOD 1: PAPARAN SEMAKAN PELANGGAN                                 */}
        {/* ================================================================ */}
        {activeMode === "customer" && (
          <div className="space-y-5">
            {/* Search Card */}
            <div className="bg-white rounded-3xl p-5 sm:p-7 border border-[#3BA7F2]/25 shadow-[0_4px_16px_rgba(11,61,145,0.06)] space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#7FE7D6] ring-2 ring-[#3BA7F2]/30 shrink-0" aria-hidden="true" />
                    <h2 className="text-base sm:text-lg font-extrabold text-[#0B3D91]">
                      Semak Baki Setem Anda
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600">
                    Masukkan no. telefon (cth: <span className="font-mono font-bold text-[#0B3D91]">60123456789</span>).
                  </p>
                  <p className="text-xs font-semibold text-[#0B3D91] bg-[#E8F6FF]/85 border-l-4 border-[#7FE7D6] rounded-r-lg px-3 py-1.5">
                    Fungsi semakan no. telefon &amp; tebus ganjaran akan dibuka tidak lama lagi (Akan Datang).
                  </p>
                </div>
                {customerRecord && (
                  <button
                    type="button"
                    onClick={() => handleCustomerLookup(undefined, lastCheckedPhone)}
                    disabled={customerLoading}
                    aria-label="Segar semula baki setem"
                    className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#3BA7F2]/30 text-[#0B3D91] hover:bg-[#E8F6FF] flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 active:scale-[0.98]"
                  >
                    <RefreshCw className={`w-4 h-4 ${customerLoading ? "animate-spin" : ""}`} />
                    <span className="hidden sm:inline">Segar Semula</span>
                  </button>
                )}
              </div>

              <form onSubmit={(e) => handleCustomerLookup(e)} className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Phone className="w-4 h-4 text-[#3BA7F2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="customer-stamp-phone-input"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={customerPhoneInput}
                    onChange={(e) => {
                      setCustomerPhoneInput(e.target.value);
                      if (customerError) setCustomerError("");
                    }}
                    placeholder="Contoh: 60123456789"
                    className="w-full min-h-[48px] pl-10 pr-10 py-3 rounded-xl border border-[#3BA7F2]/30 bg-[#E8F6FF]/40 focus:bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-sm font-semibold text-[#0F2744] outline-none transition-all tabular-nums"
                  />
                  {customerPhoneInput && (
                    <button
                      type="button"
                      onClick={handleClearCustomerSearch}
                      aria-label="Padam nombor telefon"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-0.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0B3D91] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  id="customer-stamp-search-btn"
                  type="submit"
                  disabled={customerLoading}
                  className="min-h-[48px] px-6 py-3 bg-[#0B3D91] hover:bg-[#093278] active:scale-[0.98] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {customerLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-[#7FE7D6]" />
                      <span>Menyemak Setem...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4 text-[#7FE7D6]" />
                      <span>Semak Setem</span>
                    </>
                  )}
                </button>
              </form>

              {normalizedCustomerPreview && (
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 tabular-nums">
                  <span>Format diseragamkan:</span>
                  <span className="font-mono font-bold text-[#0B3D91] bg-[#E8F6FF] px-2 py-0.5 rounded-full border border-[#3BA7F2]/20">
                    {normalizedCustomerPreview}
                  </span>
                </div>
              )}

              {customerError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-semibold"
                >
                  {customerError}
                </div>
              )}
            </div>

            {/* Result States */}
            {customerLoading && !customerRecord && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center space-y-2">
                <RefreshCw className="w-6 h-6 text-blue-600 animate-spin mx-auto" />
                <p className="text-xs sm:text-sm font-bold text-slate-800">
                  Menyemak rekod setem anda...
                </p>
              </div>
            )}

            {customerRecord && !customerRecord.found && (
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-blue-200 shadow-xs">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      Nombor Belum Berdaftar
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {customerRecord.message ||
                        `Nombor +${customerRecord.phone} belum mempunyai rekod setem.`}
                    </p>
                    <p className="text-xs text-slate-500">
                      Setem didaftarkan automatik selepas pesanan pertama anda.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {!customerLoading && !customerRecord && (
              <DigitalStampCard
                filledCount={4}
                totalSlots={10}
                rewardLabel="PERCUMA"
                isPreview
              />
            )}

            {customerRecord && customerRecord.found && renderStampCardVisual(customerRecord)}

            {/* Cara Mudah Mengumpul & Menebus Setem */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#3BA7F2]/25 shadow-[0_4px_16px_rgba(11,61,145,0.06)] space-y-4">
              <h3 className="font-extrabold text-sm sm:text-base text-[#0B3D91] flex items-center gap-2">
                <Award className="w-4 h-4 text-[#3BA7F2] shrink-0" />
                <span>Cara Mudah Mengumpul &amp; Menebus Setem</span>
              </h3>

              <div className="flex flex-col">
                <div className="px-4 py-3 bg-[#E8F6FF]/60 rounded-2xl border border-[#3BA7F2]/20 flex items-center gap-3.5">
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-white border border-[#3BA7F2]/25 shadow-2xs flex items-center justify-center">
                      <ShoppingBag className="w-5 h-5 text-[#0B3D91]" strokeWidth={2.2} />
                    </div>
                    <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[#0B3D91] text-white border-2 border-[#7FE7D6] font-extrabold flex items-center justify-center text-[10px] tabular-nums shadow-2xs">
                      1
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-extrabold text-[#0B3D91] text-xs sm:text-sm leading-snug">
                      Pesan Makanan Sejuk Beku
                    </h4>
                    <p className="text-slate-600 text-xs leading-snug mt-0.5">
                      Pesan produk di katalog atau WhatsApp team.
                    </p>
                  </div>
                </div>

                <div
                  className="ml-[38px] h-4 border-l-2 border-dashed border-[#3BA7F2]/60"
                  aria-hidden="true"
                />

                <div className="px-4 py-3 bg-[#E8F6FF]/60 rounded-2xl border border-[#3BA7F2]/20 flex items-center gap-3.5">
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-white border border-[#3BA7F2]/25 shadow-2xs flex items-center justify-center">
                      <Star className="w-5 h-5 text-[#3BA7F2] fill-[#7FE7D6]/40" strokeWidth={2.2} />
                    </div>
                    <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[#0B3D91] text-white border-2 border-[#7FE7D6] font-extrabold flex items-center justify-center text-[10px] tabular-nums shadow-2xs">
                      2
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-extrabold text-[#0B3D91] text-xs sm:text-sm leading-snug">
                      Kumpul Setem Digital (Akan Datang)
                    </h4>
                    <p className="text-slate-600 text-xs leading-snug mt-0.5">
                      Setem direkodkan terus ke no. telefon anda.
                    </p>
                  </div>
                </div>

                <div
                  className="ml-[38px] h-4 border-l-2 border-dashed border-[#3BA7F2]/60"
                  aria-hidden="true"
                />

                <div className="px-4 py-3 bg-[#E8F6FF]/60 rounded-2xl border border-[#3BA7F2]/20 flex items-center gap-3.5">
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-white border border-[#3BA7F2]/25 shadow-2xs flex items-center justify-center">
                      <Gift className="w-5 h-5 text-[#0B3D91]" strokeWidth={2.2} />
                    </div>
                    <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[#0B3D91] text-white border-2 border-[#7FE7D6] font-extrabold flex items-center justify-center text-[10px] tabular-nums shadow-2xs">
                      3
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-extrabold text-[#0B3D91] text-xs sm:text-sm leading-snug">
                      Tebus Ganjaran
                    </h4>
                    <p className="text-slate-600 text-xs leading-snug mt-0.5">
                      Cukup sasaran, tebus ganjaran percuma.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-1 flex flex-col sm:flex-row gap-3">
                <button
                  id="loyalty-whatsapp-team-btn"
                  type="button"
                  onClick={() => setIsWaModalOpen(true)}
                  aria-expanded={isWaModalOpen}
                  aria-haspopup="dialog"
                  className="min-h-[48px] flex-1 py-3 px-4 bg-[#3BA7F2] hover:bg-[#0B3D91] active:scale-[0.98] text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Tanya Team di WhatsApp</span>
                  <ChevronDown className="w-4 h-4 opacity-90" />
                </button>

                <button
                  type="button"
                  onClick={onNavigateToCatalog}
                  className="min-h-[48px] py-3 px-5 bg-[#0B3D91] hover:bg-[#093278] active:scale-[0.98] text-white font-bold text-xs sm:text-sm rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  <span>Pesan Produk &amp; Kumpul Setem ➔</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* MOD 2: PANEL PENGURUSAN TEAM                                     */}
        {/* ================================================================ */}
        {activeMode === "team" && (
          <div className="space-y-5">
            {!effectiveTeamToken ? (
              !verifiedPinToken ? (
                /* Langkah 1: Sahkan PIN Terlebih Dahulu (Fallback jika belum log masuk di Jadual) */
                <div className="max-w-lg mx-auto bg-white rounded-3xl p-6 sm:p-8 border border-[#3BA7F2]/25 shadow-[0_6px_20px_rgba(11,61,145,0.08)] space-y-6">
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-[#E8F6FF] border border-[#7FE7D6] text-[#0B3D91] flex items-center justify-center shrink-0">
                      <Lock className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold text-[#0B3D91]">
                        Akses Panel Team
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Log masuk di halaman Jadual untuk akses automatik, atau masukkan PIN team di bawah.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleTeamPinSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="stamp-team-pin-input"
                        className="block text-xs font-bold text-[#0B3D91]"
                      >
                        PIN Panel Team
                      </label>
                      <div className="relative">
                        <input
                          id="stamp-team-pin-input"
                          type={showPin ? "text" : "password"}
                          inputMode="numeric"
                          autoComplete="off"
                          value={pinInput}
                          onChange={(e) => {
                            setPinInput(e.target.value);
                            if (pinAuthError) setPinAuthError("");
                          }}
                          placeholder="Masukkan PIN..."
                          className="w-full min-h-[48px] pl-4 pr-12 py-3 rounded-xl border border-[#3BA7F2]/30 bg-[#E8F6FF]/40 focus:bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-sm font-bold text-[#0F2744] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPin((v) => !v)}
                          aria-label={showPin ? "Sembunyikan PIN" : "Tunjukkan PIN"}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#0B3D91]/70 hover:text-[#0B3D91] cursor-pointer"
                        >
                          {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {pinAuthError && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold"
                      >
                        {pinAuthError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={pinAuthLoading}
                      className="w-full min-h-[48px] py-3 px-5 bg-[#0B3D91] hover:bg-[#093278] active:scale-[0.98] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-60"
                    >
                      {pinAuthLoading ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin text-[#7FE7D6]" />
                          <span>Mengesahkan PIN...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4 text-[#7FE7D6]" />
                          <span>Sahkan PIN</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              ) : (
                /* Langkah 2: Pilih Nama Ahli Team Selepas PIN Disahkan */
                <div className="max-w-lg mx-auto bg-white rounded-3xl p-6 sm:p-8 border border-[#3BA7F2]/30 shadow-[0_6px_20px_rgba(11,61,145,0.08)] space-y-5">
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-[#E8F6FF] border border-[#7FE7D6] text-[#0B3D91] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold text-[#0B3D91]">
                        PIN Disahkan
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Pilih nama ahli team untuk membuka panel.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-[#0B3D91]">
                      Pilih Nama Ahli Team:
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {STAMP_TEAM_MEMBERS.map((member) => {
                        const isSelecting = roleSelectLoading === member;
                        return (
                          <button
                            key={member}
                            type="button"
                            disabled={roleSelectLoading !== null}
                            onClick={() => void handleSelectAccessRole(member)}
                            className="min-h-[46px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold border bg-[#E8F6FF]/60 text-[#0B3D91] border-[#3BA7F2]/25 hover:bg-[#0B3D91] hover:text-white hover:border-[#0B3D91] transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5 shadow-2xs active:scale-[0.98]"
                          >
                            {isSelecting ? (
                              <RefreshCw className="w-4 h-4 animate-spin" />
                            ) : null}
                            <span>{member}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {pinAuthError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold"
                    >
                      {pinAuthError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setVerifiedPinToken("");
                      setPinAuthError("");
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-[#3BA7F2]/30 text-[#0B3D91] hover:bg-[#E8F6FF] text-xs font-bold transition-colors cursor-pointer active:scale-[0.98]"
                  >
                    Kembali ke Skrin PIN
                  </button>
                </div>
              )
            ) : (
              /* Unlocked Team Management Workspace */
              <div className="space-y-5">
                {/* Active Team Greeting & Compact Member Dropdown */}
                <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#3BA7F2]/25 shadow-[0_4px_16px_rgba(11,61,145,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#0B3D91] text-[#7FE7D6] font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs">
                      {selectedTeam.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#3BA7F2] flex items-center gap-1.5 flex-wrap">
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        <span>Ahli Bertugas: {selectedTeam}</span>
                        {isUsingUnifiedSession && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F6FF] border border-[#3BA7F2]/30 text-[#0B3D91] text-[10px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#7FE7D6]" />
                            Sesi Jadual
                          </span>
                        )}
                      </div>
                      <h2 className="text-base sm:text-lg font-extrabold text-[#0B3D91] truncate">
                        Semoga murah rezeki, {selectedTeam}!
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex-1 sm:flex-none min-w-[128px]">
                      <OceanSelectSheet
                        id="team-member-select"
                        ariaLabel="Tukar nama ahli team"
                        title="Tukar Ahli Bertugas"
                        subtitle="Pilih nama ahli team untuk transaksi setem ini."
                        value={selectedTeam}
                        options={STAMP_TEAM_MEMBERS.map((member) => ({
                          value: member,
                          label: member,
                        }))}
                        onChange={(val) => {
                          const member = val as StampTeamMember;
                          setSelectedTeam(member);
                          setTeamNotice({
                            type: "success",
                            text: `Ahli bertugas ditukar kepada ${member}. Semoga murah rezeki!`,
                          });
                        }}
                        triggerIcon={<Users className="w-3.5 h-3.5" />}
                        triggerClassName="w-full sm:w-auto min-h-[40px] px-3 py-1.5 rounded-xl border border-[#3BA7F2]/30 bg-[#E8F6FF]/60 hover:bg-[#E8F6FF] focus:bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-xs font-extrabold text-[#0B3D91] flex items-center justify-between gap-2 outline-none cursor-pointer transition-all active:scale-[0.98]"
                      />
                    </div>

                    {!isUsingUnifiedSession && (
                      <button
                        type="button"
                        onClick={handleLockTeamPanel}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#3BA7F2]/30 hover:border-red-300 hover:bg-red-50 text-[#0B3D91] hover:text-red-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-[0.98] shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Kunci Panel</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Status / Error / Success Banner */}
                {teamNotice && (
                  <div
                    role="status"
                    className={`p-4 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
                      teamNotice.type === "success"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-red-50 border-red-200 text-red-900"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {teamNotice.type === "success" ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      ) : (
                        <X className="w-5 h-5 text-red-600 shrink-0" />
                      )}
                      <span>{teamNotice.text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTeamNotice(null)}
                      aria-label="Tutup notis"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Mesej Ringkas & Pautan Khas Pelanggan Selepas Simpan */}
                {postActionShare && (
                  <div
                    id="team-post-action-share-card"
                    className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-blue-200 shadow-xs space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700">
                            <Link2 className="w-4 h-4 shrink-0" />
                            <span>Mesej &amp; Pautan Khas Pelanggan</span>
                          </span>
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                            {postActionShare.actionLabel}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-900 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{postActionShare.nama}</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            +{postActionShare.phone}
                          </span>
                          <span className="text-blue-700 tabular-nums">
                            • {postActionShare.baki}/{postActionShare.sasaran} Setem
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPostActionShare(null);
                          setCopiedShareField(null);
                        }}
                        aria-label="Tutup kad kongsi pelanggan"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed font-medium">
                      {postActionShare.message}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleCopyShareField("text", postActionShare.message)}
                        className="min-h-[44px] px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        {copiedShareField === "text" ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>Teks Disalin!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 shrink-0" />
                            <span>Salin Teks</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyShareField("link", postActionShare.link)}
                        className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        {copiedShareField === "link" ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>Pautan Disalin!</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
                            <span>Salin Pautan</span>
                          </>
                        )}
                      </button>

                      <a
                        href={`https://wa.me/${postActionShare.phone}?text=${encodeURIComponent(
                          postActionShare.message
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-xs"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>Buka WhatsApp</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-90 shrink-0" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Carian Pelanggan (Team) */}
                <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                        <Search className="w-4 h-4 text-blue-600" />
                        <span>Carian Pelanggan</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Cari no. telefon untuk semak atau daftar.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleTeamSearchSubmit} className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-blue-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        inputMode="tel"
                        value={teamSearchPhone}
                        onChange={(e) => {
                          setTeamSearchPhone(e.target.value);
                          setFormPhone(e.target.value);
                        }}
                        placeholder="Masukkan no. telefon pelanggan (cth: 60123456789)"
                        className="w-full min-h-[48px] pl-10 pr-4 py-3 rounded-xl border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 text-sm font-semibold text-slate-900 outline-none tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={teamSearchLoading}
                      className="min-h-[48px] px-6 py-3 bg-[#0B3D91] hover:bg-[#093278] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shadow-xs"
                    >
                      {teamSearchLoading ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Mencari...</span>
                        </>
                      ) : (
                        <>
                          <Search className="w-4 h-4" />
                          <span>Cari Rekod</span>
                        </>
                      )}
                    </button>
                  </form>

                  {/* Quick Customer Snapshot */}
                  {teamCustomer && (
                    <div
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        teamCustomer.found
                          ? "bg-blue-50/70 border-blue-200"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      {teamCustomer.found ? (
                        <>
                          <div className="space-y-1">
                            <div className="text-sm font-extrabold text-slate-900 flex flex-wrap items-center gap-2">
                              <UserCheck className="w-4 h-4 text-blue-600" />
                              <span>{teamCustomer.nama}</span>
                              <span className="font-mono text-xs text-slate-600 tabular-nums">
                                (+{teamCustomer.phone})
                              </span>
                            </div>
                            <div className="text-xs text-slate-600">
                              Kawasan: {teamCustomer.kawasan || "Belum direkod"} • Jumlah Tebus:{" "}
                              <strong className="tabular-nums">{teamCustomer.jumlahTebus}x</strong>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="px-3.5 py-2 rounded-xl bg-white border border-blue-200 text-center">
                              <div className="text-[10px] font-bold text-blue-700">Baki Setem</div>
                              <div className="text-base font-extrabold text-blue-900 tabular-nums">
                                {teamCustomer.baki} / {teamCustomer.sasaran}
                              </div>
                            </div>
                            <div
                              className={`px-3 py-2 rounded-xl text-xs font-extrabold ${
                                teamCustomer.layakTebus
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              {teamCustomer.layakTebus ? "Layak Tebus" : "Belum Cukup"}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="text-xs sm:text-sm text-slate-700 flex items-center gap-2.5">
                          <UserPlus className="w-4 h-4 text-blue-600 shrink-0" />
                          <span>
                            Nombor <strong className="font-mono">+{teamCustomer.phone}</strong> belum berdaftar. Isi nama di bawah.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Tab Pilihan Tindakan Pelanggan (1 Bahagian Aktif Sahaja) */}
                <div className="bg-white rounded-2xl p-1.5 border border-[#3BA7F2]/25 shadow-[0_4px_16px_rgba(11,61,145,0.06)]">
                  <div
                    className="grid grid-cols-3 gap-1"
                    role="tablist"
                    aria-label="Pilihan Tindakan Setem Pelanggan"
                  >
                    <button
                      id="team-tab-tambah"
                      type="button"
                      role="tab"
                      aria-selected={teamActionTab === "tambah"}
                      onClick={() => {
                        setTeamActionTab("tambah");
                        setConfirmingTebus(false);
                      }}
                      className={`min-h-[44px] px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold leading-tight flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer active:scale-[0.98] text-center ${
                        teamActionTab === "tambah"
                          ? "bg-[#0B3D91] text-white shadow-xs ring-2 ring-[#7FE7D6]/60"
                          : "text-[#0B3D91] hover:bg-[#E8F6FF]"
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="whitespace-nowrap">Tambah Setem</span>
                    </button>

                    <button
                      id="team-tab-tebus"
                      type="button"
                      role="tab"
                      aria-selected={teamActionTab === "tebus"}
                      onClick={() => {
                        setTeamActionTab("tebus");
                        setConfirmingTebus(false);
                      }}
                      className={`min-h-[44px] px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold leading-tight flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer active:scale-[0.98] text-center ${
                        teamActionTab === "tebus"
                          ? "bg-[#3BA7F2] text-white shadow-xs ring-2 ring-[#7FE7D6]/60"
                          : "text-[#0B3D91] hover:bg-[#E8F6FF]"
                      }`}
                    >
                      <Gift className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="whitespace-nowrap">Tebus Ganjaran</span>
                    </button>

                    <button
                      id="team-tab-laras"
                      type="button"
                      role="tab"
                      aria-selected={teamActionTab === "laras"}
                      onClick={() => {
                        setTeamActionTab("laras");
                        setConfirmingTebus(false);
                      }}
                      className={`min-h-[44px] px-1.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold leading-tight flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer active:scale-[0.98] text-center ${
                        teamActionTab === "laras"
                          ? "bg-[#0B3D91] text-white shadow-xs ring-2 ring-[#7FE7D6]/60"
                          : "text-[#0B3D91] hover:bg-[#E8F6FF]"
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="whitespace-nowrap">Pelarasan</span>
                    </button>
                  </div>
                </div>

                {/* Bahagian Tindakan Aktif */}
                {teamActionTab === "tambah" && (
                  <form
                    id="team-tambah-stamp-form"
                    onSubmit={handleTambahStamp}
                    className="bg-white rounded-3xl p-4 sm:p-6 border border-[#3BA7F2]/25 shadow-[0_6px_22px_rgba(11,61,145,0.06)] space-y-4"
                  >
                    <div className="border-b border-[#E8F6FF] pb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-[#0B3D91] flex items-center gap-2 tracking-tight">
                          <span className="w-7 h-7 rounded-lg bg-[#E8F6FF] border border-[#3BA7F2]/30 text-[#0B3D91] flex items-center justify-center shrink-0">
                            <Plus className="w-4 h-4" />
                          </span>
                          <span>Tambah Setem / Daftar Baharu</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">
                          Pelanggan baharu didaftarkan automatik dalam 3 langkah ringkas.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#E8F6FF] border border-[#3BA7F2]/30 text-[#0B3D91] text-[10px] font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#7FE7D6]" />
                        {selectedTeam}
                      </span>
                    </div>

                    {/* Langkah 1 — Info Pelanggan */}
                    <section className="rounded-2xl bg-[#E8F6FF]/40 border border-[#3BA7F2]/25 p-3.5 sm:p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-[#0B3D91] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                            1
                          </span>
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-extrabold text-[#0B3D91] leading-tight">
                              Langkah 1 — Info Pelanggan
                            </h4>
                            <p className="text-[11px] text-slate-500">
                              Auto-isi nama &amp; kawasan jika pelanggan sudah wujud.
                            </p>
                          </div>
                        </div>
                        {isExistingFormCustomer && (
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#3BA7F2]/30 text-[#0B3D91] text-[10px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#7FE7D6]" />
                            Sedia Ada
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="team-form-phone"
                            className="block text-xs font-bold text-[#0B3D91]"
                          >
                            Nombor Telefon *
                          </label>
                          <input
                            id="team-form-phone"
                            type="tel"
                            inputMode="tel"
                            required
                            value={formPhone}
                            onChange={(e) => setFormPhone(e.target.value)}
                            placeholder="60123456789"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none tabular-nums transition-all"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="team-form-nama"
                            className="block text-xs font-bold text-[#0B3D91]"
                          >
                            Nama Pelanggan *
                          </label>
                          <input
                            id="team-form-nama"
                            type="text"
                            required
                            value={formNama}
                            onChange={(e) => setFormNama(e.target.value)}
                            placeholder="Contoh: Puan Aisyah"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="team-form-kawasan"
                          className="block text-xs font-bold text-[#0B3D91]"
                        >
                          Kawasan / Route
                        </label>
                        <OceanSelectSheet
                          id="team-form-kawasan"
                          title="Pilih Kawasan / Route"
                          subtitle="Cari & pilih kawasan penghantaran pelanggan."
                          placeholder="Pilih kawasan penghantaran"
                          allowEmptyLabel="Tiada kawasan dipilih"
                          searchable={true}
                          searchPlaceholder="Cari kawasan atau negeri..."
                          value={formAreaSelect}
                          options={[
                            ...COVERAGE_AREA_FULL_NAMES.map((areaName) => ({
                              value: areaName,
                              label: areaName,
                            })),
                            {
                              value: CUSTOM_AREA_VALUE,
                              label: "Lain-lain (Taip kawasan sendiri)",
                            },
                          ]}
                          onChange={(val) => setFormAreaSelect(val)}
                          triggerIcon={<MapPin className="w-4 h-4" />}
                        />

                        {formAreaSelect === CUSTOM_AREA_VALUE && (
                          <input
                            type="text"
                            value={formCustomArea}
                            onChange={(e) => setFormCustomArea(e.target.value)}
                            placeholder="Taip nama kawasan / taman..."
                            className="w-full min-h-[44px] mt-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                          />
                        )}
                      </div>
                    </section>

                    {/* Langkah 2 — Jumlah Setem */}
                    <section className="rounded-2xl bg-[#E8F6FF]/40 border border-[#3BA7F2]/25 p-3.5 sm:p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#0B3D91] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                          2
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-extrabold text-[#0B3D91] leading-tight">
                            Langkah 2 — Jumlah Setem
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Guna kawalan stepper atau pilih nilai pantas.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="inline-flex items-center border border-[#3BA7F2]/35 rounded-xl overflow-hidden bg-white shadow-2xs">
                          <button
                            type="button"
                            onClick={() => setFormJumlah((n) => Math.max(1, n - 1))}
                            aria-label="Kurangkan jumlah setem"
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#0B3D91] hover:bg-[#E8F6FF] active:scale-[0.98] transition-all cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="min-w-[48px] px-2 text-center font-extrabold text-base text-[#0B3D91] tabular-nums border-x border-[#E8F6FF]">
                            {formJumlah}
                          </span>
                          <button
                            type="button"
                            onClick={() => setFormJumlah((n) => Math.min(50, n + 1))}
                            aria-label="Tambah jumlah setem"
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#0B3D91] hover:bg-[#E8F6FF] active:scale-[0.98] transition-all cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {[1, 2, 3, 5].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setFormJumlah(preset)}
                              className={`min-h-[44px] min-w-[52px] px-3.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer tabular-nums active:scale-[0.98] ${
                                formJumlah === preset
                                  ? "bg-[#0B3D91] text-white border-[#0B3D91] shadow-xs ring-2 ring-[#7FE7D6]/60"
                                  : "bg-white text-[#0B3D91] border-slate-200 hover:border-[#3BA7F2]/60 hover:bg-[#E8F6FF]"
                              }`}
                            >
                              +{preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    </section>

                    {/* Langkah 3 — Catatan & Pengesahan */}
                    <section className="rounded-2xl bg-[#E8F6FF]/40 border border-[#3BA7F2]/25 p-3.5 sm:p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#0B3D91] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                          3
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-extrabold text-[#0B3D91] leading-tight">
                            Langkah 3 — Catatan &amp; Pengesahan
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Tambah nota pilihan sebelum simpan setem.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="team-form-catatan"
                          className="block text-xs font-bold text-[#0B3D91]"
                        >
                          Catatan (Pilihan)
                        </label>
                        <input
                          id="team-form-catatan"
                          type="text"
                          value={formCatatan}
                          onChange={(e) => setFormCatatan(e.target.value)}
                          placeholder="Contoh: Pesanan COD / Belian produk sejuk beku"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                        />
                      </div>

                      <div className="rounded-xl bg-white border border-[#3BA7F2]/30 px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-[#7FE7D6] shrink-0" />
                          <span className="text-xs text-slate-600 truncate">
                            Team:{" "}
                            <span className="font-extrabold text-[#0B3D91]">
                              {selectedTeam}
                            </span>
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-[#E8F6FF] border border-[#3BA7F2]/30 text-[#0B3D91] text-xs font-extrabold whitespace-nowrap tabular-nums shrink-0">
                          +{formJumlah} Setem
                        </span>
                      </div>
                    </section>
                  </form>
                )}

                {teamActionTab === "tebus" && (
                  <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
                      <div className="border-b border-slate-100 pb-3">
                        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                          <Gift className="w-4 h-4 text-emerald-600" />
                          <span>Tebus Ganjaran</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Tolak baki setem untuk penebusan ganjaran.
                        </p>
                      </div>

                      {teamCustomer?.found ? (
                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                          <span className="text-slate-600 font-semibold">
                            Status Kelayakan ({teamCustomer.namaGanjaran}):
                          </span>
                          <span
                            className={`font-extrabold tabular-nums ${
                              teamCustomer.layakTebus ? "text-emerald-700" : "text-slate-700"
                            }`}
                          >
                            {teamCustomer.baki} / {teamCustomer.sasaran} Setem
                          </span>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                          Cari no. telefon pelanggan dahulu.
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label
                          htmlFor="team-tebus-catatan"
                          className="block text-xs font-bold text-slate-700"
                        >
                          Catatan Penebusan (Pilihan)
                        </label>
                        <input
                          id="team-tebus-catatan"
                          type="text"
                          value={tebusCatatan}
                          onChange={(e) => setTebusCatatan(e.target.value)}
                          placeholder="Contoh: Tebus 1 pek percuma"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-emerald-600 text-sm text-slate-900 outline-none"
                        />
                      </div>

                      {!confirmingTebus ? (
                        <button
                          type="button"
                          disabled={
                            teamActionLoading !== null ||
                            !teamCustomer?.found ||
                            !teamCustomer.layakTebus
                          }
                          onClick={() => setConfirmingTebus(true)}
                          className="w-full min-h-[48px] py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Gift className="w-4 h-4" />
                          <span>
                            {teamCustomer?.found && !teamCustomer.layakTebus
                              ? `Perlukan ${Math.max(
                                  0,
                                  teamCustomer.sasaran - teamCustomer.baki
                                )} Setem Lagi`
                              : "Tebus Ganjaran"}
                          </span>
                        </button>
                      ) : (
                        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                          <p className="text-xs font-bold text-emerald-900">
                            Sahkan penebusan {teamCustomer?.sasaran || 10} setem untuk{" "}
                            {teamCustomer?.nama}?
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmingTebus(false)}
                              disabled={teamActionLoading !== null}
                              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={handleTebusGanjaran}
                              disabled={teamActionLoading !== null}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              {teamActionLoading === "tebus" ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  <span>Memproses...</span>
                                </>
                              ) : (
                                <span>Sahkan Tebus</span>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                  </div>
                )}

                {teamActionTab === "laras" && (
                  <form
                    onSubmit={handleLarasStamp}
                    className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4"
                  >
                      <div className="border-b border-slate-100 pb-3">
                        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                          <SlidersHorizontal className="w-4 h-4 text-blue-700" />
                          <span>Pelarasan Manual</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Betulkan baki setem (+ atau -).
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-1 p-1 bg-[#E8F6FF] border border-[#3BA7F2]/25 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setLarasJenis("tambah")}
                          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-[0.98] ${
                            larasJenis === "tambah"
                              ? "bg-[#0B3D91] text-white shadow-xs"
                              : "bg-transparent text-[#0B3D91] hover:bg-white/70"
                          }`}
                        >
                          + Tambah Setem
                        </button>
                        <button
                          type="button"
                          onClick={() => setLarasJenis("tolak")}
                          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-[0.98] ${
                            larasJenis === "tolak"
                              ? "bg-[#0B3D91] text-white shadow-xs"
                              : "bg-transparent text-[#0B3D91] hover:bg-white/70"
                          }`}
                        >
                          - Tolak Setem
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="col-span-1 space-y-1.5">
                          <label
                            htmlFor="team-laras-nilai"
                            className="block text-xs font-bold text-slate-700"
                          >
                            Nilai
                          </label>
                          <input
                            id="team-laras-nilai"
                            type="number"
                            min={1}
                            max={50}
                            required
                            value={larasNilai}
                            onChange={(e) =>
                              setLarasNilai(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                            }
                            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-blue-600 text-sm font-extrabold text-slate-900 outline-none tabular-nums"
                          />
                        </div>

                        <div className="col-span-2 space-y-1.5">
                          <label
                            htmlFor="team-laras-catatan"
                            className="block text-xs font-bold text-slate-700"
                          >
                            Sebab Pelarasan
                          </label>
                          <input
                            id="team-laras-catatan"
                            type="text"
                            value={larasCatatan}
                            onChange={(e) => setLarasCatatan(e.target.value)}
                            placeholder="Contoh: Tersalah tekan"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-blue-600 text-sm text-slate-900 outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={
                          teamActionLoading !== null ||
                          !isValidMalaysianPhone(
                            normalizeMalaysianPhone(
                              teamCustomer?.phone || formPhone || teamSearchPhone
                            )
                          )
                        }
                        className="w-full min-h-[46px] py-2.5 px-4 bg-slate-900 hover:bg-blue-900 disabled:bg-slate-200 disabled:text-slate-500 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
                      >
                        {teamActionLoading === "laras" ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Menyimpan Pelarasan...</span>
                          </>
                        ) : (
                          <span>
                            Simpan Pelarasan ({larasJenis === "tolak" ? `-${larasNilai}` : `+${larasNilai}`})
                          </span>
                        )}
                      </button>
                  </form>
                )}

                {/* Live Stamp Card & Transaction History for Loaded Customer */}
                {teamCustomer && teamCustomer.found && renderStampCardVisual(teamCustomer)}

                {/* Ringkasan Pelanggan & Setem (Semua Ahli Team) */}
                <div
                  id="team-customer-summary-section"
                  className="bg-white rounded-3xl border border-[#3BA7F2]/25 shadow-[0_4px_16px_rgba(11,61,145,0.06)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      const nextOpen = !isSummaryOpen;
                      setIsSummaryOpen(nextOpen);
                      if (nextOpen) {
                        void refreshTeamSummary();
                      }
                    }}
                    aria-expanded={isSummaryOpen}
                    aria-controls="team-customer-summary-body"
                    className="w-full p-5 sm:p-6 flex items-center justify-between gap-3 text-left hover:bg-[#E8F6FF]/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-[#E8F6FF] border border-[#3BA7F2]/25 text-[#0B3D91] flex items-center justify-center shrink-0">
                        <Users className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-extrabold text-[#0B3D91]">
                          Ringkasan Pelanggan &amp; Setem
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Senarai penuh team •{" "}
                          <span className="tabular-nums font-semibold text-slate-600">
                            {Math.max(summaryTotalCount, summaryCustomers.length)}
                          </span>{" "}
                          pelanggan direkodkan
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="px-3 py-1.5 rounded-full bg-[#E8F6FF] border border-[#3BA7F2]/30 text-[#0B3D91] text-xs font-extrabold whitespace-nowrap tabular-nums">
                        {Math.max(summaryTotalCount, summaryCustomers.length)} Pelanggan
                      </span>
                      <ChevronDown
                        className={`w-5 h-5 text-[#0B3D91] transition-transform duration-200 ${
                          isSummaryOpen ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>

                  {isSummaryOpen && (
                    <div
                      id="team-customer-summary-body"
                      className="px-4 pb-5 sm:px-6 sm:pb-6 pt-1 border-t border-[#E8F6FF] space-y-3.5"
                    >
                      {/* 1. Jumlah Keseluruhan Pelanggan, Refresh & Carian Pantas */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3">
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="px-3.5 py-2 rounded-xl bg-[#E8F6FF]/70 border border-[#3BA7F2]/25 flex items-center gap-2.5">
                            <span className="text-xs font-bold text-[#0B3D91]">
                              Jumlah Pelanggan:
                            </span>
                            <span className="text-sm font-extrabold text-[#0B3D91] tabular-nums">
                              {Math.max(summaryTotalCount, summaryCustomers.length)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void refreshTeamSummary()}
                            disabled={summaryLoading}
                            aria-label="Muat semula senarai pelanggan"
                            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[#3BA7F2]/30 bg-white hover:bg-[#E8F6FF] text-[#0B3D91] flex items-center justify-center transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw className={`w-4 h-4 ${summaryLoading ? "animate-spin" : ""}`} />
                          </button>
                        </div>

                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-[#3BA7F2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="team-summary-search-input"
                            type="text"
                            value={summaryQuery}
                            onChange={(e) => setSummaryQuery(e.target.value)}
                            placeholder="Cari nama, kawasan atau no. telefon..."
                            className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none"
                          />
                          {summaryQuery && (
                            <button
                              type="button"
                              onClick={() => setSummaryQuery("")}
                              aria-label="Kosongkan carian ringkasan"
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center absolute right-0.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {summaryGasUnsupported && (
                        <div className="px-3.5 py-2.5 rounded-xl bg-[#E8F6FF]/60 border border-[#3BA7F2]/30 text-[11px] text-[#0B3D91] flex items-start gap-2">
                          <span className="w-2 h-2 rounded-full bg-[#7FE7D6] shrink-0 mt-1" />
                          <span>
                            Skrip Google Apps Script semasa belum menyokong <span className="font-bold">action=senarai</span>. Rekod pelanggan yang dicari/dikemas kini dipaparkan buat sementara; tambah sokongan <span className="font-bold">senarai</span> pada Apps Script untuk muat semua pelanggan secara automatik.
                          </span>
                        </div>
                      )}

                      {/* 3. Senarai Nama Pelanggan & Jumlah Stamp Terkumpul */}
                      {summaryLoading && summaryCustomers.length === 0 ? (
                        <div className="py-6 text-center text-xs sm:text-sm text-slate-500 flex items-center justify-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-[#3BA7F2]" />
                          <span>Memuatkan ringkasan pelanggan...</span>
                        </div>
                      ) : summaryError ? (
                        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                          {summaryError}
                        </div>
                      ) : summaryCustomers.length === 0 ? (
                        <div className="py-6 px-4 text-center bg-[#E8F6FF]/40 rounded-2xl border border-[#3BA7F2]/25 text-xs sm:text-sm text-slate-600">
                          {summaryGasUnsupported
                            ? "Tiada rekod disimpan lagi. Cari pelanggan di atas atau aktifkan action=senarai pada Google Apps Script."
                            : "Tiada rekod pelanggan berdaftar ditemui buat masa ini."}
                        </div>
                      ) : filteredSummaryCustomers.length === 0 ? (
                        <div className="py-6 px-4 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs sm:text-sm text-slate-600">
                          Tiada pelanggan sepadan dengan &ldquo;{summaryQuery}&rdquo;.
                        </div>
                      ) : (
                        <div className="border border-[#3BA7F2]/25 rounded-2xl divide-y divide-[#E8F6FF] max-h-80 overflow-y-auto bg-white">
                          {filteredSummaryCustomers.map((item) => (
                            <div
                              key={item.phone}
                              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#E8F6FF]/35 transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-bold text-[#0B3D91] truncate">
                                  {item.nama}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5 truncate">
                                  {item.phone}
                                  {item.kawasan ? ` • ${item.kawasan}` : ""}
                                </div>
                              </div>
                              <div className="px-3 py-1 rounded-full bg-[#E8F6FF] border border-[#3BA7F2]/30 text-[#0B3D91] text-xs sm:text-sm font-extrabold tabular-nums whitespace-nowrap shrink-0">
                                {item.baki} / {item.sasaran}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {typeof document !== "undefined" && showTambahFloatingBar
        ? createPortal(
            <div
              id="team-tambah-floating-bar"
              className="fixed left-0 right-0 bottom-[calc(86px+env(safe-area-inset-bottom,0px))] z-30 px-3 pointer-events-none"
            >
              <div className="max-w-lg mx-auto bg-white/95 backdrop-blur-md border border-[#3BA7F2]/35 rounded-2xl shadow-[0_10px_28px_rgba(11,61,145,0.16)] px-3.5 py-2.5 flex items-center justify-between gap-3 pointer-events-auto">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#7FE7D6] shrink-0" />
                    <span className="text-xs font-extrabold text-[#0B3D91] whitespace-nowrap tabular-nums">
                      +{formJumlah} Setem
                    </span>
                    <span className="text-[11px] text-slate-400">•</span>
                    <span className="text-[11px] font-semibold text-slate-600 truncate">
                      {selectedTeam}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {formNama.trim() || "Pelanggan baharu / sedia ada"}
                  </p>
                </div>

                <button
                  id="team-floating-submit-stamp-btn"
                  type="submit"
                  form="team-tambah-stamp-form"
                  disabled={teamActionLoading !== null}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B3D91] hover:bg-[#0B3D91]/90 active:scale-[0.98] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-[0_6px_16px_rgba(11,61,145,0.22)] transition-all cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-60"
                >
                  {teamActionLoading === "tambah" ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#7FE7D6] shrink-0" />
                      <span>Simpan Setem</span>
                    </>
                  )}
                </button>
              </div>
            </div>,
            document.body
          )
        : null}
      {typeof document !== "undefined" && teamWaModal ? createPortal(teamWaModal, document.body) : null}
    </>
  );
};
