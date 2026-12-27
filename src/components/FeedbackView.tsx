import React, { useState } from "react";
import { 
  MessageSquareHeart, 
  Mail, 
  Send, 
  MessageSquareQuote, 
  Clock, 
  ShieldCheck, 
  CheckCircle2,
  ThumbsUp,
  AlertTriangle,
  Lightbulb,
  Phone
} from "lucide-react";
import { StoreConfig } from "../types";
import { AGENT_CONTACTS } from "../data/deliveryAgents";

interface FeedbackViewProps {
  storeConfig: StoreConfig | null;
  onNavigateToCatalog: () => void;
}

export const FeedbackView: React.FC<FeedbackViewProps> = ({
  storeConfig: _storeConfig,
  onNavigateToCatalog: _onNavigateToCatalog,
}) => {
  const managementPhone = AGENT_CONTACTS.NAZIHAH.phone.replace(/[^0-9]/g, "") || "60132036230";

  const [feedbackType, setFeedbackType] = useState<"cadangan" | "aduan" | "pujian" | "lain">("cadangan");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [message, setMessage] = useState<string>("");

  const handleSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const typeLabel = 
      feedbackType === "cadangan" ? "Cadangan Produk / Servis" :
      feedbackType === "aduan" ? "Aduan Kualiti / Penghantaran" :
      feedbackType === "pujian" ? "Pujian & Maklum Balas Positif" : "Maklum Balas Am";

    const subject = encodeURIComponent(`[${typeLabel}] Maklum Balas Pelanggan - ${customerName || "Pelanggan"}`);
    const body = encodeURIComponent(
      `Salam Pengurusan FrozenBergerak,\n\nJenis Maklum Balas: ${typeLabel}\nNama Pelanggan: ${customerName || "Tiada"}\nNo. Telefon: ${customerPhone || "Tiada"}\n\nKandungan Maklum Balas / Aduan / Cadangan:\n${message}\n\nTerima kasih.`
    );

    window.location.href = `mailto:frozenbergerak20@gmail.com?subject=${subject}&body=${body}`;
  };

  const buildManagementWhatsappUrl = (): string => {
    const typeLabel =
      feedbackType === "cadangan" ? "💡 Cadangan" :
      feedbackType === "aduan" ? "⚠️ Aduan" :
      feedbackType === "pujian" ? "👍 Pujian" : "💬 Maklum Balas";

    const trimmedMsg = message.trim();
    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();

    const lines: string[] = [
      "Salam pihak pengurusan FrozenBergerak,",
      "",
      `*${typeLabel} Pelanggan:*`
    ];

    if (trimmedName) {
      lines.push(`Nama: ${trimmedName}`);
    }
    if (trimmedPhone) {
      lines.push(`No. Tel: ${trimmedPhone}`);
    }

    lines.push("");
    lines.push(
      trimmedMsg ||
        "Saya ingin berkongsi aduan / cadangan berkaitan perkhidmatan FrozenBergerak."
    );

    return `https://wa.me/${managementPhone}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  return (
    <div id="feedback-view-container" className="max-w-4xl mx-auto space-y-6 pb-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white rounded-3xl p-6 sm:p-8 shadow-[0_8px_24px_rgba(11,61,145,0.16)] border border-[#3BA7F2]/30 relative overflow-hidden">
        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 bg-white/15 border border-[#7FE7D6]/50 px-3 py-1 rounded-full text-xs font-bold text-[#E8F6FF]">
            <MessageSquareHeart className="w-3.5 h-3.5 text-[#7FE7D6]" />
            <span>Suara &amp; Kepuasan Anda Keutamaan Kami</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Aduan &amp; Cadangan
          </h1>
          <p className="text-xs sm:text-sm text-[#E8F6FF]/95 max-w-xl leading-relaxed">
            Kongsi pandangan, cadangan produk baharu, atau sebarang masalah perkhidmatan agar kami dapat terus memberikan mutu terbaik untuk anda.
          </p>
        </div>
      </div>

      {/* Main Feedback Form Container */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#3BA7F2]/25 shadow-[0_4px_16px_rgba(11,61,145,0.06)] space-y-6">
        <div className="flex items-center justify-between border-b border-[#E8F6FF] pb-4">
          <div>
            <h2 className="font-bold text-[#0B3D91] text-lg tracking-tight">
              Borang Maklum Balas Rasmi
            </h2>
            <span className="text-xs text-slate-500">
              Dihantar terus ke emel rasmi <strong className="text-[#0B3D91] font-mono">frozenbergerak20@gmail.com</strong>
            </span>
          </div>
        </div>

        {/* Feedback Type Selector Buttons */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700">
            Pilih Kategori Maklum Balas:
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setFeedbackType("cadangan")}
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                feedbackType === "cadangan"
                  ? "bg-[#0B3D91] text-white border-[#0B3D91] shadow-xs"
                  : "bg-[#E8F6FF]/50 text-[#0B3D91] border-[#3BA7F2]/25 hover:bg-[#E8F6FF]"
              }`}
            >
              <Lightbulb className="w-4 h-4" />
              <span>Cadangan Produk</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedbackType("aduan")}
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                feedbackType === "aduan"
                  ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                  : "bg-[#E8F6FF]/50 text-[#0B3D91] border-[#3BA7F2]/25 hover:bg-[#E8F6FF]"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Aduan / Masalah</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedbackType("pujian")}
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                feedbackType === "pujian"
                  ? "bg-[#3BA7F2] text-white border-[#3BA7F2] shadow-xs"
                  : "bg-[#E8F6FF]/50 text-[#0B3D91] border-[#3BA7F2]/25 hover:bg-[#E8F6FF]"
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
              <span>Pujian &amp; Servis</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedbackType("lain")}
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                feedbackType === "lain"
                  ? "bg-[#0B3D91] text-white border-[#0B3D91] shadow-xs"
                  : "bg-[#E8F6FF]/50 text-[#0B3D91] border-[#3BA7F2]/25 hover:bg-[#E8F6FF]"
              }`}
            >
              <MessageSquareQuote className="w-4 h-4" />
              <span>Lain-lain</span>
            </button>
          </div>
        </div>

        {/* Form Fields */}
        <form onSubmit={handleSendEmail} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#0B3D91]">
                Nama Anda (Pilihan):
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="cth: Puan Siti / Encik Rahman"
                className="w-full px-3.5 py-2.5 bg-[#E8F6FF]/40 border border-[#3BA7F2]/25 rounded-xl text-xs font-semibold text-[#0F2744] focus:bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 outline-none transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#0B3D91]">
                No. Telefon / WhatsApp (Pilihan):
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="cth: 012-3456789"
                className="w-full px-3.5 py-2.5 bg-[#E8F6FF]/40 border border-[#3BA7F2]/25 rounded-xl text-xs font-semibold text-[#0F2744] focus:bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#0B3D91]">
              Kandungan Maklum Balas / Aduan / Cadangan: <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tuliskan cadangan produk baharu yang anda ingin kami bawa, lokasi laluan yang dicadangkan, atau sebarang perkara yang boleh kami perbaiki..."
              className="w-full px-3.5 py-2.5 bg-[#E8F6FF]/40 border border-[#3BA7F2]/25 rounded-xl text-xs font-semibold text-[#0F2744] focus:bg-white focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 outline-none leading-relaxed transition-all"
            />
          </div>

          {/* Action buttons */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              className="flex-1 py-3.5 px-4 bg-[#0B3D91] hover:bg-[#093278] active:scale-[0.98] text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
            >
              <Mail className="w-4 h-4 text-[#7FE7D6]" />
              <span>Hantar Melalui Emel Rasmi</span>
            </button>

            <a
              id="feedback-whatsapp-management-btn"
              href={buildManagementWhatsappUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-3.5 px-4 bg-[#3BA7F2] hover:bg-[#2393e0] active:scale-[0.98] text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              <span>Hantar Terus ke WhatsApp Pengurusan</span>
            </a>
          </div>
        </form>

        {/* Contact Info Footer */}
        <div className="p-4 bg-[#E8F6FF]/75 border border-[#3BA7F2]/25 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#0B3D91]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#3BA7F2] flex-shrink-0" />
            <span>Setiap maklum balas diteliti secara peribadi oleh pihak pengurusan FrozenBergerak.</span>
          </div>
          <span className="text-[11px] font-bold text-[#0B3D91] bg-white border border-[#7FE7D6] px-2.5 py-1 rounded-full shrink-0">
            Waktu Maklum Balas: 8:00 PG - 10:00 MLM
          </span>
        </div>
      </div>
    </div>
  );
};
