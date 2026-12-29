import React, { useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Check, X } from "lucide-react";
import { formatIsoDateMalay, getLocalTodayIso } from "../utils/scheduleDateHelper";

interface OceanDatePickerProps {
  id?: string;
  value: string;
  onChange: (isoDate: string) => void;
  minDate?: string;
  title?: string;
  subtitle?: string;
  placeholder?: string;
  ariaLabel?: string;
  triggerClassName?: string;
  compact?: boolean;
}

const MALAY_MONTHS = [
  "Januari",
  "Februari",
  "Mac",
  "April",
  "Mei",
  "Jun",
  "Julai",
  "Ogos",
  "September",
  "Oktober",
  "November",
  "Disember",
];

const MALAY_WEEKDAYS = ["Isn", "Sel", "Rab", "Kha", "Jum", "Sab", "Aha"];

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const m = String(iso || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (!Number.isInteger(year) || month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const OceanDatePicker: React.FC<OceanDatePickerProps> = ({
  id,
  value,
  onChange,
  minDate,
  title = "Pilih Tarikh",
  subtitle = "Ketik tarikh pilihan anda pada kalendar.",
  placeholder = "Pilih tarikh...",
  ariaLabel,
  triggerClassName = "",
  compact = false,
}) => {
  const todayIso = getLocalTodayIso();
  const [isOpen, setIsOpen] = useState(false);

  const tomorrowIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return getLocalTodayIso(d);
  }, []);

  const dayAfterIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return getLocalTodayIso(d);
  }, []);

  const initialParts = parseIsoParts(value) || parseIsoParts(todayIso)!;
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);

  useEffect(() => {
    if (isOpen) {
      const target = parseIsoParts(value) || parseIsoParts(todayIso)!;
      setViewYear(target.year);
      setViewMonth(target.month);
    }
  }, [isOpen, value, todayIso]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    // Monday = 0, Sunday = 6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ iso: toIsoDate(viewYear, viewMonth, d), day: d });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const canGoPrev = useMemo(() => {
    if (!minDate) return true;
    const minParts = parseIsoParts(minDate);
    if (!minParts) return true;
    return viewYear > minParts.year || (viewYear === minParts.year && viewMonth > minParts.month);
  }, [minDate, viewYear, viewMonth]);

  const selectDate = (iso: string) => {
    if (minDate && iso < minDate) return;
    onChange(iso);
    setIsOpen(false);
  };

  const displayLabel = value ? formatIsoDateMalay(value) : placeholder;

  const sheetContent = isOpen ? (
    <div
      className="fixed inset-0 z-[1050] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0" onClick={() => setIsOpen(false)} />

      <div className="relative z-10 w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl shadow-[0_-8px_36px_rgba(11,61,145,0.2)] sm:shadow-[0_16px_48px_rgba(11,61,145,0.2)] border border-[#3BA7F2]/25 overflow-hidden animate-sheetUp max-h-[calc(100dvh-2rem)] flex flex-col">
        {/* Mobile grab indicator */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2]">
          <span className="w-10 h-1 rounded-full bg-white/40" />
        </div>

        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold flex items-center gap-2 leading-tight">
              <CalendarDays className="w-4 h-4 text-[#7FE7D6] shrink-0" />
              <span>{title}</span>
            </h3>
            <p className="text-xs text-[#E8F6FF]/90 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Tutup kalendar"
            className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/15 transition-all cursor-pointer active:scale-95 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3.5 space-y-3.5 overflow-y-auto overscroll-contain bg-[#E8F6FF]/40">
          {/* Quick date chips */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Hari Ini", iso: todayIso },
              { label: "Esok", iso: tomorrowIso },
              { label: "Lusa", iso: dayAfterIso },
            ].map((chip) => {
              const disabled = Boolean(minDate && chip.iso < minDate);
              const isSelected = value === chip.iso;
              return (
                <button
                  key={chip.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => selectDate(chip.iso)}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelected
                      ? "bg-[#0B3D91] text-white border-[#0B3D91] shadow-xs ring-2 ring-[#7FE7D6]/60"
                      : "bg-white text-[#0B3D91] border-[#3BA7F2]/25 hover:border-[#3BA7F2] hover:bg-[#E8F6FF]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Calendar Card */}
          <div className="bg-white rounded-2xl border border-[#3BA7F2]/20 p-3 shadow-2xs space-y-3">
            {/* Month Nav */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                disabled={!canGoPrev}
                aria-label="Bulan sebelumnya"
                className="w-9 h-9 rounded-xl border border-[#3BA7F2]/25 bg-[#E8F6FF]/60 hover:bg-[#E8F6FF] text-[#0B3D91] flex items-center justify-center transition-all cursor-pointer active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-extrabold text-[#0B3D91] tracking-tight tabular-nums">
                {MALAY_MONTHS[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Bulan seterusnya"
                className="w-9 h-9 rounded-xl border border-[#3BA7F2]/25 bg-[#E8F6FF]/60 hover:bg-[#E8F6FF] text-[#0B3D91] flex items-center justify-center transition-all cursor-pointer active:scale-95"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekdays */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {MALAY_WEEKDAYS.map((day) => (
                <div key={day} className="text-[11px] font-bold text-slate-400 py-1">
                  {day}
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-10" />;
                }
                const isDisabled = Boolean(minDate && cell.iso < minDate);
                const isSelected = value === cell.iso;
                const isToday = cell.iso === todayIso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => selectDate(cell.iso)}
                    className={`h-10 w-full rounded-xl text-xs font-bold tabular-nums transition-all flex items-center justify-center relative cursor-pointer active:scale-90 disabled:opacity-30 disabled:cursor-not-allowed ${
                      isSelected
                        ? "bg-[#0B3D91] text-white shadow-xs ring-2 ring-[#7FE7D6]/70"
                        : isToday
                        ? "bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/50 hover:bg-[#3BA7F2]/20"
                        : "text-slate-700 hover:bg-[#E8F6FF] hover:text-[#0B3D91]"
                    }`}
                  >
                    <span>{cell.day}</span>
                    {isToday && !isSelected && (
                      <span className="w-1 h-1 rounded-full bg-[#3BA7F2] absolute bottom-1" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Current Selection Preview */}
          {value && (
            <div className="px-3.5 py-2.5 rounded-xl bg-white border border-[#3BA7F2]/25 flex items-center justify-between gap-2 text-xs text-[#0B3D91]">
              <span className="font-semibold truncate">{formatIsoDateMalay(value)}</span>
              <span className="w-5 h-5 rounded-full bg-[#0B3D91] text-[#7FE7D6] flex items-center justify-center shrink-0">
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel || title}
        onClick={() => setIsOpen(true)}
        className={`w-full ${
          compact ? "px-3 py-2 text-xs" : "px-3.5 py-2.5 text-sm"
        } bg-white border border-slate-200 hover:border-[#3BA7F2] focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 rounded-xl font-bold text-[#0B3D91] flex items-center justify-between gap-2.5 transition-all cursor-pointer active:scale-[0.985] shadow-2xs outline-none ${triggerClassName}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <CalendarDays className="w-4 h-4 text-[#3BA7F2] shrink-0" />
          <span className={`truncate ${value ? "text-[#0B3D91]" : "text-slate-400 font-medium"}`}>
            {displayLabel}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 text-[#3BA7F2] shrink-0" />
      </button>

      {typeof document !== "undefined" && sheetContent ? createPortal(sheetContent, document.body) : null}
    </>
  );
};
