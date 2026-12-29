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
  const [activeScheduleIdx, setActiveScheduleIdx] = useState<number>(0);

  const scrollToScheduleIndex = (idx: number) => {
    const el = scheduleScrollRef.current;
    if (!el) return;
    const cards = Array.from(el.children) as HTMLElement[];
    const clampedIdx = Math.max(0, Math.min(idx, cards.length - 1));
    const targetCard = cards[clampedIdx];
    if (!targetCard) return;
    const targetLeft = targetCard.offsetLeft - (el.clientWidth - targetCard.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
    setActiveScheduleIdx(clampedIdx);
  };

  const handleScheduleScroll = () => {
    const el = scheduleScrollRef.current;
    if (!el || el.children.length === 0) return;
    const cards = Array.from(el.children) as HTMLElement[];
    const viewportCenter = el.scrollLeft + el.clientWidth / 2;
    let closestIdx = 0;
    let minDist = Number.POSITIVE_INFINITY;
    cards.forEach((card, i) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(cardCenter - viewportCenter);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = i;
      }
    });
    if (closestIdx !== activeScheduleIdx) {
      setActiveScheduleIdx(closestIdx);
    }
  };

  const scrollSchedulesBy = (direction: "left" | "right") => {
    const nextIdx = direction === "right" ? activeScheduleIdx + 1 : activeScheduleIdx - 1;
    scrollToScheduleIndex(nextIdx);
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

  useEffect(() => {
    if (activeScheduleIdx >= displayedSchedules.length && displayedSchedules.length > 0) {
      setActiveScheduleIdx(0);
    }
  }, [displayedSchedules.length, activeScheduleIdx]);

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
      <div className="bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_6px_18px_rgba(11,61,145,0.14)] border border-[#3BA7F2]/30 relative overflow-hidden">
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0">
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
            className="px-3.5 py-2 bg-white hover:bg-[#E8F6FF] text-[#0B3D91] font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm border border-white/60 transition-all active:scale-[0.98] shrink-0 cursor-pointer"
            title="Akses khas Pasukan & Pentadbir"
          >
            <Lock className="w-3.5 h-3.5 text-[#3BA7F2] shrink-0" />
            <span>Akses Team</span>
          </button>
        </div>
      </div>

      {/* Compact Push Notification Card */}
      <div className={`px-4 py-3 rounded-2xl border transition-all ${
        isPushSubscribed 
          ? "bg-white border-[#7FE7D6] shadow-[0_2px_10px_rgba(11,61,145,0.05)]" 
          : "bg-[#E8F6FF]/85 border-[#3BA7F2]/25 shadow-[0_2px_10px_rgba(11,61,145,0.04)]"
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isPushSubscribed ? "bg-[#0B3D91] text-[#7FE7D6]" : "bg-[#0B3D91] text-white"
            }`}>
              {isPushSubscribed ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-xs sm:text-sm text-[#0B3D91]">
                  {isPushSubscribed ? "Notifikasi Telefon Aktif" : "Notifikasi Jadual Telefon"}
                </span>
                {isPushSubscribed && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#7FE7D6]/35 text-[#0B3D91] border border-[#7FE7D6]">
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
                  className="px-3 py-1.5 bg-[#0B3D91] hover:bg-[#093278] text-white text-xs font-bold rounded-xl shadow-2xs transition-all active:scale-[0.98] flex items-center gap-1.5 cursor-pointer"
                  title="Hantar notifikasi ujian ke telefon ini sekarang"
                >
                  <Send className="w-3.5 h-3.5 text-[#7FE7D6]" />
                  <span>{isTestingPush ? "Menguji..." : "Uji Notifikasi"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsNotificationModalOpen(true)}
                  className="px-3 py-1.5 bg-[#E8F6FF] hover:bg-[#3BA7F2]/20 text-[#0B3D91] border border-[#3BA7F2]/30 text-xs font-bold rounded-xl shadow-2xs transition-colors cursor-pointer active:scale-[0.98]"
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
                  className="px-3.5 py-2 bg-[#0B3D91] hover:bg-[#093278] text-white text-xs font-bold rounded-xl shadow-sm transition-all active:scale-[0.98] flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 text-[#7FE7D6]" />
                  <span>{isSubscribing ? "Mengaktifkan..." : "Aktifkan Notifikasi"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsNotificationModalOpen(true)}
                  className="px-3 py-2 bg-white hover:bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/30 text-xs font-bold rounded-xl shadow-2xs transition-colors cursor-pointer active:scale-[0.98]"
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

        <div className="px-3.5 py-2.5 rounded-xl bg-[#E8F6FF]/80 border border-[#3BA7F2]/25 flex items-start gap-2 text-xs text-[#0B3D91] font-medium leading-snug">
          <Clock className="w-3.5 h-3.5 text-[#3BA7F2] shrink-0 mt-0.5" />
          <span>Operasi 8 PG–9 MLM • Penghantaran bermula 11 PG ke atas (hantar awal: tempah sehari awal)</span>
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
          <div className="space-y-3">
            {displayedSchedules.length > 1 && (
              <div className="flex items-center justify-between gap-2">
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-full bg-[#E8F6FF] border border-[#3BA7F2]/25 overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="tablist"
                  aria-label="Pilih jadual"
                >
                  {displayedSchedules.map((sched, idx) => {
                    const isActive = idx === activeScheduleIdx;
                    return (
                      <button
                        key={`tab-${sched.id}`}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => scrollToScheduleIndex(idx)}
                        className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer active:scale-[0.98] ${
                          isActive
                            ? "bg-[#0B3D91] text-white shadow-2xs"
                            : "text-[#0B3D91]/75 hover:text-[#0B3D91] hover:bg-white/70"
                        }`}
                      >
                        {displayedSchedules.length <= 3 ? `Jadual ${idx + 1}` : `${idx + 1}`}
                      </button>
                    );
                  })}
                </div>

                <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollSchedulesBy("left")}
                    disabled={activeScheduleIdx <= 0}
                    aria-label="Jadual sebelumnya"
                    className="p-1.5 rounded-full bg-[#E8F6FF] hover:bg-[#3BA7F2]/20 text-[#0B3D91] border border-[#3BA7F2]/25 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer active:scale-[0.98]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollSchedulesBy("right")}
                    disabled={activeScheduleIdx >= displayedSchedules.length - 1}
                    aria-label="Jadual seterusnya"
                    className="p-1.5 rounded-full bg-[#E8F6FF] hover:bg-[#3BA7F2]/20 text-[#0B3D91] border border-[#3BA7F2]/25 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer active:scale-[0.98]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div
              ref={scheduleScrollRef}
              onScroll={handleScheduleScroll}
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
                        ? "bg-[#E8F6FF]/60 border-[#3BA7F2]/35"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="space-y-3.5">
                      {/* Row 1: Tarikh, Team (Clickable WhatsApp Picker) & Status Badge */}
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-1.5">
                            <CalendarDays className="w-4 h-4 text-[#3BA7F2] shrink-0" />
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
                              className="text-xs font-bold text-[#0B3D91] bg-white hover:bg-[#E8F6FF] hover:border-[#3BA7F2] px-2.5 py-1 rounded-xl border border-[#3BA7F2]/30 flex items-center gap-1.5 transition-all shadow-2xs active:scale-[0.98] cursor-pointer"
                            >
                              <Users className="w-3.5 h-3.5 text-[#3BA7F2] shrink-0" />
                              <span>{resolvedTeamName}</span>
                              <ChevronDown className="w-3.5 h-3.5 text-[#0B3D91] shrink-0" />
                            </button>
                          )}
                        </div>

                        {/* Status Badge */}
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          {isMoving && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/35 shadow-2xs">
                              <span className="relative flex h-2.5 w-2.5 shrink-0">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#7FE7D6] opacity-80" />
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#7FE7D6]" />
                              </span>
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
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#3BA7F2] hover:bg-[#0B3D91] active:scale-[0.98] text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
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
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#3BA7F2] hover:bg-[#0B3D91] active:scale-[0.98] text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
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

            {displayedSchedules.length > 1 && (
              <div
                className="flex items-center justify-center gap-1.5 pt-0.5"
                aria-label="Penunjuk jadual"
              >
                {displayedSchedules.map((sched, idx) => {
                  const isActive = idx === activeScheduleIdx;
                  return (
                    <button
                      key={`dot-${sched.id}`}
                      type="button"
                      onClick={() => scrollToScheduleIndex(idx)}
                      aria-label={`Lihat jadual ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        isActive
                          ? "w-6 bg-[#0B3D91] ring-2 ring-[#7FE7D6]/60"
                          : "w-1.5 bg-[#3BA7F2]/30 hover:bg-[#3BA7F2]/60"
                      }`}
                    />
                  );
                })}
              </div>
            )}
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
              Belum ada rekod pergerakan pasukan dikemaskini buat masa ini. Pasukan beroperasi setiap hari. Sila tekan butang di bawah untuk semak semula atau tempah slot kawasan anda.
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
            className="w-full py-3.5 px-4 bg-[#0B3D91] hover:bg-[#3BA7F2] active:scale-[0.98] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-[0_6px_16px_rgba(11,61,145,0.18)] cursor-pointer"
          >
            <MessageSquareQuote className="w-4 h-4 text-[#7FE7D6] shrink-0" />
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-fadeIn"
          onClick={() => setWhatsappPicker(null)}
        >
          <div
            className="bg-white w-full sm:max-w-sm sm:my-4 max-h-[calc(100dvh-2rem)] rounded-t-3xl sm:rounded-2xl shadow-[0_-8px_36px_rgba(11,61,145,0.2)] sm:shadow-[0_16px_48px_rgba(11,61,145,0.18)] border border-[#3BA7F2]/25 overflow-hidden flex flex-col animate-sheetUp"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile grab handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2]">
              <span className="w-10 h-1 rounded-full bg-white/40" />
            </div>
            <div className="bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white px-4 py-3.5 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-extrabold text-base tracking-tight">
                  Pilih Ahli untuk WhatsApp
                </h3>
                <p className="text-xs text-[#E8F6FF]/90 truncate mt-0.5">
                  {whatsappPicker.item.date}
                  {whatsappPicker.resolvedTeamName ? ` • ${whatsappPicker.resolvedTeamName}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappPicker(null)}
                className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
                aria-label="Tutup pilihan WhatsApp"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-3.5 space-y-3 bg-[#E8F6FF]/45 overflow-y-auto overscroll-contain">
              <div className="px-4 py-3.5 bg-white border border-slate-200 rounded-2xl text-xs text-slate-700 leading-relaxed">
                <span className="block text-[10px] font-bold uppercase text-[#0B3D91]/70 tracking-wider mb-1">
                  Laluan Jadual Dipilih
                </span>
                <span className="font-semibold text-[#0F2744]">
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
                      className="w-full p-3.5 rounded-2xl border border-[#3BA7F2]/25 bg-[#E8F6FF]/55 hover:bg-[#0B3D91] hover:text-white hover:border-[#0B3D91] group flex items-center justify-between gap-3 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0B3D91] group-hover:bg-white text-white group-hover:text-[#0B3D91] flex items-center justify-center shrink-0 transition-colors">
                          <MessageCircle className="w-4 h-4 fill-current" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#0F2744] group-hover:text-white">
                            {`WhatsApp ${agentDisplay}`}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 group-hover:text-[#E8F6FF]">
                            +{agent.phone}
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#0B3D91] group-hover:text-[#7FE7D6] shrink-0" />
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
