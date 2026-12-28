import React, { useState, useEffect } from "react";
import {
  X,
  Bell,
  BellRing,
  BellOff,
  CheckCircle2,
  AlertCircle,
  Send,
  Smartphone,
  ShieldCheck,
  Sparkles,
  Volume2,
  ChevronDown,
  ChevronUp,
  Wifi,
  WifiOff,
  Share,
  Settings,
  RefreshCw
} from "lucide-react";
import {
  isPushNotificationSupported,
  getNotificationPermission,
  getExistingPushSubscription,
  subscribeUserToPush,
  unsubscribeUserFromPush,
  sendTestPushNotification,
  getPushDiagnostics,
  PushDiagnostics
} from "../utils/pushNotifications";
import {
  getNotiSolatEnabled,
  setNotiSolatEnabled,
  getNotiSolatStatusSummary,
  syncNotiSolatData,
  triggerTestPrayerNotification,
  NotiSolatStatusSummary
} from "../utils/notiSolat";

interface NotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationModal: React.FC<NotificationModalProps> = ({
  isOpen,
  onClose
}) => {
  const [isSupported, setIsSupported] = useState<boolean>(true);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [solatTesting, setSolatTesting] = useState<boolean>(false);
  const [solatSyncing, setSolatSyncing] = useState<boolean>(false);
  const [notiSolatEnabled, setNotiSolatEnabledState] = useState<boolean>(() => getNotiSolatEnabled());
  const [solatSummary, setSolatSummary] = useState<NotiSolatStatusSummary>(() => getNotiSolatStatusSummary());
  const [diagnostics, setDiagnostics] = useState<PushDiagnostics | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);

  const refreshState = async () => {
    const supported = isPushNotificationSupported();
    setIsSupported(supported);
    setPermission(getNotificationPermission());
    setNotiSolatEnabledState(getNotiSolatEnabled());
    setSolatSummary(getNotiSolatStatusSummary());

    if (supported) {
      getExistingPushSubscription().then((sub) => {
        setIsSubscribed(Boolean(sub));
      });
    }
    getPushDiagnostics()
      .then((diag) => setDiagnostics(diag))
      .catch(() => {});
  };

  useEffect(() => {
    if (isOpen) {
      refreshState();
      setShowDiagnostics(false);
      setMessage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubscribe = async () => {
    setLoading(true);
    setMessage(null);

    try {
      const result = await subscribeUserToPush();
      setPermission(getNotificationPermission());

      if (result.success) {
        setIsSubscribed(true);
        setMessage({
          text: result.message || "Notifikasi berjaya diaktifkan! Anda akan menerima jadual pergerakan terus ke telefon anda.",
          type: "success"
        });
      } else {
        setMessage({
          text: result.error || "Gagal mengaktifkan notifikasi.",
          type: "error"
        });
      }
    } catch (err: any) {
      setMessage({
        text: err?.message || "Ralat tidak dijangka berlaku.",
        type: "error"
      });
    } finally {
      setLoading(false);
      getPushDiagnostics().then(setDiagnostics).catch(() => {});
    }
  };

  const handleUnsubscribe = async () => {
    setLoading(true);
    try {
      const success = await unsubscribeUserFromPush();
      if (success) {
        setIsSubscribed(false);
        setMessage({
          text: "Notifikasi telah dinyahaktifkan.",
          type: "info"
        });
      }
    } catch (err: any) {
      setMessage({
        text: err?.message || "Gagal menyahaktifkan notifikasi.",
        type: "error"
      });
    } finally {
      setLoading(false);
      getPushDiagnostics().then(setDiagnostics).catch(() => {});
    }
  };

  const handleTestNotification = async () => {
    setLoading(true);
    try {
      const result = await sendTestPushNotification();
      setMessage({
        text: result.message,
        type: result.success ? "success" : "error"
      });
    } catch (err: any) {
      setMessage({
        text: err?.message || "Gagal menghantar notifikasi ujian.",
        type: "error"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSolat = () => {
    const next = !notiSolatEnabled;
    setNotiSolatEnabled(next);
    setNotiSolatEnabledState(next);
    setSolatSummary(getNotiSolatStatusSummary());
    setMessage({
      text: next
        ? "Notifikasi promosi berkala (sokongan offline) diaktifkan."
        : "Notifikasi promosi berkala dimatikan.",
      type: "info"
    });
  };

  const handleSyncSolat = async () => {
    setSolatSyncing(true);
    try {
      await syncNotiSolatData(true);
      setSolatSummary(getNotiSolatStatusSummary());
      setMessage({
        text: "Data mesej promosi NotiSolat berjaya dikemaskini dan disimpan untuk kegunaan offline.",
        type: "success"
      });
    } catch {
      setMessage({
        text: "Menggunakan data mesej NotiSolat yang tersimpan secara offline.",
        type: "info"
      });
    } finally {
      setSolatSyncing(false);
    }
  };

  const handleTestSolatNotification = async () => {
    setSolatTesting(true);
    try {
      const res = await triggerTestPrayerNotification();
      setPermission(getNotificationPermission());
      setSolatSummary(getNotiSolatStatusSummary());
      setMessage({
        text: res.message,
        type: res.success ? "success" : "error"
      });
    } catch (err: any) {
      setMessage({
        text: err?.message || "Gagal menguji notifikasi solat.",
        type: "error"
      });
    } finally {
      setSolatTesting(false);
      getPushDiagnostics().then(setDiagnostics).catch(() => {});
    }
  };

  const showIosGuide = Boolean(diagnostics?.isIOS && !diagnostics?.isStandalone);
  const isDenied = permission === "denied";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-fadeIn">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 bg-white rounded-2xl w-full max-w-md my-4 max-h-[calc(100dvh-2rem)] flex flex-col shadow-[0_16px_48px_rgba(11,61,145,0.18)] border border-[#3BA7F2]/25 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white px-4 py-3.5 relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 p-2 text-white/80 hover:text-white hover:bg-white/15 rounded-xl transition-colors cursor-pointer active:scale-[0.98]"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 pr-9">
            <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center text-[#7FE7D6] border border-[#7FE7D6]/40 shrink-0">
              <BellRing className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 text-[#E8F6FF] border border-[#7FE7D6]/40 uppercase tracking-wider mb-1">
                <Sparkles className="w-3 h-3 text-[#7FE7D6]" />
                FCM Web Push
              </div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                Notifikasi &amp; Promosi
              </h2>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="px-4 py-3.5 space-y-3 overflow-y-auto overscroll-contain bg-[#E8F6FF]/40 flex-1 min-h-0">
          {/* iOS Safari Add to Home Screen Guide */}
          {showIosGuide && (
            <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-2xl text-xs text-sky-900 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-sky-950">
                <Share className="w-4 h-4 text-sky-600 shrink-0" />
                <span>Panduan iPhone / iPad (iOS Safari)</span>
              </div>
              <p className="text-[11px] text-sky-800 leading-relaxed">
                Untuk menerima notifikasi push pada iOS, buka halaman ini di <strong>Safari</strong>, tekan butang <strong>Share (Kongsi)</strong> di bahagian bawah, dan pilih <strong>&ldquo;Add to Home Screen&rdquo;</strong>. Buka aplikasi daripada ikon Skrin Utama untuk aktifkan notifikasi.
              </p>
            </div>
          )}

          {/* Permission Denied Recovery Guide */}
          {isDenied && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-950">
                <Settings className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Kebenaran Notifikasi Disekat Pelayar</span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-rose-800 leading-relaxed">
                <li>Tekan ikon <strong>Kunci / Tetapan</strong> di sebelah alamat laman web pelayar anda.</li>
                <li>Tukar tetapan <strong>Notifications (Notifikasi)</strong> daripada <em>Block</em> kepada <strong>Allow (Benarkan)</strong>.</li>
                <li>Muat semula aplikasi ini dan tekan semula butang aktifkan notifikasi.</li>
              </ol>
              <div className="flex items-center gap-1.5 text-[11px] text-rose-700 pt-1 border-t border-rose-200/70">
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>Pastikan mod senyap / <strong>Do Not Disturb</strong> telefon dimatikan supaya bunyi notifikasi kedengaran.</span>
              </div>
            </div>
          )}

          {!isSupported ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-[13px] text-amber-800 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Pelayar Tidak Menyokong Web Push</span>
              </div>
              <p>
                Pelayar ini tidak menyokong Web Push API secara natif. Sila buka aplikasi FrozenBergerak dalam Google Chrome (Android/Desktop) atau Safari (iOS 16.4+ selepas Add to Home Screen).
              </p>
            </div>
          ) : (
            <>
              {/* Feature Highlights */}
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Terima pemberitahuan segera berbunyi setiap kali pasukan <strong className="text-slate-900">FrozenBergerak</strong> bergerak atau mengemaskini jadual laluan.
                </p>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5 text-xs text-slate-700">
                  <div className="flex items-center gap-2 text-slate-900 font-bold">
                    <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Diterima Walaupun Aplikasi Ditutup</span>
                  </div>
                  <p className="text-slate-500 text-[11px] pl-6">
                    Operasi latar belakang melalui Firebase Cloud Messaging (FCM) dengan nada notifikasi standard.
                  </p>
                  <div className="flex items-center gap-2 text-slate-900 font-bold pt-0.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Terus Buka Halaman Jadual</span>
                  </div>
                  <p className="text-slate-500 text-[11px] pl-6">
                    Tekan mana-mana notifikasi untuk terus dibawa ke senarai jadual terkini.
                  </p>
                </div>
              </div>

              {/* Status Indicator */}
              <div className="p-3 bg-slate-100 rounded-2xl flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-600">Status Notifikasi Push:</span>
                {isSubscribed ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Aktif &amp; Berdaftar
                  </span>
                ) : isDenied ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-100 text-rose-800 rounded-full font-bold">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                    Disekat Pelayar
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-200 text-slate-700 rounded-full">
                    <BellOff className="w-3.5 h-3.5 text-slate-500" />
                    Belum Dibenarkan
                  </span>
                )}
              </div>

              {/* Message Banner */}
              {message && (
                <div className={`p-3 rounded-2xl text-xs flex items-center gap-2.5 font-medium ${
                  message.type === "success"
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                    : message.type === "error"
                    ? "bg-rose-50 border border-rose-200 text-rose-800"
                    : "bg-blue-50 border border-blue-200 text-blue-800"
                }`}>
                  {message.type === "success" && <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />}
                  {message.type === "error" && <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />}
                  {message.type === "info" && <Bell className="w-4 h-4 flex-shrink-0 text-blue-600" />}
                  <span>{message.text}</span>
                </div>
              )}

              {/* Push Action Buttons */}
              <div className="space-y-2">
                {!isSubscribed ? (
                  <button
                    type="button"
                    onClick={handleSubscribe}
                    disabled={loading}
                    className="w-full py-3 px-4 bg-[#0B3D91] hover:bg-[#093278] text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                  >
                    <Bell className="w-4 h-4" />
                    <span>{loading ? "Sedang Memproses..." : "Aktifkan Push Notification Sekarang"}</span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleTestNotification}
                      disabled={loading}
                      className="w-full py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{loading ? "Menghantar..." : "Hantar Notifikasi Ujian Jadual"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleUnsubscribe}
                      disabled={loading}
                      className="w-full py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <BellOff className="w-3.5 h-3.5 text-slate-500" />
                      <span>Nyahaktifkan Notifikasi Jadual</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Periodic Promo Trigger Section (Uses NotiSolat sheet + offline fallback behind the scenes) */}
              <div className="px-4 py-3.5 bg-white border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/30 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-[#3BA7F2]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#0B3D91] flex items-center gap-1.5 flex-wrap">
                        <span>Notifikasi Promosi Berkala</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/30">
                          Offline Sedia
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Hantar info &amp; iklan FrozenBergerak secara automatik mengikut jadual latar belakang.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleSolat}
                    className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 ${
                      notiSolatEnabled
                        ? "bg-[#0B3D91] text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {notiSolatEnabled ? "Aktif" : "Mati"}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestSolatNotification}
                    disabled={solatTesting}
                    className="flex-1 py-2.5 px-3 bg-[#3BA7F2] hover:bg-[#0B3D91] text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>{solatTesting ? "Menguji..." : "Uji Notifikasi Promosi"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncSolat}
                    disabled={solatSyncing}
                    title="Kemas kini variasi mesej promosi dari Google Sheet"
                    className="py-2.5 px-3 bg-white hover:bg-[#E8F6FF] text-[#0B3D91] border border-slate-200 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98]"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${solatSyncing ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

              {/* Subtle Collapsible Diagnostics Panel (collapsed by default) */}
              <div className="border border-slate-200/80 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  aria-expanded={showDiagnostics}
                  onClick={() => setShowDiagnostics((prev) => !prev)}
                  className="w-full px-3.5 py-2 bg-slate-50/70 hover:bg-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-500 transition-colors cursor-pointer"
                >
                  <span>Diagnostik Notifikasi &amp; Peranti</span>
                  {showDiagnostics ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>

                {showDiagnostics && diagnostics && (
                  <div className="p-3.5 bg-white space-y-2 text-[11px] text-slate-600 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <span>Kebenaran Pelayar:</span>
                      <span className="font-bold text-slate-900 uppercase">{diagnostics.permission}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Service Worker Utama:</span>
                      <span className={`font-bold ${diagnostics.primarySwActive ? "text-emerald-700" : "text-amber-700"}`}>
                        {diagnostics.primarySwActive ? "Aktif (/)" : "Belum Aktif"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Service Worker FCM:</span>
                      <span className={`font-bold ${diagnostics.fcmSwActive ? "text-emerald-700" : "text-amber-700"}`}>
                        {diagnostics.fcmSwActive ? "Aktif" : "Belum Didaftar"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Token FCM Peranti:</span>
                      <span className={`font-bold ${diagnostics.hasFcmToken ? "text-emerald-700" : "text-slate-600"}`}>
                        {diagnostics.hasFcmToken ? `Aktif (${diagnostics.fcmTokenPreview})` : "Tiada Token"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Konfigurasi VAPID / Server:</span>
                      <span className={`font-bold ${diagnostics.vapidKeyConfigured || diagnostics.serverFcmConfigured ? "text-emerald-700" : "text-amber-700"}`}>
                        {diagnostics.serverFcmConfigured ? "FCM Server Sedia" : diagnostics.vapidKeyConfigured ? "VAPID Sedia" : "Standard"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Sambungan Internet:</span>
                      <span className={`inline-flex items-center gap-1 font-bold ${diagnostics.isOnline ? "text-emerald-700" : "text-amber-700"}`}>
                        {diagnostics.isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                        {diagnostics.isOnline ? "Online" : "Offline"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Sumber NotiSolat:</span>
                      <span className="font-bold text-slate-800">
                        {solatSummary.variationsSource === "google_sheets"
                          ? `Sheet Disimpan (${solatSummary.activeRowCount} baris)`
                          : "Sandaran Tempatan (25 variasi)"}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

