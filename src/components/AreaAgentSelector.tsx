import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { MapPin, UserCheck, ChevronDown, Check, Search, X, MessageCircle, AlertCircle } from "lucide-react";
import { AgentContact, DeliveryArea } from "../types";
import {
  COVERAGE_AREAS_UPDATED_EVENT,
  CUSTOM_COVERAGE_AREAS_STORAGE_KEY,
  getCombinedSortedDeliveryAreas,
  syncCustomCoverageAreasFromServer,
} from "../data/deliveryAgents";

interface AreaAgentSelectorProps {
  selectedArea: DeliveryArea | null;
  selectedAgent: AgentContact | null;
  onSelectArea: (area: DeliveryArea) => void;
  onSelectAgent: (agent: AgentContact) => void;
  compact?: boolean;
  label?: string;
  showRequiredBadge?: boolean;
  hideAgentList?: boolean;
  idPrefix?: string;
}

function formatReadableAreaName(name: string): string {
  return String(name || "").replace(/\s*\/\s*/g, " / ");
}

export const AreaAgentSelector: React.FC<AreaAgentSelectorProps> = ({
  selectedArea,
  selectedAgent,
  onSelectArea,
  onSelectAgent,
  compact = false,
  label = "Pilih Kawasan & Agen Penghantaran",
  showRequiredBadge = false,
  hideAgentList = false,
  idPrefix = "delivery",
}) => {
  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [allDeliveryAreas, setAllDeliveryAreas] = useState<DeliveryArea[]>(() =>
    getCombinedSortedDeliveryAreas()
  );

  useEffect(() => {
    const refreshAreas = () => {
      setAllDeliveryAreas(getCombinedSortedDeliveryAreas());
    };
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === CUSTOM_COVERAGE_AREAS_STORAGE_KEY) {
        refreshAreas();
      }
    };
    window.addEventListener(COVERAGE_AREAS_UPDATED_EVENT, refreshAreas);
    window.addEventListener("storage", handleStorage);
    void syncCustomCoverageAreasFromServer();

    return () => {
      window.removeEventListener(COVERAGE_AREAS_UPDATED_EVENT, refreshAreas);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    if (!isAreaModalOpen) {
      setSearchTerm("");
    } else {
      setAllDeliveryAreas(getCombinedSortedDeliveryAreas());
      void syncCustomCoverageAreasFromServer();
    }
  }, [isAreaModalOpen]);

  const filteredAreas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allDeliveryAreas;
    return allDeliveryAreas.filter((area) => {
      const matchName = area.name.toLowerCase().includes(q);
      const matchAgent = area.agents.some(
        (ag) => ag.name.toLowerCase().includes(q) || ag.phone.includes(q)
      );
      return matchName || matchAgent;
    });
  }, [searchTerm, allDeliveryAreas]);

  const selectedAreaIdx = selectedArea
    ? allDeliveryAreas.findIndex((a) => a.id === selectedArea.id)
    : -1;
  const currentArea = selectedAreaIdx >= 0 ? allDeliveryAreas[selectedAreaIdx] : selectedArea;
  const agentNamesList = currentArea ? currentArea.agents.map((a) => a.name).join(", ") : "";

  const areaPickerModal = isAreaModalOpen ? (
    <div
      className="fixed inset-0 z-[999] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${idPrefix}-modal-title`}
    >
      <div
        className="fixed inset-0"
        onClick={() => setIsAreaModalOpen(false)}
      />

      <div className="relative z-10 w-full sm:max-w-lg sm:my-4 bg-white rounded-t-3xl sm:rounded-2xl shadow-[0_-8px_36px_rgba(11,61,145,0.2)] sm:shadow-[0_16px_48px_rgba(11,61,145,0.18)] border border-[#3BA7F2]/25 flex flex-col max-h-[calc(100dvh-2rem)] overflow-hidden animate-sheetUp">
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2]">
          <span className="w-10 h-1 rounded-full bg-white/40" />
        </div>

        {/* Header */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white shrink-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3
                id={`${idPrefix}-modal-title`}
                className="text-base font-extrabold text-white flex items-center gap-2"
              >
                <MapPin className="w-4 h-4 text-[#7FE7D6] shrink-0" />
                <span>Pilih Kawasan Penghantaran</span>
              </h3>
              <p className="text-[13px] text-[#E8F6FF]/90 mt-0.5">
                Pilih kawasan anda untuk melihat senarai team.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAreaModalOpen(false)}
              aria-label="Tutup senarai kawasan"
              className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-colors shrink-0 cursor-pointer active:scale-[0.98]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search box */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#3BA7F2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari kawasan, negeri atau agen (cth: Alam Damai, Selangor, Nazihah)..."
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
        </div>

        {/* Scrollable Area List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-2 bg-[#E8F6FF]/45">
          {filteredAreas.length === 0 ? (
            <div className="text-center py-10 px-4 text-sm text-slate-500">
              Tiada kawasan atau agen sepadan dengan &quot;{searchTerm}&quot;.
            </div>
          ) : (
            filteredAreas.map((area) => {
              const originalIndex = allDeliveryAreas.findIndex((a) => a.id === area.id);
              const isSelected = Boolean(currentArea && area.id === currentArea.id);

              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => {
                    onSelectArea(area);
                    setIsAreaModalOpen(false);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer active:scale-[0.98] ${
                    isSelected
                      ? "bg-[#E8F6FF] border-[#0B3D91] ring-2 ring-[#3BA7F2]/25 shadow-xs"
                      : "bg-white border-[#3BA7F2]/20 hover:border-[#3BA7F2] hover:bg-[#E8F6FF]/40"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className={`text-sm font-bold whitespace-normal break-words leading-snug ${
                      isSelected ? "text-[#0B3D91]" : "text-slate-900"
                    }`}>
                      {originalIndex + 1}. {formatReadableAreaName(area.name)}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {area.agents.map((ag) => (
                        <span
                          key={`${area.id}-${ag.id}`}
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold ${
                            isSelected
                              ? "bg-[#0B3D91]/10 text-[#0B3D91]"
                              : "bg-[#E8F6FF]/70 text-[#0B3D91]/80"
                          }`}
                        >
                          {ag.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                      isSelected
                        ? "bg-[#0B3D91] text-[#7FE7D6]"
                        : "border border-[#3BA7F2]/40 bg-white"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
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
      <div
        className={`bg-[#E8F6FF]/40 border border-[#3BA7F2]/30 rounded-2xl ${
          compact ? "p-3.5 space-y-2.5" : "p-4 space-y-3"
        } text-left`}
      >
        {/* Header Label */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] sm:text-sm font-bold text-[#0B3D91] flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#3BA7F2] shrink-0" />
            <span>{label}</span>
          </span>
          {showRequiredBadge && (
            <span className="text-[11px] font-bold text-[#0B3D91] bg-[#E8F6FF] border border-[#3BA7F2]/30 px-2.5 py-0.5 rounded-full shrink-0">
              Wajib Pilih
            </span>
          )}
        </div>

        {/* Step 1: Area Trigger Button */}
        <button
          id={`${idPrefix}-area-trigger`}
          type="button"
          onClick={() => setIsAreaModalOpen(true)}
          className={`w-full px-4 py-3.5 border rounded-xl text-left transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98] ${
            currentArea
              ? "bg-white border-[#3BA7F2]/40 hover:border-[#0B3D91]/50 shadow-2xs"
              : "bg-[#E8F6FF]/40 border-[#3BA7F2]/30 hover:border-[#3BA7F2] hover:bg-[#E8F6FF]/75"
          }`}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            {currentArea ? (
              <>
                <div className="text-sm font-bold text-[#0B3D91] whitespace-normal break-words leading-snug">
                  {selectedAreaIdx >= 0 ? `${selectedAreaIdx + 1}. ` : ""}
                  {formatReadableAreaName(currentArea.name)}
                </div>
                <div className="text-xs text-slate-500 whitespace-normal break-words leading-snug">
                  Agen tersedia: <span className="font-semibold text-slate-700">{agentNamesList}</span>
                </div>
              </>
            ) : (
              <>
                <div className="text-sm font-bold text-[#0B3D91] whitespace-normal break-words">
                  Sila pilih kawasan penghantaran anda...
                </div>
                <div className="text-xs text-slate-600">
                  Klik di sini untuk memilih kawasan liputan
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-1 text-xs font-bold text-[#0B3D91] bg-[#E8F6FF] border border-[#3BA7F2]/25 px-3 py-1.5 rounded-xl shrink-0">
            <span>{currentArea ? "Tukar" : "Pilih"}</span>
            <ChevronDown className="w-4 h-4 text-[#3BA7F2]" />
          </div>
        </button>

        {/* Step 2: Manual Agent Selection (NEVER defaults silently to Husna) */}
        {!hideAgentList && currentArea && (
          <div className="space-y-2.5 pt-0.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 flex-wrap">
              <span className="flex items-center gap-1.5">
                <UserCheck className={`w-4 h-4 shrink-0 ${selectedAgent ? "text-[#0B3D91]" : "text-[#3BA7F2]"}`} />
                <span className="text-[#0B3D91]">
                  {selectedAgent
                    ? "Agen Bertugas Dipilih:"
                    : "Pilih Agen Secara Manual:"}
                </span>
              </span>
              {selectedAgent ? (
                <span className="font-mono font-bold text-[#0B3D91] bg-[#E8F6FF] border border-[#7FE7D6] px-2 py-0.5 rounded-lg flex items-center gap-1 shrink-0">
                  <MessageCircle className="w-3.5 h-3.5 fill-current text-[#3BA7F2]" />
                  +{selectedAgent.phone}
                </span>
              ) : (
                <span className="text-[#0B3D91] bg-white border border-[#3BA7F2]/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1 text-[11px]">
                  <AlertCircle className="w-3.5 h-3.5 text-[#3BA7F2]" />
                  Wajib tekan nama agen
                </span>
              )}
            </div>

            <div
              className={`grid gap-2.5 ${
                currentArea.agents.length === 1 ? "grid-cols-1" : "grid-cols-2"
              }`}
            >
              {currentArea.agents.map((agent) => {
                const isAgentActive = Boolean(selectedAgent && agent.id === selectedAgent.id);
                return (
                  <button
                    key={`${currentArea.id}-${agent.id}`}
                    type="button"
                    onClick={() => onSelectAgent(agent)}
                    className={`px-3.5 py-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer active:scale-[0.98] ${
                      isAgentActive
                        ? "bg-[#E8F6FF] border-[#0B3D91] text-[#0B3D91] ring-2 ring-[#7FE7D6]/60 shadow-2xs"
                        : "bg-white border-[#3BA7F2]/25 text-slate-700 hover:border-[#3BA7F2] hover:bg-[#E8F6FF]/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold leading-tight">
                        {agent.name}
                      </div>
                      <div
                        className={`text-xs font-mono leading-tight mt-0.5 ${
                          isAgentActive ? "text-[#0B3D91]/80 font-semibold" : "text-slate-500"
                        }`}
                      >
                        +{agent.phone}
                      </div>
                    </div>
                    {isAgentActive ? (
                      <span className="w-5 h-5 rounded-full bg-[#0B3D91] text-[#7FE7D6] flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full border border-[#3BA7F2]/40 bg-white shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {typeof document !== "undefined" && areaPickerModal
        ? createPortal(areaPickerModal, document.body)
        : null}
    </>
  );
};
