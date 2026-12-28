import React, { useState } from "react";
import { createPortal } from "react-dom";
import { 
  ShoppingBag, 
  Search, 
  MessageSquareQuote, 
  RefreshCw, 
  WifiOff, 
  Bell,
  ChevronDown,
  X,
  MessageCircle,
  ExternalLink
} from "lucide-react";
import { formatCurrency } from "../utils/formatters";
import { NavView } from "./BottomNav";
import { TEAM_WHATSAPP_CONTACTS } from "../data/deliveryAgents";

interface NavbarProps {
  totalCartCount: number;
  totalCartValue: number;
  onOpenCart: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  whatsappNumber: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  isOffline?: boolean;
  activeView: NavView;
  onNavigateView: (view: NavView) => void;
  onNavigateToContact?: () => void;
  onOpenNotifications?: () => void;
  teamMemberName?: string | null;
  teamMemberRole?: "admin" | "team" | null;
}

export const Navbar: React.FC<NavbarProps> = ({
  totalCartCount,
  totalCartValue,
  onOpenCart,
  searchQuery,
  onSearchChange,
  whatsappNumber: _whatsappNumber,
  onRefresh,
  isRefreshing = false,
  isOffline = false,
  activeView,
  onNavigateView,
  onOpenNotifications,
  teamMemberName = null,
  teamMemberRole = null,
}) => {
  const [isTeamMenuOpen, setIsTeamMenuOpen] = useState(false);

  const defaultMessage = encodeURIComponent(
    "Salam FrozenBergerak! Saya ingin membuat pertanyaan mengenai produk & pesanan."
  );

  const teamModal = isTeamMenuOpen ? (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="navbar-team-wa-title"
    >
      <div
        className="fixed inset-0"
        onClick={() => setIsTeamMenuOpen(false)}
      />

      <div className="relative z-10 w-full sm:max-w-sm my-4 max-h-[calc(100dvh-2rem)] bg-white rounded-2xl shadow-[0_16px_48px_rgba(11,61,145,0.18)] border border-[#3BA7F2]/25 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#0B3D91] to-[#3BA7F2] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-[#7FE7D6]/40 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5 fill-current text-[#7FE7D6]" />
            </div>
            <div className="min-w-0">
              <h3 id="navbar-team-wa-title" className="text-sm sm:text-base font-extrabold leading-tight">
                Hubungi Team WhatsApp
              </h3>
              <p className="text-[11px] text-[#E8F6FF]/90 mt-0.5">
                Pilih ahli team kami untuk terus chat di WhatsApp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsTeamMenuOpen(false)}
            aria-label="Tutup pilihan WhatsApp team"
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Team Member List */}
        <div className="px-4 py-3.5 space-y-3 bg-[#E8F6FF]/45 overflow-y-auto overscroll-contain">
          {TEAM_WHATSAPP_CONTACTS.map((member) => (
            <a
              key={member.id}
              id={`header-wa-team-${member.id}`}
              href={`https://wa.me/${member.phone}?text=${defaultMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsTeamMenuOpen(false)}
              className="w-full px-4 py-3.5 bg-white hover:bg-[#E8F6FF]/80 border border-slate-200 hover:border-[#3BA7F2] rounded-2xl flex items-center justify-between gap-3 shadow-2xs transition-all group active:scale-[0.98]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#E8F6FF] text-[#0B3D91] font-extrabold text-sm flex items-center justify-center shrink-0 group-hover:bg-[#0B3D91] group-hover:text-white transition-colors">
                  {member.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#0F2744] group-hover:text-[#0B3D91] transition-colors">
                    {member.name}
                  </div>
                  <div className="text-xs font-mono font-semibold text-slate-500 mt-0.5 tabular-nums">
                    +{member.phone}
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B3D91] bg-[#E8F6FF] border border-[#3BA7F2]/30 group-hover:bg-[#0B3D91] group-hover:text-white group-hover:border-[#0B3D91] px-2.5 py-1.5 rounded-xl transition-colors shrink-0">
                <span>WhatsApp</span>
                <ExternalLink className="w-3 h-3" />
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
    <header id="main-header" className="w-full bg-white/95 backdrop-blur-md border-b border-[#3BA7F2]/20 shadow-[0_2px_14px_rgba(11,61,145,0.06)] font-greeting transition-colors">
      <div className={`${teamMemberName ? "h-14 sm:h-20" : "h-16 sm:h-20"} w-full px-2.5 sm:px-6 lg:px-8 flex items-center justify-between gap-1.5 sm:gap-4`}>
        {/* Left Area: Official Brand Logo (always visible) + Inline Greeting on sm+ when logged in */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
          <button
            type="button"
            onClick={() => onNavigateView("home")}
            className="flex items-center gap-1.5 sm:gap-3 text-left focus:outline-none group cursor-pointer min-w-0 shrink-0"
            title="Kembali ke Laman Utama FrozenBergerak"
          >
            <div className="relative shrink-0">
              <img
                src="/logo.png"
                alt="Logo FrozenBergerak"
                className="w-8 h-8 sm:w-11 sm:h-11 object-contain group-hover:scale-105 transition-transform duration-200"
              />
              {isOffline && (
                <span
                  className="absolute -top-1 -right-1 bg-amber-500 text-white rounded-full p-0.5 shadow-xs"
                  title="Mod Luar Talian (Offline)"
                >
                  <WifiOff className="w-2.5 h-2.5" />
                </span>
              )}
            </div>

            <div className={`flex-col min-w-0 ${teamMemberName ? "flex sm:hidden xl:flex" : "flex"}`}>
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[15px] sm:text-xl lg:text-2xl font-bold tracking-tight text-[#0B3D91] group-hover:text-[#3BA7F2] transition-colors truncate">
                  Frozen<span className="text-[#3BA7F2]">Bergerak</span>
                </span>
                {isOffline && (
                  <span className="text-[9px] sm:text-[10px] font-bold bg-[#E8F6FF] text-[#0B3D91] px-1.5 py-0.5 rounded-full border border-[#3BA7F2]/40 shrink-0">
                    Offline
                  </span>
                )}
              </div>
              {!teamMemberName && (
                <span className="text-[11px] text-slate-500 font-medium hidden sm:block -mt-0.5 truncate">
                  Aneka Pilihan Frozen, Mudah, Jimat Masa &amp; Sedap
                </span>
              )}
            </div>
          </button>

          {/* Desktop / Tablet inline greeting (sm+) next to official logo */}
          {teamMemberName && (
            <button
              id="header-team-greeting-desktop"
              type="button"
              onClick={() => onNavigateView("home")}
              className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-[#3BA7F2]/25 text-left focus:outline-none group cursor-pointer min-w-0"
              title="Kembali ke Laman Utama FrozenBergerak"
            >
              <div
                className="w-10 h-10 rounded-full bg-[#E8F6FF] border border-[#3BA7F2]/30 flex items-center justify-center text-xl leading-none select-none shadow-xs group-hover:border-[#3BA7F2] transition-colors shrink-0"
                aria-hidden="true"
              >
                🧕
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="text-xs font-medium tracking-wide text-[#3BA7F2] leading-tight shrink-0">
                    Bismillah
                  </span>
                  <span className="text-[11px] font-normal text-slate-500 whitespace-nowrap truncate leading-tight">
                    Semoga dipermudahkan urusan! 🩵
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/30 text-[10px] font-bold tracking-wide shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#7FE7D6] shrink-0" aria-hidden="true" />
                  <span>{teamMemberRole === "admin" ? "Admin" : "Pasukan"}</span>
                </span>
              </div>
            </button>
          )}
        </div>

        {/* Center Search Input & Refresh Sync */}
        <div className={`${teamMemberName ? "hidden lg:flex" : "hidden md:flex"} items-center gap-2 shrink-0`}>
          <div className="relative">
            <input
              id="desktop-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeView !== "catalog" && e.target.value.trim().length > 0) {
                  onNavigateView("catalog");
                }
              }}
              placeholder="Cari produk mengikut nama, kategori..."
              className={`pl-10 pr-8 py-2 bg-[#E8F6FF] border border-[#3BA7F2]/20 rounded-full focus:ring-2 focus:ring-[#3BA7F2] focus:bg-white text-sm text-[#0F2744] placeholder-slate-400 transition-all outline-none ${
                teamMemberName ? "w-48 xl:w-56" : "w-56 lg:w-64"
              }`}
            />
            <Search className="h-4 w-4 absolute left-3.5 top-3 text-[#3BA7F2]" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-3 top-2.5 text-xs text-[#0B3D91] hover:bg-[#3BA7F2]/20 bg-white rounded-full w-4 h-4 flex items-center justify-center"
              >
                ×
              </button>
            )}
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              title="Segar semula katalog & data terkini"
              disabled={isRefreshing}
              className="p-2 text-slate-500 hover:text-[#0B3D91] hover:bg-[#E8F6FF] rounded-full transition-colors cursor-pointer active:scale-[0.98]"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#0B3D91]" : ""}`} />
            </button>
          )}
        </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
        {/* Notification Bell */}
        {onOpenNotifications && (
          <button
            type="button"
            onClick={onOpenNotifications}
            className="p-1.5 sm:p-2 text-[#0B3D91] hover:bg-[#E8F6FF] rounded-full transition-colors relative cursor-pointer shrink-0 active:scale-[0.98]"
            title="Tetapan Notifikasi Pergerakan"
          >
            <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 w-2 h-2 bg-[#3BA7F2] rounded-full ring-2 ring-white animate-pulse" />
          </button>
        )}

        {/* WhatsApp Contact Button -> Team Selector */}
        <button
          id="header-whatsapp-contact"
          type="button"
          onClick={() => setIsTeamMenuOpen(true)}
          aria-expanded={isTeamMenuOpen}
          aria-haspopup="dialog"
          title="Pilih team FrozenBergerak untuk hubungi di WhatsApp"
          className="bg-[#3BA7F2] hover:bg-[#2393e0] text-white px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full font-semibold text-xs sm:text-sm flex items-center gap-1 sm:gap-2 transition-all shadow-xs active:scale-[0.98] cursor-pointer shrink-0"
        >
          <MessageSquareQuote className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">WhatsApp</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-90 hidden sm:inline" />
        </button>

        {/* Cart Drawer Trigger */}
        <button
          id="header-cart-btn"
          type="button"
          onClick={onOpenCart}
          className="relative bg-[#0B3D91] hover:bg-[#093278] text-white px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full font-semibold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] shadow-xs cursor-pointer shrink-0"
        >
          <ShoppingBag className="h-4 w-4 text-[#7FE7D6] shrink-0" />
          <span className="hidden sm:inline">Pesanan</span>
          {totalCartCount > 0 ? (
            <span className="bg-[#7FE7D6] text-[#0B3D91] text-[10px] sm:text-[11px] font-extrabold px-1.5 sm:px-2 py-0.5 rounded-full whitespace-nowrap">
              {totalCartCount} {totalCartValue > 0 && <span className="hidden sm:inline">• {formatCurrency(totalCartValue)}</span>}
            </span>
          ) : (
            <span className="bg-white/15 text-[#E8F6FF] text-[10px] sm:text-[11px] px-1.5 py-0.5 rounded-full">
              0
            </span>
          )}
        </button>
      </div>
      </div>

      {/* Mobile integrated greeting strip inside header (avoids overlapping logo & action icons) */}
      {teamMemberName && (
        <div
          id="header-team-greeting-mobile"
          className="sm:hidden border-t border-[#3BA7F2]/15 bg-[#E8F6FF]/55 px-3 py-2 flex items-center justify-between gap-2.5"
        >
          <button
            type="button"
            onClick={() => onNavigateView("home")}
            className="flex items-center gap-2.5 min-w-0 text-left focus:outline-none cursor-pointer group active:scale-[0.98]"
            title="Kembali ke Laman Utama FrozenBergerak"
          >
            <div
              className="w-9 h-9 rounded-full bg-white border border-[#3BA7F2]/30 flex items-center justify-center text-lg leading-none select-none shadow-2xs shrink-0"
              aria-hidden="true"
            >
              🧕
            </div>
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="text-xs font-medium tracking-wide text-[#3BA7F2] leading-tight shrink-0">
                Bismillah
              </span>
              <span className="text-[11px] font-normal text-slate-500 whitespace-nowrap truncate leading-tight">
                Semoga dipermudahkan urusan! 🩵
              </span>
            </div>
          </button>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/30 text-[10px] font-bold tracking-wide shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#7FE7D6] shrink-0" aria-hidden="true" />
            <span>{teamMemberRole === "admin" ? "Admin" : "Pasukan"}</span>
          </span>
        </div>
      )}
    </header>
    {typeof document !== "undefined" && teamModal ? createPortal(teamModal, document.body) : null}
    </>
  );
};
