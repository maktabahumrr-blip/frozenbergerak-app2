import React from "react";
import { Home, ShoppingBag, Truck, Award, MessageCircle } from "lucide-react";
import { LayoutGroup, MotionConfig, motion } from "motion/react";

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
      label: "Setem Loyalti",
      icon: Award,
    },
    {
      id: "feedback" as NavView,
      label: "Aduan/Cadangan",
      icon: MessageCircle,
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id="bottom-nav-active-orb">
        <nav
          id="bottom-navigation-bar"
          aria-label="Navigasi Bawah Utama"
          className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#3BA7F2]/20 shadow-[0_-6px_22px_rgba(11,61,145,0.08)] px-1 sm:px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom,0px),0.55rem)] transition-all select-none overflow-visible"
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
                    className="flex-1 min-h-[54px] pb-1 px-0.5 flex flex-col items-center justify-end relative transition-all duration-200 cursor-pointer active:scale-[0.98] group"
                  >
                    {/* Floating Center Button (Ocean Breeze Minimalist) */}
                    <div className="relative -mt-6 flex items-center justify-center shrink-0 overflow-visible">
                      {isActive && (
                        <motion.span
                          layoutId="bottom-nav-active-circle"
                          transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-1 rounded-full bg-[#7FE7D6]/45 border border-[#3BA7F2]/40 z-0"
                        />
                      )}
                      <div
                        className={`relative z-10 w-[50px] h-[50px] sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center border-2 border-white transition-all duration-200 shrink-0 ${
                          isActive
                            ? "bg-[#0B3D91] text-white shadow-[0_8px_20px_rgba(11,61,145,0.32)]"
                            : "bg-[#3BA7F2] text-white shadow-[0_6px_16px_rgba(11,61,145,0.22)] group-hover:bg-[#0B3D91]"
                        }`}
                      >
                        <Icon
                          className="w-[22px] h-[22px] text-white shrink-0 transition-transform duration-200"
                          strokeWidth={isActive ? 2.2 : 1.9}
                        />
                        {item.hasDot && (
                          <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[#7FE7D6] animate-pulse border-2 border-white" />
                        )}
                      </div>
                    </div>

                    {/* Label cleanly below floating button with zero overlap */}
                    <span
                      className={`text-[10px] sm:text-[11px] leading-tight tracking-tight mt-1.5 whitespace-nowrap transition-colors ${
                        isActive ? "text-[#0B3D91] font-extrabold" : "text-slate-600 font-semibold"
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
                  className={`flex-1 min-h-[54px] py-1 px-0.5 rounded-xl flex flex-col items-center justify-end relative transition-all duration-200 cursor-pointer active:scale-[0.98] group ${
                    isActive
                      ? "text-[#0B3D91] font-extrabold"
                      : "text-slate-500 hover:text-[#0B3D91] font-medium"
                  }`}
                >
                  {/* Uniform minimalist line icon with sliding Ocean Breeze soft badge */}
                  <div className="relative w-9 h-8 flex items-center justify-center shrink-0 overflow-visible">
                    {isActive && (
                      <motion.span
                        layoutId="bottom-nav-active-circle"
                        transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full bg-[#E8F6FF] border border-[#3BA7F2]/30 z-0"
                      />
                    )}
                    <Icon
                      className={`relative z-10 w-[21px] h-[21px] shrink-0 transition-colors duration-200 ${
                        isActive
                          ? "text-[#0B3D91]"
                          : "text-slate-500 group-hover:text-[#0B3D91]"
                      }`}
                      strokeWidth={isActive ? 2.25 : 1.75}
                    />
                  </div>

                  {/* Label */}
                  <span
                    className={`text-[10px] sm:text-[11px] leading-tight tracking-tight mt-1 whitespace-nowrap transition-colors ${
                      isActive ? "text-[#0B3D91] font-extrabold" : "text-slate-500 font-medium"
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </LayoutGroup>
    </MotionConfig>
  );
};
