import React, { useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface OceanSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface OceanSelectSheetProps {
  id?: string;
  value: string;
  options: OceanSelectOption[];
  onChange: (value: string) => void;
  title: string;
  subtitle?: string;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  ariaLabel?: string;
  triggerClassName?: string;
  triggerIcon?: React.ReactNode;
  allowEmptyLabel?: string;
}

export const OceanSelectSheet: React.FC<OceanSelectSheetProps> = ({
  id,
  value,
  options,
  onChange,
  title,
  subtitle,
  placeholder = "Sila pilih...",
  searchable = false,
  searchPlaceholder = "Cari pilihan...",
  ariaLabel,
  triggerClassName = "",
  triggerIcon,
  allowEmptyLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (!isOpen) {
      setSearchTerm("");
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    if (!searchable) return options;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  }, [options, searchTerm, searchable]);

  const sheetContent = isOpen ? (
    <div
      className="fixed inset-0 z-[1050] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0" onClick={() => setIsOpen(false)} />

      <div className="relative z-10 w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-[0_-8px_36px_rgba(11,61,145,0.2)] sm:shadow-[0_16px_48px_rgba(11,61,145,0.2)] border border-[#3BA7F2]/25 overflow-hidden animate-sheetUp max-h-[calc(100dvh-2rem)] flex flex-col">
        {/* Mobile grab indicator */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2]">
          <span className="w-10 h-1 rounded-full bg-white/40" />
        </div>

        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white space-y-2.5 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-extrabold leading-tight flex items-center gap-2">
                {triggerIcon && <span className="text-[#7FE7D6] shrink-0">{triggerIcon}</span>}
                <span className="truncate">{title}</span>
              </h3>
              {subtitle && (
                <p className="text-xs text-[#E8F6FF]/90 mt-0.5 leading-snug">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Tutup senarai pilihan"
              className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/15 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {searchable && (
            <div className="relative">
              <Search className="w-4 h-4 text-[#3BA7F2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-10 pr-9 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/20 transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Padam carian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Option list */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-2 bg-[#E8F6FF]/40">
          {allowEmptyLabel && !searchTerm.trim() && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setIsOpen(false);
              }}
              className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.985] ${
                value === ""
                  ? "bg-[#E8F6FF] border-[#0B3D91] ring-2 ring-[#3BA7F2]/25 text-[#0B3D91]"
                  : "bg-white border-slate-200 hover:border-[#3BA7F2] text-slate-500"
              }`}
            >
              <span className="text-sm font-medium">{allowEmptyLabel}</span>
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  value === ""
                    ? "bg-[#0B3D91] text-[#7FE7D6]"
                    : "border border-[#3BA7F2]/40 bg-white"
                }`}
              >
                {value === "" && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
            </button>
          )}

          {filteredOptions.length === 0 ? (
            <div className="text-center py-8 px-4 text-sm text-slate-500">
              Tiada pilihan sepadan dengan &quot;{searchTerm}&quot;.
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.985] ${
                    isSelected
                      ? "bg-[#E8F6FF] border-[#0B3D91] ring-2 ring-[#3BA7F2]/25 shadow-2xs"
                      : "bg-white border-[#3BA7F2]/20 hover:border-[#3BA7F2] hover:bg-[#E8F6FF]/40"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-bold leading-snug break-words ${
                        isSelected ? "text-[#0B3D91]" : "text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </div>
                    {opt.sublabel && (
                      <div className="text-xs text-slate-500 mt-0.5 leading-snug">
                        {opt.sublabel}
                      </div>
                    )}
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? "bg-[#0B3D91] text-[#7FE7D6]"
                        : "border border-[#3BA7F2]/40 bg-white"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                </button>
              );
            })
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
        className={
          triggerClassName ||
          "w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-[#3BA7F2] focus:border-[#3BA7F2] focus:ring-2 focus:ring-[#3BA7F2]/25 text-sm font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer active:scale-[0.985] outline-none shadow-2xs"
        }
      >
        <span className="flex items-center gap-2 min-w-0">
          {triggerIcon && <span className="text-[#3BA7F2] shrink-0">{triggerIcon}</span>}
          <span
            className={`truncate ${
              selectedOption ? "text-[#0B3D91]" : "text-slate-400 font-medium"
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 text-[#3BA7F2] shrink-0" />
      </button>

      {typeof document !== "undefined" && sheetContent ? createPortal(sheetContent, document.body) : null}
    </>
  );
};
