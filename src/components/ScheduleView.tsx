import React, { useState, useEffect, useMemo, useRef } from "react";
import { 
  CalendarDays, 
  MapPin, 
  Clock, 
  Users, 
  CheckCircle2, 
  Lock, 
  Bell, 
  BellRing, 
  Send, 
  MessageSquareQuote, 
  RefreshCw,
  Truck,
  ShieldCheck,
  AlertCircle,
  MessageCircle,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X
} from "lucide-react";
import { resolveScheduleTeamAgents } from "../data/deliveryAgents";
import { generateScheduleWhatsAppUrl } from "../utils/formatters";
import { AgentContact, ScheduleItem, StoreConfig } from "../types";
import { TeamScheduleModal } from "./TeamScheduleModal";
import { NotificationModal } from "./NotificationModal";
import { SlotBookingModal } from "./SlotBookingModal";
import { 
  isPushNotificationSupported, 
  getExistingPushSubscription, 
  getNotificationPermission,
  detectDevicePwaState,
  subscribeUserToPush,
  sendTestPushNotification
} from "../utils/pushNotifications";
import {
  MAX_ACTIVE_SCHEDULES,
  getLocalTodayIso,
  getTodayAndUpcomingSchedules,
  getTodayDateInfo,
  isTodaySchedule
} from "../utils/scheduleDateHelper";
import { fetchScheduleWithFallback } from "../utils/scheduleFetcher";

interface ScheduleViewProps {
  storeConfig: StoreConfig | null;
  onNavigateToCatalog: () => void;
}

const parseLocationLines = (raw?: string): string[] => {
  const clean = String(raw || "").trim();
  if (!clean) return ["Kawasan Perkhidmatan"];

  const primarySegments = clean
    .split(/[;\n•|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (primarySegments.length === 0) return ["Kawasan Perkhidmatan"];

  const STATE_PART_RE = /^(selangor|kuala lumpur|negeri sembilan|kuala lumpur\s*\/\s*selangor)$/i;
  const lines: string[] = [];

  primarySegments.forEach((seg) => {
    if (!seg.includes(",")) {
      lines.push(seg);
      return;
    }

    const commaParts = seg.split(",").map((p) => p.trim()).filter(Boolean);
    if (commaParts.length === 2 && STATE_PART_RE.test(commaParts[1])) {
      lines.push(`${commaParts[0]}, ${commaParts[1]}`);
      return;
    }

    let i = 0;
    while (i < commaParts.length) {
      const current = commaParts[i];
      const next = commaParts[i + 1];
      if (next && STATE_PART_RE.test(next)) {
        lines.push(`${current}, ${next}`);
        i += 2;
      } else {
        lines.push(current);
        i += 1;
      }
    }
  });

  return lines.length > 0 ? lines : ["Kawasan Perkhidmatan"];
};

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  storeConfig,
  onNavigateToCatalog,
}) => {

  // Strict Live Schedule & Push Notification States (zero hardcoded mock schedules)
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [isScheduleLoading, setIsScheduleLoading] = useState<boolean>(true);
  const [scheduleSource, setScheduleSource] = useState<string>("");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState<boolean>(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState<boolean>(false);
  const [isSlotBookingOpen, setIsSlotBookingOpen] = useState<boolean>(false);
  const [isPushSubscribed, setIsPushSubscribed] = useState<boolean>(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(() => getNotificationPermission());
  const devicePwaState = useMemo(() => detectDevicePwaState(), []);
  const [isSubscribing, setIsSubscribing] = useState<boolean>(false);
  const [isTestingPush, setIsTestingPush] = useState<boolean>(false);
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(null);
  const [whatsappPicker, setWhatsappPicker] = useState<{
    item: ScheduleItem;
    resolvedTeamName: string;
    agents: AgentContact[];
  } | null>(null);
  const scheduleScrollRef = useRef<HTMLDivElement | null>(null);

  const scrollSchedulesBy = (direction: "left" | "right") => {
    const el = scheduleScrollRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.85));
    el.scrollBy({ left: direction === "right" ? step : -step, behavior: "smooth" });
  };

  // Track current local calendar day so entering a new day auto-removes yesterday's schedules immediately
  const [todayKey, setTodayKey] = useState<string>(() => getLocalTodayIso());

  const referenceDate = useMemo(() => new Date(), [todayKey]);
  const todayInfo = useMemo(() => getTodayDateInfo(referenceDate), [referenceDate]);
  const displayedSchedules = useMemo(
    () => getTodayAndUpcomingSchedules(schedules, referenceDate, MAX_ACTIVE_SCHEDULES),
    [schedules, referenceDate]
  );
  const todaySchedules = useMemo(
    () => displayedSchedules.filter((item) => isTodaySchedule(item, referenceDate)),
    [displayedSchedules, referenceDate]
  );

  // Pending Team Approvals state for Admin alert
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [teamModalInitialTab, setTeamModalInitialTab] = useState<"manage" | "approvals">("manage");

  const loadSchedules = async () => {
    setIsScheduleLoading(true);
    setSyncError(null);

    try {
      const result = await fetchScheduleWithFallback();
      setSchedules(Array.isArray(result.schedules) ? result.schedules : []);
      setScheduleSource(result.source);
      if (result.source === "sync_error" || result.error) {
        setSyncError("Gagal memuatkan jadual pergerakan terkini. Sila semak sambungan internet dan tekan Cuba Lagi.");
      } else {
        setSyncError(null);
      }
    } catch (err: any) {
      console.error("[ScheduleView] Error loading live schedules:", err);
      setSchedules([]);
      setScheduleSource("sync_error");
      setSyncError("Ralat semasa menyegerakkan jadual langsung. Sila cuba lagi.");
    } finally {
      setIsScheduleLoading(false);
    }
  };

  useEffect(() => {
    loadSchedules();

    // Check live approvals status from AKSES TEAM backend (with local cache fallback)
    const checkApprovals = async () => {
      try {
        const res = await fetch(`/api/team-access/pending-count?_t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data?.success && typeof data.pendingCount === "number") {
            setPendingApprovalsCount(data.pendingCount);
            return;
          }
        }
      } catch {}
      try {
        const stored = localStorage.getItem("fb_team_approvals");
        if (stored) {
          const list = JSON.parse(stored);
          if (Array.isArray(list)) {
            const pending = list.filter((a: any) => a.status === "pending");
            setPendingApprovalsCount(pending.length);
          }
        }
      } catch {}
    };

    checkApprovals();
    const interval = setInterval(checkApprovals, 15000);
    window.addEventListener("fb_approvals_updated", checkApprovals);

    if (isPushNotificationSupported()) {
      getExistingPushSubscription().then((sub) => {
        setIsPushSubscribed(Boolean(sub));
      });
    }

    const checkDayRollover = () => {
      const nextDayKey = getLocalTodayIso();
      setTodayKey((prev) => {
        if (prev !== nextDayKey) {
          loadSchedules();
          return nextDayKey;
        }
        return prev;
      });
    };

    const dayInterval = setInterval(checkDayRollover, 60000);
    const handleVisibilityOrFocus = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        checkDayRollover();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      clearInterval(dayInterval);
      window.removeEventListener("fb_approvals_updated", checkApprovals);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, []);

  const handleQuickSubscribe = async () => {
    setIsSubscribing(true);
    try {
      const result = await subscribeUserToPush();
      setNotifPermission(getNotificationPermission());
      if (result.success) {
        setIsPushSubscribed(true);
      } else {
        setIsNotificationModalOpen(true);
      }
    } catch (err) {
      console.warn("Push subscription failed:", err);
      setNotifPermission(getNotificationPermission());
      setIsNotificationModalOpen(true);
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleQuickTest = async () => {
    setIsTestingPush(true);
    try {
      const result = await sendTestPushNotification();
      if (!result.success) {
        setIsNotificationModalOpen(true);
      }
    } catch (err) {
      console.warn("Push test failed:", err);
    } finally {
      setIsTestingPush(false);
    }
  };

  return (
    <div id="schedule-view-container" className="w-full max-w-4xl mx-auto min-w-0 space-y-4 pb-8">
      {/* Compact Modern Header Bar with Inline Akses Pasukan */}
      <div className="bg-gradient-to-r from-blue-900 via-blue-950 to-slate-900 text-white rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 shadow-sm border border-blue-800/40 relative overflow-hidden">
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 bg-white/10 backdrop-blur-xs border border-blue-300/25 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-blue-100">
              <Truck className="w-3 h-3 text-blue-300 shrink-0" />
              <span className="truncate">Penghantaran Terus Ke Pintu Rumah</span>
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white leading-tight">
              Jadual Pergerakan
            </h1>
          </div>

          {/* Team / Admin Login Button (Inline Right) */}
          <button
            type="button"
            onClick={() => {
              setEditingSchedule(null);
              setIsTeamModalOpen(true);
            }}
            className="px-3.5 py-2 bg-white/95 hover:bg-white text-blue-950 font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm border border-white/40 transition-all active:scale-95 shrink-0 cursor-pointer"
            title="Akses khas Pasukan & Pentadbir"
          >
            <Lock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Akses Team</span>
          </button>
        </div>
      </div>

      {/* Compact Push Notification Card */}
      <div className={`px-4 py-3 rounded-2xl border transition-all ${
        isPushSubscribed 
          ? "bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200" 
          : "bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200"
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isPushSubscribed ? "bg-emerald-600 text-white" : "bg-blue-600 text-white"
            }`}>
              {isPushSubscribed ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-xs sm:text-sm text-slate-900">
                  {isPushSubscribed ? "Notifikasi Telefon Aktif" : "Notifikasi Jadual Telefon"}
                </span>
                {isPushSubscribed && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    PWA Push
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 truncate">
                Terima info laluan &amp; jadual terkini secara terus
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0 flex-wrap">
            {isPushSubscribed ? (
              <>
                <button
                  type="button"
                  onClick={handleQuickTest}
                  disabled={isTestingPush}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-2xs transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
                  title="Hantar notifikasi ujian ke telefon ini sekarang"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isTestingPush ? "Menguji..." : "Uji Notifikasi"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsNotificationModalOpen(true)}
                  className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-bold rounded-xl shadow-2xs transition-colors cursor-pointer"
                >
                  Urus
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleQuickSubscribe}
                  disabled={isSubscribing}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all active:scale-95 flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{isSubscribing ? "Mengaktifkan..." : "Aktifkan Notifikasi"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsNotificationModalOpen(true)}
                  className="px-3 py-2 bg-white hover:bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold rounded-xl shadow-2xs transition-colors cursor-pointer"
                >
                  Tetapan
                </button>
              </>
            )}
          </div>
        </div>

        {notifPermission === "denied" ? (
          <div className="mt-2.5 pt-2.5 border-t border-rose-200/80 flex items-center justify-between gap-2 text-[11px] text-rose-800">
            <span>Kebenaran notifikasi disekat pelayar. Buka tetapan laman pelayar untuk benarkan semula.</span>
            <button
              type="button"
              onClick={() => setIsNotificationModalOpen(true)}
              className="font-bold underline shrink-0 cursor-pointer"
            >
              Panduan
            </button>
          </div>
        ) : devicePwaState.isIOS && !devicePwaState.isStandalone ? (
          <div className="mt-2.5 pt-2.5 border-t border-blue-200/80 flex items-center justify-between gap-2 text-[11px] text-blue-900">
            <span>iPhone/iPad: Tekan Share &rarr; Add to Home Screen di Safari untuk aktifkan notifikasi.</span>
            <button
              type="button"
              onClick={() => setIsNotificationModalOpen(true)}
              className="font-bold underline shrink-0 cursor-pointer"
            >
              Panduan
            </button>
          </div>
        ) : null}
      </div>

      {/* Sync Error Notice if live Google Sheets / Firebase sync fails */}
      {syncError && displayedSchedules.length > 0 && (
        <div className="p-4 bg-rose-50 border border-rose-200/90 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-900 text-xs shadow-2xs">
          <div className="flex items-start sm:items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-bold block sm:inline mr-1.5">Ralat Penyegerakan:</span>
              <span className="text-rose-800">{syncError}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={loadSchedules}
            disabled={isScheduleLoading}
            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all self-end sm:self-auto cursor-pointer flex-shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScheduleLoading ? "animate-spin" : ""}`} />
            <span>Cuba Lagi</span>
          </button>
        </div>
      )}

      {/* Main Schedule Content List */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4 overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-slate-900 text-base sm:text-lg tracking-tight leading-snug">
                {todaySchedules.length > 0 && displayedSchedules.length === todaySchedules.length
                  ? "Laluan Hari Ini"
                  : `Jadual Pasukan (${displayedSchedules.length} Laluan)`}
              </h2>
              <p className="text-xs font-semibold text-blue-600 leading-tight mt-0.5">
                {todayInfo.formattedLong}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadSchedules}
            disabled={isScheduleLoading}
            className="p-2 text-slate-500 hover:text-blue-600 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors shrink-0 cursor-pointer"
            title="Muat semula jadual terkini"
          >
            <RefreshCw className={`w-4 h-4 ${isScheduleLoading ? "animate-spin text-blue-600" : ""}`} />
          </button>
        </div>

        {/* Schedule list */}
        {isScheduleLoading && displayedSchedules.length === 0 ? (
          <div className="p-10 bg-slate-50 border border-slate-200 rounded-2xl text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <RefreshCw className="w-6 h-6 animate-spin" />
            </div>
            <h3 className="font-bold text-base text-slate-800">
              Menyemak Jadual Terkini...
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Sedang mengambil data jadual pergerakan pasukan kami hari ini.
            </p>
          </div>
        ) : syncError && displayedSchedules.length === 0 ? (
          <div className="p-8 bg-rose-50/70 border border-rose-200 rounded-2xl text-center space-y-3.5">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base text-rose-900">
              Gagal Memuatkan Jadual Langsung
            </h3>
            <p className="text-xs text-rose-700 max-w-md mx-auto leading-relaxed">
              {syncError}
            </p>
            <button
              type="button"
              onClick={loadSchedules}
              disabled={isScheduleLoading}
              className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <RefreshCw className={`w-4 h-4 ${isScheduleLoading ? "animate-spin" : ""}`} />
              <span>Cuba Lagi</span>
            </button>
          </div>
        ) : displayedSchedules.length > 0 ? (
          <div className="space-y-2.5">
            {displayedSchedules.length > 1 && (
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                <span>Leret kiri / kanan untuk lihat {displayedSchedules.length} jadual</span>
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollSchedulesBy("left")}
                    aria-label="Jadual sebelumnya"
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollSchedulesBy("right")}
                    aria-label="Jadual seterusnya"
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div
              ref={scheduleScrollRef}
              className="-mx-4 px-4 sm:-mx-6 sm:px-6 flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-2 scroll-px-4 sm:scroll-px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {displayedSchedules.map((item) => {
                const statusStr = String(item.status || "").toLowerCase();
                const isMoving = statusStr.includes("sedang") || statusStr.includes("bergerak");
                const isDone = statusStr.includes("selesai") || statusStr.includes("tamat");
                const isUpcoming = !isMoving && !isDone;
                const resolvedTeamName = String(
                  item.teamName ||
                    (item as any).team ||
                    (item as any).namaTeam ||
                    item.driverName ||
                    ""
                ).trim();
                const hasTeamName = Boolean(resolvedTeamName);
                const locationLines = parseLocationLines(item.locations);
                const isMulti = displayedSchedules.length > 1;
                const matchedAgents = resolveScheduleTeamAgents(
                  resolvedTeamName,
                  item.locations,
                  storeConfig?.whatsappNumber
                );
                const formatDisplayName = (n: string) =>
                  n === n.toUpperCase() && n.length > 1
                    ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase()
                    : n;
                const hasMultipleAgents = matchedAgents.length > 1;
                const primaryAgent = matchedAgents[0];
                const primaryAgentDisplay = primaryAgent ? formatDisplayName(primaryAgent.name) : "Pasukan";
                const primaryWaHref = primaryAgent
                  ? generateScheduleWhatsAppUrl({
                      agentPhone: primaryAgent.phone,
                      agentName: primaryAgentDisplay,
                      teamName: resolvedTeamName || primaryAgentDisplay,
                      date: item.date,
                      locations: item.locations,
                    })
                  : "#";

                return (
                  <div
                    key={item.id}
                    className={`${
                      isMulti
                        ? "w-[82vw] max-w-[360px] sm:w-[340px] shrink-0 snap-center"
                        : "w-full shrink-0 snap-center"
                    } p-4 sm:p-5 rounded-2xl border transition-all shadow-2xs flex flex-col justify-between gap-3.5 ${
                      isMoving
                        ? "bg-emerald-50/40 border-emerald-200"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="space-y-3.5">
                      {/* Row 1: Tarikh, Team (Clickable WhatsApp Picker) & Status Badge */}
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-1.5">
                            <CalendarDays className="w-4 h-4 text-blue-600 shrink-0" />
                            <span>{item.date}</span>
                          </span>
                          {hasTeamName && (
                            <button
                              type="button"
                              onClick={() =>
                                setWhatsappPicker({
                                  item,
                                  resolvedTeamName,
                                  agents: matchedAgents,
                                })
                              }
                              title="Tekan untuk pilih ahli pasukan & chat WhatsApp"
                              className="text-xs font-bold text-blue-900 bg-white hover:bg-emerald-50 hover:border-emerald-300 px-2.5 py-1 rounded-lg border border-blue-200 flex items-center gap-1.5 transition-colors shadow-2xs active:scale-95 cursor-pointer"
                            >
                              <Users className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span>{resolvedTeamName}</span>
                              <ChevronDown className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            </button>
                          )}
                        </div>

                        {/* Status Badge */}
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          {isMoving && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-xs">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                              Sedang Bergerak
                            </span>
                          )}
                          {isUpcoming && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              Akan Datang
                            </span>
                          )}
                          {isDone && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-700 border border-slate-300">
                              <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />
                              Selesai
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Row 2: Kawasan Pergerakan (Susunan Per Baris) */}
                      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 space-y-2.5">
                        <span className="text-[10px] sm:text-[11px] uppercase font-bold text-slate-400 block tracking-wider">
                          Kawasan / Laluan Pergerakan:
                        </span>
                        <ul className="space-y-2">
                          {locationLines.map((loc, idx) => (
                            <li
                              key={`${item.id}-loc-${idx}`}
                              className="flex items-start gap-2.5 text-[13px] sm:text-sm font-bold text-slate-900 leading-relaxed"
                            >
                              <MapPin
                                className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-1"
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 break-words">{loc}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Row 3: Single Clean WhatsApp CTA */}
                    <div className="pt-0.5">
                      {hasMultipleAgents ? (
                        <button
                          type="button"
                          onClick={() =>
                            setWhatsappPicker({
                              item,
                              resolvedTeamName,
                              agents: matchedAgents,
                            })
                          }
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0 fill-current" />
                          <span>WhatsApp Pasukan</span>
                          <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        </button>
                      ) : (
                        <a
                          href={primaryWaHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0 fill-current" />
                          <span>{`WhatsApp ${primaryAgentDisplay}`}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-8 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base text-slate-800">
              Tiada Jadual Pergerakan Aktif Buat Masa Ini
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Belum ada rekod pergerakan pasukan dikemaskini buat masa ini. Pasukan beroperasi setiap hari ({storeConfig?.operatingHours || "8:00 PG - 10:00 MLM"}). Sila tekan butang di bawah untuk semak semula atau tempah slot kawasan anda.
            </p>
            <button
              type="button"
              onClick={loadSchedules}
              disabled={isScheduleLoading}
              className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScheduleLoading ? "animate-spin" : ""}`} />
              <span>Semak Jadual Terkini</span>
            </button>
          </div>
        )}

        {/* Dynamic WhatsApp Slot Booking CTA -> Opens Area + Manual Agent Picker */}
        <div className="pt-2">
          <button
            id="schedule-book-slot-btn"
            type="button"
            onClick={() => setIsSlotBookingOpen(true)}
            className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
          >
            <MessageSquareQuote className="w-4 h-4 shrink-0" />
            <span>Tempah Slot Kawasan / Chat WhatsApp Pasukan</span>
          </button>
        </div>
      </div>

      {/* Coverage Areas Card */}
      <div className="p-5 bg-slate-100 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-700">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-blue-600 flex-shrink-0" />
          <span>
            <strong>Kawasan Liputan Aktif:</strong> Negeri Sembilan • Selangor • Kuala Lumpur
          </span>
        </div>
        <button
          type="button"
          onClick={onNavigateToCatalog}
          className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 hover:underline cursor-pointer"
        >
          <span>Pilih Produk di Katalog ➔</span>
        </button>
      </div>

      {/* Team Schedule Management & Push Trigger Modal */}
      <TeamScheduleModal
        isOpen={isTeamModalOpen}
        initialTab={teamModalInitialTab}
        onClose={() => {
          setIsTeamModalOpen(false);
          setEditingSchedule(null);
        }}
        onScheduleUpdated={() => {
          loadSchedules();
        }}
        existingSchedule={editingSchedule}
      />

      {/* Customer Push Notification Preferences Modal */}
      <NotificationModal
        isOpen={isNotificationModalOpen}
        onClose={() => {
          setIsNotificationModalOpen(false);
          setNotifPermission(getNotificationPermission());
          if (isPushNotificationSupported()) {
            getExistingPushSubscription().then((sub) => {
              setIsPushSubscribed(Boolean(sub));
            });
          }
        }}
      />

      {/* Dynamic Area & Agent Slot Booking Modal */}
      <SlotBookingModal
        isOpen={isSlotBookingOpen}
        onClose={() => setIsSlotBookingOpen(false)}
        title="Tempah Slot Kawasan Anda"
        subtitle="Pilih tarikh rancangan, kawasan, dan agen bertugas secara terus."
      />

      {/* Compact WhatsApp Team Member Picker Modal */}
      {whatsappPicker && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs animate-fade-in"
          onClick={() => setWhatsappPicker(null)}
        >
          <div
            className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-base tracking-tight">
                  Pilih Ahli untuk WhatsApp
                </h3>
                <p className="text-xs text-emerald-100 truncate mt-0.5">
                  {whatsappPicker.item.date}
                  {whatsappPicker.resolvedTeamName ? ` • ${whatsappPicker.resolvedTeamName}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappPicker(null)}
                className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
                aria-label="Tutup pilihan WhatsApp"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed">
                <span className="block text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1">
                  Laluan Jadual Dipilih
                </span>
                <span className="font-semibold text-slate-900">
                  {whatsappPicker.item.locations || "Kawasan Perkhidmatan"}
                </span>
              </div>

              <div className="space-y-2">
                {whatsappPicker.agents.map((agent) => {
                  const agentDisplay =
                    agent.name === agent.name.toUpperCase() && agent.name.length > 1
                      ? agent.name.charAt(0).toUpperCase() + agent.name.slice(1).toLowerCase()
                      : agent.name;
                  const waHref = generateScheduleWhatsAppUrl({
                    agentPhone: agent.phone,
                    agentName: agentDisplay,
                    teamName: whatsappPicker.resolvedTeamName || agentDisplay,
                    date: whatsappPicker.item.date,
                    locations: whatsappPicker.item.locations,
                  });

                  return (
                    <a
                      key={`picker-${whatsappPicker.item.id}-${agent.id}-${agent.phone}`}
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setWhatsappPicker(null)}
                      className="w-full p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 group flex items-center justify-between gap-3 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 group-hover:bg-white text-white group-hover:text-emerald-700 flex items-center justify-center shrink-0 transition-colors">
                          <MessageCircle className="w-4 h-4 fill-current" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 group-hover:text-white">
                            {`WhatsApp ${agentDisplay}`}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 group-hover:text-emerald-100">
                            +{agent.phone}
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-emerald-700 group-hover:text-white shrink-0" />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
