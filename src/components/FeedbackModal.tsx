import React, { useState } from "react";
import { X, MessageSquareHeart, Mail, ShieldCheck } from "lucide-react";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  whatsappNumber: string;
  feedbackFormUrl?: string;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [feedbackText, setFeedbackText] = useState("");

  if (!isOpen) return null;

  const handleSendEmail = () => {
    const subject = encodeURIComponent("Aduan / Cadangan FrozenBergerak");
    const body = encodeURIComponent(
      `Salam FrozenBergerak,\n\nSaya ingin mengemukakan maklum balas berikut:\n\n${feedbackText || "(Sila tulis aduan atau cadangan anda di sini)"}\n`
    );
    window.location.href = `mailto:frozenbergerak20@gmail.com?subject=${subject}&body=${body}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-fadeIn">
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative bg-white w-full max-w-lg my-4 max-h-[calc(100dvh-2rem)] rounded-2xl overflow-hidden shadow-[0_16px_48px_rgba(11,61,145,0.18)] z-10 border border-[#3BA7F2]/25 flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-[#7FE7D6]/40 text-[#7FE7D6] flex items-center justify-center shrink-0">
              <MessageSquareHeart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-white text-base sm:text-lg tracking-tight leading-tight">
                Aduan / Cadangan
              </h3>
              <p className="text-[13px] text-[#E8F6FF]/90 mt-0.5 leading-snug">
                Pihak pengurusan FrozenBergerak sedia mendengar maklum balas anda.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="text-white/80 hover:text-white hover:bg-white/15 rounded-xl p-2 transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Info */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-3 bg-[#E8F6FF]/45 text-sm text-slate-600 leading-relaxed">
          <div className="px-4 py-3.5 bg-[#E8F6FF]/75 border border-[#3BA7F2]/30 rounded-2xl space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-[#0B3D91] text-xs uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-[#3BA7F2] shrink-0" />
              <span>Komitmen Kualiti FrozenBergerak</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Kami sentiasa mengalu-alukan sebarang pandangan, cadangan produk baharu, atau aduan kualiti &amp; perkhidmatan untuk penambahbaikan berterusan.
            </p>
          </div>

          <div className="px-4 py-3.5 bg-white border border-slate-200 rounded-2xl space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="feedback-input" className="block text-[13px] font-bold text-[#0B3D91]">
                Tulis Maklum Balas / Cadangan Anda:
              </label>
              <textarea
                id="feedback-input"
                rows={4}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Tuliskan cadangan produk baharu, aduan kualiti atau maklum balas anda..."
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 transition-all outline-none resize-none"
              />
            </div>

            <div className="text-xs text-slate-500 flex items-center gap-1.5 pt-1 border-t border-slate-100">
              <Mail className="w-3.5 h-3.5 text-[#3BA7F2] shrink-0" />
              <span>Email Penerima: <strong className="text-[#0B3D91]">frozenbergerak20@gmail.com</strong></span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="px-4 py-3.5 bg-white border-t border-[#3BA7F2]/20 flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="py-3 px-4 bg-white border border-slate-200 hover:bg-[#E8F6FF] text-[#0B3D91] rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer active:scale-[0.98] shrink-0"
          >
            Batal
          </button>

          <button
            type="button"
            onClick={handleSendEmail}
            className="flex-1 py-3 px-4 bg-[#0B3D91] hover:bg-[#093278] active:scale-[0.98] text-white rounded-xl font-bold text-xs sm:text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Mail className="w-4 h-4 text-[#7FE7D6] shrink-0" />
            <span>Buka Email &amp; Hantar Maklum Balas</span>
          </button>
        </div>
      </div>
    </div>
  );
};
