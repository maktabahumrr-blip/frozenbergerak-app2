import React, { useState } from "react";
import {
  X,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  MessageCircle,
  Send,
  Truck,
  Store,
  User,
  Phone,
  MapPin,
  FileText,
  UserCheck,
  CalendarDays,
  ChevronRight,
  ChevronLeft,
  Info,
  AlertCircle,
  Check,
  CheckCircle2
} from "lucide-react";
import { AgentContact, CartItem, CustomerOrderInfo, DeliveryArea } from "../types";
import { formatCurrency, generateCartWhatsAppUrl, isProductPriceHidden } from "../utils/formatters";
import { formatImageUrl, handleOptimizedImageError } from "../utils/googleDrive";
import { formatIsoDateMalay, getLocalTodayIso } from "../utils/scheduleDateHelper";
import { AreaAgentSelector } from "./AreaAgentSelector";
import { OceanDatePicker } from "./OceanDatePicker";

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: string, newQuantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  whatsappNumber?: string;
}

const STEPS = [
  { id: 1, title: "Troli" },
  { id: 2, title: "Pelanggan" },
  { id: 3, title: "Tarikh" },
  { id: 4, title: "Agen" },
  { id: 5, title: "Hantar" }
] as const;

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}) => {
  const todayIso = getLocalTodayIso();
  const [step, setStep] = useState<number>(1);
  // IMPORTANT: Start with null area and null agent so it NEVER silently defaults to Husna
  const [selectedArea, setSelectedArea] = useState<DeliveryArea | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<AgentContact | null>(null);
  const [plannedDate, setPlannedDate] = useState<string>(todayIso);

  const [customer, setCustomer] = useState<CustomerOrderInfo>({
    name: "",
    phone: "",
    address: "",
    deliveryType: "penghantaran",
    deliveryArea: "",
    agentName: "",
    agentPhone: "",
    plannedDate: todayIso,
    notes: "",
  });

  if (!isOpen) return null;

  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowIso = getLocalTodayIso(tomorrowDate);
  const isTodaySelected = plannedDate === todayIso;
  const isTomorrowSelected = plannedDate === tomorrowIso;

  const safeItems = Array.isArray(items) ? items : [];
  const fixedPriceItems = safeItems.filter((item) => !isProductPriceHidden(item?.product));
  const hasHiddenPriceItems = safeItems.some((item) => isProductPriceHidden(item?.product));
  const allItemsHiddenPrice = safeItems.length > 0 && fixedPriceItems.length === 0;
  const productSubtotal = fixedPriceItems.reduce(
    (acc, item) => acc + (Number(item?.product?.price) || 0) * (Number(item?.quantity) || 1),
    0
  );
  const totalItemCount = safeItems.reduce((acc, item) => acc + (Number(item?.quantity) || 0), 0);

  const handleAreaChange = (foundArea: DeliveryArea) => {
    setSelectedArea(foundArea);
    // Reset selectedAgent to null whenever area changes -> customer MUST choose manually!
    setSelectedAgent(null);
    setCustomer((prev) => ({
      ...prev,
      deliveryArea: foundArea.name,
      agentName: "",
      agentPhone: "",
    }));
  };

  const handleAgentChange = (foundAgent: AgentContact) => {
    setSelectedAgent(foundAgent);
    setCustomer((prev) => ({
      ...prev,
      deliveryArea: selectedArea?.name || "",
      agentName: foundAgent.name,
      agentPhone: foundAgent.phone,
    }));
  };

  const handleSetTomorrow = () => {
    const tmr = new Date();
    tmr.setDate(tmr.getDate() + 1);
    const tmrIso = getLocalTodayIso(tmr);
    setPlannedDate(tmrIso);
    setCustomer((prev) => ({ ...prev, plannedDate: tmrIso }));
  };

  const canSendWhatsApp = Boolean(
    safeItems.length > 0 &&
    selectedArea &&
    selectedAgent &&
    plannedDate
  );

  const handleWhatsAppSend = () => {
    if (!canSendWhatsApp || !selectedArea || !selectedAgent) return;
    const orderCustomer: CustomerOrderInfo = {
      ...customer,
      deliveryArea: selectedArea.name,
      agentName: selectedAgent.name,
      agentPhone: selectedAgent.phone,
      plannedDate,
    };
    const url = generateCartWhatsAppUrl(safeItems, orderCustomer, selectedAgent.phone);
    window.open(url, "_blank");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md my-4 max-h-[calc(100dvh-2rem)] bg-white rounded-2xl border border-[#3BA7F2]/25 shadow-[0_16px_48px_rgba(11,61,145,0.18)] flex flex-col overflow-hidden animate-fadeIn">
          {/* Modal Header */}
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white shrink-0 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 border border-[#7FE7D6]/40 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5 text-[#7FE7D6]" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-base leading-tight truncate">Senarai Pesanan Anda</h3>
                  <p className="text-[13px] text-[#E8F6FF]/90 mt-0.5 tabular-nums">
                    {totalItemCount} pek dipilih • Langkah {step} / 5
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer active:scale-[0.98] shrink-0"
                aria-label="Tutup Troli"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 5-Step Progress Indicator (Ocean Breeze) */}
            {safeItems.length > 0 && (
              <div className="space-y-2">
                <div className="h-1.5 w-full bg-white/20 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#7FE7D6] rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${(step / STEPS.length) * 100}%` }}
                  />
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {STEPS.map((s) => {
                    const isActive = step === s.id;
                    const isDone = step > s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setStep(s.id)}
                        className="group flex flex-col items-center gap-1 py-1 rounded-xl transition-all cursor-pointer active:scale-[0.98]"
                      >
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold transition-all border ${
                            isActive
                              ? "bg-white text-[#0B3D91] border-[#7FE7D6] ring-2 ring-[#7FE7D6]/60 shadow-sm"
                              : isDone
                              ? "bg-[#7FE7D6]/25 text-[#7FE7D6] border-[#7FE7D6]/60"
                              : "bg-white/10 text-[#E8F6FF]/80 border-white/20 group-hover:bg-white/20"
                          }`}
                        >
                          {isDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : s.id}
                        </div>
                        <span
                          className={`text-[11px] truncate max-w-full leading-none transition-colors ${
                            isActive
                              ? "text-white font-extrabold"
                              : isDone
                              ? "text-[#7FE7D6] font-bold"
                              : "text-[#E8F6FF]/75 font-medium group-hover:text-white"
                          }`}
                        >
                          {s.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Modal Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-3 bg-[#E8F6FF]/45">
            {safeItems.length === 0 ? (
              <div className="text-center py-12 space-y-3 bg-white rounded-2xl p-6 border border-[#3BA7F2]/20 shadow-xs">
                <div className="w-14 h-14 rounded-2xl bg-[#E8F6FF] text-[#3BA7F2] mx-auto flex items-center justify-center">
                  <ShoppingBag className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-[#0B3D91] text-base">Senarai Masih Kosong</h4>
                <p className="text-sm text-slate-500 max-w-xs mx-auto">
                  Sila pilih makanan frozen kegemaran anda daripada katalog untuk memulakan pesanan.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-2 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B3D91] text-white text-sm font-bold shadow-xs hover:bg-[#093278] transition-all cursor-pointer active:scale-[0.98]"
                >
                  Lihat Katalog Sekarang
                </button>
              </div>
            ) : (
              <>
                {/* ========================================================= */}
                {/* LANGKAH 1: SEMAK PRODUK DALAM TROLI                       */}
                {/* ========================================================= */}
                {step === 1 && (
                  <div className="space-y-3 animate-fadeIn">
                    <div className="flex items-center justify-between text-[13px] pb-2 border-b border-[#3BA7F2]/20">
                      <span className="font-bold text-[#0B3D91]">
                        Langkah 1: Semak Produk ({safeItems.length} item)
                      </span>
                      <button
                        type="button"
                        onClick={onClearCart}
                        className="text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 text-[13px] cursor-pointer active:scale-[0.98]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Kosongkan
                      </button>
                    </div>

                    {safeItems.map((item) => {
                      if (!item || !item.product) return null;
                      const p = item.product;
                      const pId = p?.id || Math.random().toString();
                      const itemQty = Number(item?.quantity) || 1;
                      const itemPrice = Number(p?.price) || 0;
                      const itemHidePrice = isProductPriceHidden(p);

                      return (
                        <div
                          key={pId}
                          className="flex gap-3 px-4 py-3.5 rounded-2xl bg-white border border-slate-200 items-center justify-between shadow-2xs"
                        >
                          <img
                            src={formatImageUrl(p?.cookedImageUrl || p?.imageUrl || p?.packagingImageUrl, p?.category, p?.name, "thumb")}
                            alt={p?.name || "Produk"}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              handleOptimizedImageError(e.currentTarget, p?.category, p?.name, "thumb");
                            }}
                            className="w-14 h-14 rounded-xl object-cover border border-[#3BA7F2]/15 flex-shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-sm text-slate-900 truncate">
                              {p?.name || "Produk"}
                            </h4>
                            {!itemHidePrice ? (
                              <>
                                <p className="text-[13px] text-slate-500 tabular-nums whitespace-nowrap">
                                  {formatCurrency(itemPrice)} / {p?.unit || "1 pek"}
                                </p>
                                <p className="text-[13px] font-bold text-[#0B3D91] mt-0.5 tabular-nums whitespace-nowrap">
                                  Subtotal: {formatCurrency(itemPrice * itemQty)}
                                </p>
                              </>
                            ) : (
                              <p className="text-[13px] text-slate-500 mt-0.5">
                                Item pakej / random ({itemQty} pek)
                              </p>
                            )}
                          </div>

                          {/* Quantity Controls */}
                          <div className="flex items-center border border-[#3BA7F2]/25 rounded-xl bg-[#E8F6FF]/60 p-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (itemQty > 1) {
                                  onUpdateQuantity(pId, itemQty - 1);
                                } else {
                                  onRemoveItem(pId);
                                }
                              }}
                              className="w-7 h-7 rounded-lg bg-white hover:bg-[#E8F6FF] flex items-center justify-center text-[#0B3D91] font-bold shadow-2xs cursor-pointer active:scale-[0.95] transition-all"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-sm font-bold text-[#0B3D91]">
                              {itemQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(pId, itemQty + 1)}
                              className="w-7 h-7 rounded-lg bg-white hover:bg-[#E8F6FF] flex items-center justify-center text-[#0B3D91] font-bold shadow-2xs cursor-pointer active:scale-[0.95] transition-all"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <div className="p-3.5 rounded-xl bg-[#E8F6FF] border border-[#3BA7F2]/25 text-[13px] text-[#0B3D91] leading-relaxed">
                      <strong>Pesanan Fleksibel:</strong> Ini adalah Nota Anggaran / Pesanan Awal. Anda juga boleh membuat penambahan produk secara bersemuka (on the spot) ketika penghantaran.
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* LANGKAH 2: MAKLUMAT PELANGGAN & PILIHAN KAWASAN           */}
                {/* ========================================================= */}
                {step === 2 && (
                  <div className="space-y-3 animate-fadeIn">
                    <div className="text-sm font-bold text-[#0B3D91] border-b border-[#3BA7F2]/20 pb-2">
                      Langkah 2: Maklumat Pelanggan &amp; Kawasan
                    </div>

                    {/* Area dropdown selector (agent selection kept for Langkah 4) */}
                    <AreaAgentSelector
                      selectedArea={selectedArea}
                      selectedAgent={selectedAgent}
                      onSelectArea={handleAreaChange}
                      onSelectAgent={handleAgentChange}
                      label="Pilih Kawasan Penghantaran"
                      showRequiredBadge={true}
                      hideAgentList={true}
                      idPrefix="cart-step2"
                    />

                    <div className="px-4 py-3.5 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-3">
                      <div>
                        <label className="block text-[13px] font-bold text-[#0B3D91] mb-2">
                          Kaedah Pesanan:
                        </label>
                        <div className="grid grid-cols-2 gap-1 p-1 bg-[#E8F6FF] border border-[#3BA7F2]/25 rounded-xl">
                          <button
                            type="button"
                            onClick={() => setCustomer({ ...customer, deliveryType: "penghantaran" })}
                            className={`py-2.5 px-2.5 rounded-xl text-xs sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                              customer.deliveryType === "penghantaran"
                                ? "bg-[#0B3D91] text-white shadow-sm"
                                : "bg-transparent text-[#0B3D91] hover:bg-white/70"
                            }`}
                          >
                            <Truck className="w-4 h-4 shrink-0" />
                            <span>Penghantaran</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCustomer({ ...customer, deliveryType: "ambil_sendiri" })}
                            className={`py-2.5 px-2.5 rounded-xl text-xs sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                              customer.deliveryType === "ambil_sendiri"
                                ? "bg-[#0B3D91] text-white shadow-sm"
                                : "bg-transparent text-[#0B3D91] hover:bg-white/70"
                            }`}
                          >
                            <Store className="w-4 h-4 shrink-0" />
                            <span>Ambil Sendiri &lt; 11 PG</span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[13px] font-bold text-[#0B3D91] mb-1.5 flex items-center gap-1.5">
                          <User className="w-4 h-4 text-[#3BA7F2]" />
                          <span>Nama Anda:</span>
                        </label>
                        <input
                          type="text"
                          value={customer.name}
                          onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                          placeholder="cth. Ahmad Faris"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-[13px] font-bold text-[#0B3D91] mb-1.5 flex items-center gap-1.5">
                          <Phone className="w-4 h-4 text-[#3BA7F2]" />
                          <span>No. Telefon (WhatsApp):</span>
                        </label>
                        <input
                          type="text"
                          value={customer.phone}
                          onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                          placeholder="cth. 012-3456789"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 transition-all"
                        />
                      </div>

                      {customer.deliveryType === "penghantaran" && (
                        <div>
                          <label className="block text-[13px] font-bold text-[#0B3D91] mb-1.5 flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-[#3BA7F2]" />
                            <span>Alamat Penghantaran:</span>
                          </label>
                          <textarea
                            rows={2}
                            value={customer.address}
                            onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                            placeholder="cth. No 25, Jalan Kemboja 4, Seksyen 7, Shah Alam"
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 transition-all"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[13px] font-bold text-[#0B3D91] mb-1.5 flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-[#3BA7F2]" />
                          <span>Nota Tambahan:</span>
                        </label>
                        <input
                          type="text"
                          value={customer.notes}
                          onChange={(e) => setCustomer({ ...customer, notes: e.target.value })}
                          placeholder="cth. Hantar selepas jam 2 petang"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 transition-all"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* LANGKAH 3: PEMILIHAN TARIKH & NOTA OPERASI                */}
                {/* ========================================================= */}
                {step === 3 && (
                  <div className="space-y-3 animate-fadeIn">
                    <div className="text-sm font-bold text-[#0B3D91] border-b border-[#3BA7F2]/20 pb-2">
                      Langkah 3: Tarikh Pilihan &amp; Nota Operasi
                    </div>

                    <div className="bg-white px-4 py-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label htmlFor="cart-planned-date" className="text-sm font-bold text-[#0B3D91] flex items-center gap-1.5">
                          <CalendarDays className="w-4 h-4 text-[#3BA7F2]" />
                          <span>Pilih Tarikh Rancangan Anda:</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPlannedDate(todayIso);
                              setCustomer((prev) => ({ ...prev, plannedDate: todayIso }));
                            }}
                            className={`px-3.5 py-1.5 text-[13px] font-bold rounded-xl border transition-all cursor-pointer active:scale-[0.98] ${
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
                            className={`px-3.5 py-1.5 text-[13px] font-bold rounded-xl border transition-all cursor-pointer active:scale-[0.98] ${
                              isTomorrowSelected
                                ? "bg-[#0B3D91] text-white border-[#0B3D91] shadow-2xs"
                                : "bg-[#E8F6FF] hover:bg-[#3BA7F2]/20 text-[#0B3D91] border-[#3BA7F2]/30"
                            }`}
                          >
                            Esok
                          </button>
                        </div>
                      </div>

                      <OceanDatePicker
                        id="cart-planned-date"
                        value={plannedDate}
                        minDate={todayIso}
                        onChange={(iso) => {
                          setPlannedDate(iso);
                          setCustomer((prev) => ({ ...prev, plannedDate: iso }));
                        }}
                        title="Pilih Tarikh Rancangan"
                        subtitle="Ketik tarikh penghantaran atau ambil sendiri."
                      />

                      {plannedDate && (
                        <div className="px-3.5 py-2.5 bg-[#E8F6FF] border border-[#3BA7F2]/25 rounded-xl text-[13px] text-[#0B3D91] font-semibold">
                          Tarikh Rancangan: <strong>{formatIsoDateMalay(plannedDate)}</strong>
                        </div>
                      )}
                    </div>

                    {/* Nota Operasi Wajib */}
                    <div className="px-4 py-3.5 rounded-2xl bg-[#E8F6FF]/85 border border-[#3BA7F2]/30 border-l-4 border-l-[#3BA7F2] space-y-2 text-[13px] text-[#0B3D91] leading-relaxed">
                      <div className="font-bold text-[#0B3D91] flex items-center gap-1.5">
                        <Info className="w-4 h-4 text-[#3BA7F2] shrink-0" />
                        <span>Nota Operasi FrozenBergerak:</span>
                      </div>
                      <p className="text-slate-700">
                        8:00 PG – 9:00 MLM (Penghantaran bermula 11:00 PG; permintaan hantar awal perlu ditempah sehari sebelumnya). Tiada servis self-pickup bebas. Pickup khas: Sebelum jam 11:00 pagi sahaja.
                      </p>
                      <p className="text-[#0B3D91]/80 text-xs">
                        Operasi penghantaran bergerak mengikut pesanan pelanggan. Sila pastikan tarikh yang dipilih bersesuaian.
                      </p>
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* LANGKAH 4: PEMILIHAN AGEN MANUAL (TIADA DEFAULT HUSNA)    */}
                {/* ========================================================= */}
                {step === 4 && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="text-sm font-bold text-[#0B3D91] border-b border-[#3BA7F2]/20 pb-2">
                      Langkah 4: Pemilihan Agen Manual
                    </div>

                    <p className="text-[13px] text-slate-600 leading-relaxed">
                      Sila pilih kawasan anda dan <strong className="text-[#0B3D91]">tekan nama agen bertugas secara manual</strong> untuk memastikan pesanan dihantar ke WhatsApp agen yang tepat.
                    </p>

                    <AreaAgentSelector
                      selectedArea={selectedArea}
                      selectedAgent={selectedAgent}
                      onSelectArea={handleAreaChange}
                      onSelectAgent={handleAgentChange}
                      label="Kawasan & Pilihan Agen Manual"
                      showRequiredBadge={true}
                      idPrefix="cart-step4"
                    />
                  </div>
                )}

                {/* ========================================================= */}
                {/* LANGKAH 5: RINGKASAN & HANTAR KE WHATSAPP                 */}
                {/* ========================================================= */}
                {step === 5 && (
                  <div className="space-y-3 animate-fadeIn">
                    <div className="text-sm font-bold text-[#0B3D91] border-b border-[#3BA7F2]/20 pb-2">
                      Langkah 5: Semakan Akhir &amp; Hantar ke WhatsApp
                    </div>

                    <div className="bg-white px-4 py-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3 text-sm">
                      <div className="flex items-baseline justify-between gap-3 pb-2.5 border-b border-[#3BA7F2]/15">
                        <span className="text-slate-500">Tarikh Pilihan:</span>
                        <span className="font-bold text-slate-900 text-right">
                          {plannedDate ? formatIsoDateMalay(plannedDate) : "Belum dipilih"}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 pb-2.5 border-b border-[#3BA7F2]/15">
                        <span className="text-slate-500">Kawasan:</span>
                        <span className="font-bold text-slate-900 text-right max-w-[60%] break-words">
                          {selectedArea ? selectedArea.name : "Belum dipilih"}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 pb-2.5 border-b border-[#3BA7F2]/15">
                        <span className="text-slate-500">Agen Bertugas:</span>
                        <span className="font-bold text-[#0B3D91] text-right">
                          {selectedAgent ? `${selectedAgent.name} (+${selectedAgent.phone})` : "Belum dipilih"}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 pb-2.5 border-b border-[#3BA7F2]/15">
                        <span className="text-slate-500">Jumlah Item:</span>
                        <span className="font-bold text-slate-900 whitespace-nowrap tabular-nums shrink-0">{totalItemCount} pek ({safeItems.length} jenis)</span>
                      </div>

                      {/* Separated Prices */}
                      <div className="bg-[#E8F6FF]/60 px-4 py-3.5 rounded-xl border border-[#3BA7F2]/20 space-y-2">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-[13px] font-semibold text-slate-600">Jumlah Belian Produk (Subtotal):</span>
                          <span className="text-base font-black text-[#0B3D91] whitespace-nowrap tabular-nums shrink-0">
                            {allItemsHiddenPrice
                              ? "Item pakej / random"
                              : hasHiddenPriceItems
                              ? `${formatCurrency(productSubtotal)} + pakej`
                              : formatCurrency(productSubtotal)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3 border-t border-[#3BA7F2]/20 pt-2">
                          <span className="text-[13px] font-semibold text-slate-600">Caj Penghantaran:</span>
                          <span className="text-[13px] font-bold text-[#0B3D91] whitespace-nowrap shrink-0">Berasingan (disahkan agen)</span>
                        </div>
                      </div>
                    </div>

                    {(!selectedArea || !selectedAgent || !plannedDate) && (
                      <div className="p-3.5 rounded-xl bg-[#E8F6FF] border border-[#3BA7F2]/40 text-[13px] text-[#0B3D91] flex items-start gap-2 font-semibold">
                        <AlertCircle className="w-4 h-4 text-[#3BA7F2] shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <span>Sila lengkapkan pilihan berikut sebelum menghantar:</span>
                          {!selectedArea && <div className="text-xs text-slate-700">• Pilih Kawasan di Langkah 2 / 4</div>}
                          {!plannedDate && <div className="text-xs text-slate-700">• Pilih Tarikh di Langkah 3</div>}
                          {!selectedAgent && <div className="text-xs text-slate-700">• Pilih Agen secara manual di Langkah 4</div>}
                        </div>
                      </div>
                    )}

                    {canSendWhatsApp && (
                      <div className="p-3.5 rounded-xl bg-[#E8F6FF] border border-[#7FE7D6] text-[13px] text-[#0B3D91] flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="w-4 h-4 text-[#0B3D91] shrink-0" />
                        <span>Pesanan bersedia dihantar kepada {selectedAgent?.name}!</span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Modal Footer */}
          {safeItems.length > 0 && (
            <div className="px-4 py-3.5 border-t border-[#3BA7F2]/20 bg-white space-y-3 shadow-[0_-4px_20px_rgba(11,61,145,0.06)] shrink-0">
              {/* Separated Pricing Summary */}
              <div className="px-4 py-3.5 rounded-xl bg-[#E8F6FF]/55 border border-[#3BA7F2]/20 space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px] font-semibold text-slate-600">Subtotal Produk:</span>
                  <span className="text-xl font-black text-[#0B3D91] whitespace-nowrap tabular-nums shrink-0">
                    {allItemsHiddenPrice
                      ? "Disahkan team"
                      : hasHiddenPriceItems
                      ? `${formatCurrency(productSubtotal)} + pakej`
                      : formatCurrency(productSubtotal)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-xs text-slate-500">
                  <span>Caj Penghantaran:</span>
                  <span className="font-semibold text-[#0B3D91] whitespace-nowrap shrink-0">Berasingan (ikut kawasan)</span>
                </div>
              </div>

              {/* Agent Badge Summary */}
              {selectedArea && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#E8F6FF]/65 border border-[#3BA7F2]/25 rounded-xl px-3.5 py-2.5 text-[#0B3D91]">
                  <div className="flex items-start gap-1.5 min-w-0 flex-1">
                    <UserCheck className={`w-4 h-4 shrink-0 mt-0.5 ${selectedAgent ? "text-[#0B3D91]" : "text-[#3BA7F2]"}`} />
                    <span className="whitespace-normal break-words leading-snug">
                      {selectedArea.name} •{" "}
                      <strong>{selectedAgent ? selectedAgent.name : "Agen belum dipilih"}</strong>
                    </span>
                  </div>
                  {selectedAgent && (
                    <span className="font-mono font-bold text-[#0B3D91] bg-white border border-[#7FE7D6] px-2.5 py-0.5 rounded-lg text-[11px] shrink-0">
                      +{selectedAgent.phone}
                    </span>
                  )}
                </div>
              )}

              {/* Step Navigation / Final WhatsApp CTA */}
              <div className="flex items-center gap-2.5">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => setStep(step - 1)}
                    className="py-3 px-4 rounded-xl border border-[#3BA7F2]/30 bg-white hover:bg-[#E8F6FF] text-[#0B3D91] font-bold text-sm flex items-center gap-1 transition-all cursor-pointer active:scale-[0.98]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Undur</span>
                  </button>
                )}

                {step < 5 ? (
                  <button
                    type="button"
                    onClick={() => setStep(step + 1)}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#0B3D91] hover:bg-[#093278] text-white font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-[0.98]"
                  >
                    <span>Seterusnya: {STEPS[step]?.title}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    id="drawer-send-whatsapp-btn"
                    type="button"
                    onClick={handleWhatsAppSend}
                    disabled={!canSendWhatsApp}
                    className="flex-1 py-3.5 px-4 rounded-xl bg-[#3BA7F2] hover:bg-[#0B3D91] disabled:bg-slate-200 disabled:text-slate-500 active:scale-[0.98] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed"
                  >
                    <MessageCircle className="w-5 h-5 fill-current" />
                    <span>Hantar ke WhatsApp</span>
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}
      </div>
    </div>
  );
};
