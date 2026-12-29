import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  CalendarDays,
  Truck,
  Store,
  User,
  Phone,
  MapPin,
  FileText,
  MessageCircle,
  Send,
  AlertCircle,
  Info
} from "lucide-react";
import { AgentContact, DeliveryArea } from "../types";
import { AreaAgentSelector } from "./AreaAgentSelector";
import { generateSlotBookingWhatsAppUrl } from "../utils/formatters";
import { formatIsoDateMalay, getLocalTodayIso } from "../utils/scheduleDateHelper";

interface SlotBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}

export const SlotBookingModal: React.FC<SlotBookingModalProps> = ({
  isOpen,
  onClose,
  title = "Tempah Slot Anda Sekarang",
  subtitle = "Rancang tarikh penghantaran pilihan anda & pilih agen kawasan bertugas."
}) => {
  const todayIso = getLocalTodayIso();
  const [plannedDate, setPlannedDate] = useState<string>(todayIso);
  const [selectedArea, setSelectedArea] = useState<DeliveryArea | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<AgentContact | null>(null);
  const [deliveryType, setDeliveryType] = useState<"penghantaran" | "ambil_sendiri">("penghantaran");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  useEffect(() => {
    if (isOpen) {
      setPlannedDate(getLocalTodayIso());
      // Explicitly reset agent & area to null so it NEVER defaults to Husna
      setSelectedArea(null);
      setSelectedAgent(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const canSubmit = Boolean(plannedDate && selectedArea && selectedAgent);

  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowIso = getLocalTodayIso(tomorrowDate);
  const isTodaySelected = plannedDate === todayIso;
  const isTomorrowSelected = plannedDate === tomorrowIso;

  const handleSetTomorrow = () => {
    setPlannedDate(tomorrowIso);
  };

  const handleWhatsAppBooking = () => {
    if (!selectedArea || !selectedAgent || !plannedDate) return;
    const url = generateSlotBookingWhatsAppUrl({
      agentPhone: selectedAgent.phone,
      agentName: selectedAgent.name,
      areaName: selectedArea.name,
      plannedDate,
      customerName,
      customerPhone,
      address,
      deliveryType,
      notes
    });
    window.open(url, "_blank");
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[990] flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="slot-booking-title"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full sm:max-w-lg my-4 bg-white rounded-2xl shadow-[0_16px_48px_rgba(11,61,145,0.18)] border border-[#3BA7F2]/25 flex flex-col max-h-[calc(100dvh-2rem)] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-0.5">
            <h3 id="slot-booking-title" className="text-base sm:text-lg font-extrabold leading-tight flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-[#7FE7D6] shrink-0" />
              <span>{title}</span>
            </h3>
            <p className="text-[13px] text-[#E8F6FF]/90 leading-snug">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup tempahan slot"
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-all cursor-pointer shrink-0 active:scale-[0.98]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-3 bg-[#E8F6FF]/45">
          {/* Operational Note Banner */}
          <div className="px-4 py-3.5 rounded-2xl bg-[#E8F6FF]/70 border border-[#3BA7F2]/30 text-[13px] text-slate-700 flex items-start gap-2.5 leading-relaxed">
            <Info className="w-4 h-4 text-[#0B3D91] shrink-0 mt-0.5" />
            <div>
              <strong className="flex items-center gap-1.5 font-bold text-[#0B3D91]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#7FE7D6] shrink-0" />
                <span>Nota Operasi Penghantaran:</span>
              </strong>
              <span>
                8:00 PG – 9:00 MLM (Penghantaran bermula 11:00 PG; permintaan hantar awal perlu ditempah sehari sebelumnya). Tiada servis self-pickup bebas. Pickup khas: Sebelum jam 11:00 pagi sahaja.
              </span>
            </div>
          </div>

          {/* 1. Tarikh Tempahan Pilihan */}
          <div className="bg-white px-4 py-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label htmlFor="slot-planned-date" className="text-sm font-bold text-[#0B3D91] flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-[#3BA7F2] shrink-0" />
                <span>1. Pilih Tarikh Rancangan Anda:</span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlannedDate(todayIso)}
                  className={`px-3 py-1.5 text-[13px] font-bold rounded-xl border transition-all cursor-pointer active:scale-[0.98] ${
                    isTodaySelected
                      ? "bg-[#0B3D91] text-white border-[#0B3D91] shadow-2xs"
                      : "bg-[#E8F6FF] hover:bg-[#3BA7F2]/20 text-[#0B3D91] border-[#3BA7F2]/30"
                  }`}
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={handleSetTomorrow}
                  className={`px-3 py-1.5 text-[13px] font-bold rounded-xl border transition-all cursor-pointer active:scale-[0.98] ${
                    isTomorrowSelected
                      ? "bg-[#0B3D91] text-white border-[#0B3D91] shadow-2xs"
                      : "bg-[#E8F6FF] hover:bg-[#3BA7F2]/20 text-[#0B3D91] border-[#3BA7F2]/30"
                  }`}
                >
                  Esok
                </button>
              </div>
            </div>

            <input
              id="slot-planned-date"
              type="date"
              min={todayIso}
              value={plannedDate}
              onChange={(e) => setPlannedDate(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm sm:text-base font-bold text-[#0B3D91] focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 outline-none transition-all"
            />
            {plannedDate && (
              <div className="text-[13px] font-semibold text-[#0B3D91] bg-[#E8F6FF]/75 px-3.5 py-2 rounded-xl border border-[#3BA7F2]/25 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#7FE7D6] shrink-0" />
                <span>
                  Tarikh dipilih: <strong>{formatIsoDateMalay(plannedDate)}</strong>
                </span>
              </div>
            )}
          </div>

          {/* 2. Kawasan & Pemilihan Agen Manual */}
          <AreaAgentSelector
            selectedArea={selectedArea}
            selectedAgent={selectedAgent}
            onSelectArea={(area) => {
              setSelectedArea(area);
              // Clear agent so customer must manually choose
              setSelectedAgent(null);
            }}
            onSelectAgent={(agent) => setSelectedAgent(agent)}
            label="2. Pilih Kawasan & Agen Bertugas (Manual)"
            showRequiredBadge={true}
            idPrefix="slot-booking"
          />

          {/* 3. Kaedah & Maklumat Ringkas */}
          <div className="bg-white px-4 py-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <label className="block text-sm font-bold text-[#0B3D91]">
              3. Kaedah &amp; Maklumat Pelanggan (Pilihan):
            </label>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#E8F6FF] border border-[#3BA7F2]/25 rounded-xl">
              <button
                type="button"
                onClick={() => setDeliveryType("penghantaran")}
                className={`py-2.5 px-3 rounded-xl text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                  deliveryType === "penghantaran"
                    ? "bg-[#0B3D91] text-white shadow-sm"
                    : "bg-transparent text-[#0B3D91] hover:bg-white/70"
                }`}
              >
                <Truck className="w-4 h-4 shrink-0" />
                <span>Delivery ke Rumah</span>
              </button>
              <button
                type="button"
                onClick={() => setDeliveryType("ambil_sendiri")}
                className={`py-2.5 px-3 rounded-xl text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                  deliveryType === "ambil_sendiri"
                    ? "bg-[#0B3D91] text-white shadow-sm"
                    : "bg-transparent text-[#0B3D91] hover:bg-white/70"
                }`}
              >
                <Store className="w-4 h-4 shrink-0" />
                <span>Pickup &lt; 11 PG</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-bold text-[#0B3D91] mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#3BA7F2]" />
                  <span>Nama Anda:</span>
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="cth. Pn. Aisyah"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-[13px] font-bold text-[#0B3D91] mb-1.5 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#3BA7F2]" />
                  <span>No. Telefon:</span>
                </label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="cth. 012-3456789"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 outline-none transition-all"
                />
              </div>
            </div>

            {deliveryType === "penghantaran" && (
              <div>
                <label className="block text-[13px] font-bold text-[#0B3D91] mb-1.5 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#3BA7F2]" />
                  <span>Alamat / Taman:</span>
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="cth. Taman Desa Cempaka, Nilai"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 outline-none transition-all"
                />
              </div>
            )}

            <div>
              <label className="block text-[13px] font-bold text-[#0B3D91] mb-1.5 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#3BA7F2]" />
                <span>Catatan Produk / Anggaran Awal:</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="cth. Nak booking slot hari Sabtu pagi"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 outline-none transition-all"
              />
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-4 py-3.5 bg-white border-t border-[#3BA7F2]/20 space-y-2.5 shrink-0">
          {!canSubmit && (
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0B3D91] bg-[#E8F6FF]/60 border border-[#3BA7F2]/30 rounded-xl px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 text-[#0B3D91] shrink-0" />
              <span>
                {!selectedArea
                  ? "Sila pilih Kawasan dan Agen bertugas terlebih dahulu."
                  : !selectedAgent
                  ? "Sila pilih Agen bertugas secara manual di atas."
                  : "Sila pilih Tarikh rancangan anda."}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleWhatsAppBooking}
            disabled={!canSubmit}
            className="w-full py-3.5 px-4 rounded-xl bg-[#0B3D91] hover:bg-[#093278] disabled:bg-slate-100 disabled:text-slate-500 disabled:border disabled:border-slate-200 disabled:shadow-none text-white font-extrabold text-sm sm:text-base shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100"
          >
            <MessageCircle className="w-5 h-5 fill-current" />
            <span>
              {selectedAgent
                ? `Tempah Slot dengan ${selectedAgent.name} di WhatsApp`
                : "Tempah Slot di WhatsApp"}
            </span>
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
};
