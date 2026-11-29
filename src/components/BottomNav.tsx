import React from "react";
import { 
  Home, 
  ShoppingBag, 
  Truck, 
  Award, 
  MessageCircle 
} from "lucide-react";

export type NavView = "home" | "catalog" | "schedule" | "loyalty" | "feedback";

interface BottomNavProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  productsCount?: number;
  hasActiveSchedule?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeView,
  onSelectView,
  productsCount,
  hasActiveSchedule = false,
}) => {
  const navItems = [
    {
      id: "home" as NavView,
      label: "Utama",
      icon: Home,
    },
    {
      id: "catalog" as NavView,
      label: "Katalog",
      icon: ShoppingBag,
      badge: productsCount !== undefined && productsCount > 0 ? `${productsCount}` : undefined,
    },
    {
      id: "schedule" as NavView,
      label: "Jadual",
      icon: Truck,
      hasDot: hasActiveSchedule,
    },
    {
      id: "loyalty" as NavView,
      label: "Stamp Loyalti",
      icon: Award,
    },
    {
      id: "feedback" as NavView,
      label: "Aduan/Cadangan",
      icon: MessageCircle,
    },
  ];

  return (
    <nav
      id="bottom-navigation-bar"
      aria-label="Navigasi Bawah Utama"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-sky-100 shadow-[0_-4px_20px_rgba(37,99,235,0.08)] px-1.5 sm:px-2 pt-1 pb-[max(env(safe-area-inset-bottom,0px),0.5rem)] transition-all select-none overflow-visible"
    >
      <div className="max-w-lg mx-auto flex items-end justify-around gap-0.5 sm:gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          const isCenterFeature = item.id === "schedule";

          if (isCenterFeature) {
            return (
              <button
                key={item.id}
                id={`bottom-nav-btn-${item.id}`}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="flex-1 min-h-[50px] pb-1.5 px-0.5 flex flex-col items-center justify-end relative transition-all duration-200 cursor-pointer active:scale-95 group"
              >
                {/* Raised Center Circular Button (FamilyMart-style) */}
                <div
                  className={`relative w-[54px] h-[54px] -mt-6 rounded-full flex items-center justify-center border-[3px] border-white transition-all duration-200 shrink-0 ${
                    isActive
                      ? "bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-white shadow-[0_8px_22px_rgba(37,99,235,0.45)] scale-105 ring-2 ring-blue-200/80"
                      : "bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-[0_6px_16px_rgba(37,99,235,0.34)] group-hover:shadow-[0_8px_20px_rgba(37,99,235,0.42)] group-hover:scale-[1.03]"
                  }`}
                >
                  <Icon
                    className={`w-6 h-6 text-white shrink-0 transition-transform duration-200 ${
                      isActive ? "scale-105 stroke-[2.3]" : "stroke-[2.1]"
                    }`}
                  />
                  {item.hasDot && (
                    <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse border-2 border-white" />
                  )}
                </div>

                {/* Label aligned with other tabs */}
                <span
                  className={`text-[10px] sm:text-[11px] leading-tight tracking-tight mt-1 whitespace-nowrap ${
                    isActive ? "text-blue-700 font-extrabold" : "text-blue-600 font-bold"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              id={`bottom-nav-btn-${item.id}`}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={`flex-1 min-h-[50px] py-1.5 px-0.5 rounded-2xl flex flex-col items-center justify-end relative transition-all duration-200 cursor-pointer active:scale-95 ${
                isActive
                  ? "text-blue-600 bg-gradient-to-b from-sky-50/90 to-blue-50/70 font-bold shadow-2xs"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-50/80 font-medium"
              }`}
            >
              {/* Active Indicator Bar */}
              {isActive && (
                <span className="absolute -top-1 w-7 h-1 bg-gradient-to-r from-blue-600 to-sky-500 rounded-full shadow-xs" />
              )}

              {/* Uniform Icon Container */}
              <div className="relative w-6 h-6 flex items-center justify-center shrink-0 overflow-visible">
                <Icon
                  className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                    isActive ? "scale-110 stroke-[2.2]" : "stroke-[1.9]"
                  }`}
                />
              </div>

              {/* Label */}
              <span
                className={`text-[10px] sm:text-[11px] leading-tight tracking-tight mt-1 whitespace-nowrap ${
                  isActive ? "text-blue-700 font-extrabold" : "text-slate-600"
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
