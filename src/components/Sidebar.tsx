import React from "react";
import {
  Flame,
  Cookie,
  Soup,
  Utensils,
  Fish,
  Grid,
  Sparkles,
  CheckCircle2,
  Sun,
} from "lucide-react";
import { Category } from "../types";

interface SidebarProps {
  categories: Category[];
  activeCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  showPopularOnly: boolean;
  onTogglePopularOnly: () => void;
  totalProductsCount: number;
  activePromoFilter?: "alltime" | "seasonal" | null;
  onSelectPromoFilter?: (filter: "alltime" | "seasonal" | null) => void;
}

const getCategoryIcon = (iconName: string, isActive: boolean) => {
  const iconClass = `w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-[#0B3D91]"}`;
  switch (iconName) {
    case "Flame":
      return <Flame className={iconClass} />;
    case "Cookie":
      return <Cookie className={iconClass} />;
    case "Soup":
      return <Soup className={iconClass} />;
    case "Utensils":
      return <Utensils className={iconClass} />;
    case "Fish":
      return <Fish className={iconClass} />;
    default:
      return <Grid className={iconClass} />;
  }
};

export const Sidebar: React.FC<SidebarProps> = ({
  categories,
  activeCategoryId,
  onSelectCategory,
  showPopularOnly,
  onTogglePopularOnly,
  totalProductsCount,
  activePromoFilter,
  onSelectPromoFilter,
}) => {
  const handleSelectNormalCategory = (catId: string) => {
    if (showPopularOnly) onTogglePopularOnly();
    if (onSelectPromoFilter) onSelectPromoFilter(null);
    onSelectCategory(catId);
  };

  return (
    <aside
      id="sleek-sidebar"
      aria-label="Navigasi Kategori Katalog"
      className="w-[88px] sm:w-[136px] md:w-48 lg:w-60 shrink-0 sticky top-16 sm:top-20 self-start max-h-[calc(100dvh-8.25rem)] sm:max-h-[calc(100dvh-9.5rem)] overflow-y-auto overscroll-contain bg-[#E8F6FF]/85 border-r border-[#3BA7F2]/20 flex flex-col scrollbar-none select-none"
    >
      {/* Promo Shortcuts (Compact on mobile, labeled on desktop) */}
      {onSelectPromoFilter && (
        <div className="p-1.5 sm:p-2.5 lg:p-3.5 border-b border-[#3BA7F2]/20 space-y-1.5">
          <h3 className="hidden lg:block text-[11px] font-bold text-[#0B3D91]/60 uppercase tracking-wider px-1 mb-1">
            Promosi Khas
          </h3>

          <button
            type="button"
            id="sidebar-alltime-promo-filter"
            onClick={() =>
              onSelectPromoFilter(activePromoFilter === "alltime" ? null : "alltime")
            }
            className={`w-full rounded-xl px-1.5 py-2 lg:px-3 lg:py-2.5 flex flex-col lg:flex-row items-center lg:justify-between gap-1 lg:gap-2 transition-all cursor-pointer active:scale-[0.98] ${
              activePromoFilter === "alltime"
                ? "bg-[#0B3D91] text-white shadow-xs"
                : "bg-white text-[#0B3D91] border border-[#3BA7F2]/25 hover:bg-white/90 hover:border-[#3BA7F2]"
            }`}
          >
            <div className="flex flex-col lg:flex-row items-center gap-1 lg:gap-2 min-w-0">
              <Flame
                className={`w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0 ${
                  activePromoFilter === "alltime" ? "text-[#7FE7D6]" : "text-[#3BA7F2]"
                }`}
              />
              <span className="text-[10px] sm:text-[11px] lg:text-xs font-extrabold leading-tight text-center lg:text-left lg:truncate">
                All Time Promo
              </span>
            </div>
            <span
              className={`hidden lg:inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                activePromoFilter === "alltime"
                  ? "bg-[#7FE7D6] text-[#0B3D91]"
                  : "bg-[#E8F6FF] text-[#0B3D91]"
              }`}
            >
              HOT
            </span>
          </button>

          <button
            type="button"
            id="sidebar-seasonal-promo-filter"
            onClick={() =>
              onSelectPromoFilter(activePromoFilter === "seasonal" ? null : "seasonal")
            }
            className={`w-full rounded-xl px-1.5 py-2 lg:px-3 lg:py-2.5 flex flex-col lg:flex-row items-center lg:justify-between gap-1 lg:gap-2 transition-all cursor-pointer active:scale-[0.98] ${
              activePromoFilter === "seasonal"
                ? "bg-[#3BA7F2] text-white shadow-xs"
                : "bg-white text-[#0B3D91] border border-[#3BA7F2]/25 hover:bg-white/90 hover:border-[#3BA7F2]"
            }`}
          >
            <div className="flex flex-col lg:flex-row items-center gap-1 lg:gap-2 min-w-0">
              <Sun
                className={`w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0 ${
                  activePromoFilter === "seasonal" ? "text-white" : "text-[#3BA7F2]"
                }`}
              />
              <span className="text-[10px] sm:text-[11px] lg:text-xs font-extrabold leading-tight text-center lg:text-left lg:truncate">
                Tawaran Terhad
              </span>
            </div>
            <span
              className={`hidden lg:inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                activePromoFilter === "seasonal"
                  ? "bg-white text-[#0B3D91]"
                  : "bg-[#7FE7D6]/40 text-[#0B3D91]"
              }`}
            >
              NEW
            </span>
          </button>
        </div>
      )}

      {/* Main Vertical Category List (Tealive-style scrollable sidebar) */}
      <nav aria-label="Senarai Kategori Produk" className="p-1.5 sm:p-2.5 lg:p-3.5 flex flex-col gap-1">
        <h3 className="hidden lg:block text-[11px] font-bold text-[#0B3D91]/60 uppercase tracking-wider px-1 mb-1">
          Kategori Produk
        </h3>

        {(categories || []).map((cat) => {
          if (!cat) return null;
          const catId = cat.id || "";
          const catName = catId === "all" ? "Semua Produk" : cat.name || "Kategori";
          const isActive = activeCategoryId === catId && !showPopularOnly && !activePromoFilter;
          const displayCount =
            typeof cat.count === "number"
              ? cat.count
              : catId === "all"
              ? totalProductsCount
              : undefined;

          return (
            <button
              key={catId || catName}
              id={`sidebar-cat-${catId}`}
              type="button"
              onClick={() => handleSelectNormalCategory(catId)}
              aria-current={isActive ? "true" : undefined}
              className={`w-full rounded-xl px-1.5 py-2.5 sm:px-2.5 lg:px-3 flex flex-col lg:flex-row items-center lg:justify-between gap-1 lg:gap-2 transition-all cursor-pointer active:scale-[0.98] ${
                isActive
                  ? "bg-white text-[#0B3D91] shadow-xs ring-1 ring-[#3BA7F2]/40 font-extrabold"
                  : "text-slate-600 hover:bg-white/80 hover:text-[#0B3D91] font-semibold"
              }`}
            >
              <div className="flex flex-col lg:flex-row items-center gap-1 lg:gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 lg:w-7 lg:h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    isActive ? "bg-[#0B3D91] text-white shadow-2xs" : "bg-white text-[#0B3D91] border border-[#3BA7F2]/20"
                  }`}
                >
                  {getCategoryIcon(cat.icon || "Grid", isActive)}
                </span>
                <span className="text-[10px] sm:text-[11px] lg:text-xs leading-tight text-center lg:text-left break-words lg:truncate max-w-full">
                  {catName}
                </span>
              </div>

              {displayCount !== undefined && (
                <span
                  className={`text-[9px] lg:text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full shrink-0 ${
                    isActive
                      ? "bg-[#E8F6FF] text-[#0B3D91]"
                      : "bg-white/80 text-slate-600 hidden lg:inline-block"
                  }`}
                >
                  {displayCount}
                </span>
              )}
            </button>
          );
        })}

        {/* Popular filter button */}
        <button
          type="button"
          id="sidebar-popular-filter"
          onClick={() => {
            if (onSelectPromoFilter) onSelectPromoFilter(null);
            onTogglePopularOnly();
          }}
          className={`w-full rounded-xl px-1.5 py-2.5 sm:px-2.5 lg:px-3 flex flex-col lg:flex-row items-center lg:justify-between gap-1 lg:gap-2 transition-all cursor-pointer active:scale-[0.98] mt-1 ${
            showPopularOnly
              ? "bg-white text-[#0B3D91] shadow-xs ring-1 ring-[#7FE7D6] font-extrabold"
              : "text-slate-600 hover:bg-white/80 hover:text-[#0B3D91] font-semibold"
          }`}
        >
          <div className="flex flex-col lg:flex-row items-center gap-1 lg:gap-2.5 min-w-0">
            <span
              className={`w-6 h-6 lg:w-7 lg:h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                showPopularOnly ? "bg-[#0B3D91] text-[#7FE7D6]" : "bg-[#7FE7D6]/40 text-[#0B3D91]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
            </span>
            <span className="text-[10px] sm:text-[11px] lg:text-xs leading-tight text-center lg:text-left">
              Paling Laris
            </span>
          </div>
        </button>
      </nav>

      {/* Desktop Halal Note */}
      <div className="hidden lg:block mt-auto p-3.5 pt-2">
        <div className="p-3.5 bg-white rounded-xl border border-[#3BA7F2]/20 text-slate-700 space-y-1.5 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B3D91]">
            <CheckCircle2 className="w-4 h-4 text-[#3BA7F2] shrink-0" />
            <span>Jaminan 100% Halal</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Bersih, suci &amp; selamat untuk seisi keluarga.
          </p>
        </div>
      </div>
    </aside>
  );
};
