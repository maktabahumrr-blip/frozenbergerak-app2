import React from "react";
import { Truck } from "lucide-react";
import { LayoutGroup, MotionConfig, motion } from "motion/react";

export type NavView = "home" | "catalog" | "schedule" | "loyalty" | "feedback";

interface BottomNavProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  productsCount?: number;
  hasActiveSchedule?: boolean;
}

interface NavIconProps {
  className?: string;
}

/** 1. Utama: Ikon rumah berwarna biru glossy dengan rumah putih di tengah */
const UtamaNavIcon: React.FC<NavIconProps> = ({ className = "w-6 h-6" }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="fb-nav-home-bg" x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="55%" stopColor="#2563EB" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
      <linearGradient id="fb-nav-home-gloss" x1="16" y1="3" x2="16" y2="15" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
    </defs>
    {/* Blue glossy 3D rounded badge */}
    <rect x="2" y="2.5" width="28" height="28" rx="8.5" fill="#1E40AF" />
    <rect x="2" y="1.5" width="28" height="27.5" rx="8.5" fill="url(#fb-nav-home-bg)" stroke="#93C5FD" strokeOpacity="0.6" strokeWidth="0.9" />
    <path d="M5.5 7.5C5.5 5 7.5 3.2 10.2 3.2H21.8C24.5 3.2 26.5 5 26.5 7.5C26.5 10.8 21.8 12.2 16 12.2C10.2 12.2 5.5 10.8 5.5 7.5Z" fill="url(#fb-nav-home-gloss)" />
    {/* White house silhouette in center */}
    <path
      d="M16 7.4L7.7 14.3C7.2 14.7 7.5 15.5 8.1 15.5H9.8V22.2C9.8 22.9 10.4 23.5 11.1 23.5H14V18.9C14 18.2 14.5 17.7 15.2 17.7H16.8C17.5 17.7 18 18.2 18 18.9V23.5H20.9C21.6 23.5 22.2 22.9 22.2 22.2V15.5H23.9C24.5 15.5 24.8 14.7 24.3 14.3L16 7.4Z"
      fill="#FFFFFF"
    />
  </svg>
);

/** 2. Katalog: Troli belanja berwarna dengan beg belanja & bintang (tiada teks SHOP NOW / tiada watermark) */
const KatalogNavIcon: React.FC<NavIconProps> = ({ className = "w-6 h-6" }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="fb-nav-bag-front" x1="17" y1="7" x2="17" y2="19" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FB923C" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
      <linearGradient id="fb-nav-bag-back" x1="12" y1="6" x2="12" y2="17" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
      <linearGradient id="fb-nav-cart-body" x1="16" y1="12" x2="16" y2="23" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="fb-nav-cart-star" x1="23" y1="2" x2="23" y2="12" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
    {/* Blue shopping bag behind */}
    <rect x="8.8" y="8" width="7.2" height="8.5" rx="1.6" fill="url(#fb-nav-bag-back)" />
    <path d="M10.7 8V6.9C10.7 6 11.4 5.3 12.4 5.3C13.3 5.3 14.1 6 14.1 6.9V8" stroke="#0369A1" strokeWidth="1.3" strokeLinecap="round" />
    {/* Coral shopping bag in front */}
    <rect x="13.2" y="9.2" width="8.6" height="9.2" rx="1.8" fill="url(#fb-nav-bag-front)" />
    <path d="M15.4 9.2V7.9C15.4 6.9 16.3 6 17.5 6C18.7 6 19.6 6.9 19.6 7.9V9.2" stroke="#9A3412" strokeWidth="1.3" strokeLinecap="round" />
    {/* Golden star */}
    <path
      d="M23.8 2.6L25 5L27.7 5.4L25.7 7.3L26.2 10L23.8 8.7L21.4 10L21.9 7.3L19.9 5.4L22.6 5L23.8 2.6Z"
      fill="url(#fb-nav-cart-star)"
      stroke="#D97706"
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    {/* Cart handle & basket */}
    <path
      d="M3.2 6.8H6.1C6.8 6.8 7.3 7.3 7.5 7.9L9.8 19.3C10 20.1 10.7 20.6 11.5 20.6H23.7"
      stroke="#1D4ED8"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8.5 12.5H26.4C27.2 12.5 27.8 13.3 27.5 14.1L25.6 19.5C25.3 20.2 24.7 20.6 23.9 20.6H10.6L8.5 12.5Z"
      fill="url(#fb-nav-cart-body)"
      fillOpacity="0.92"
      stroke="#1E40AF"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    {/* Basket grid gloss lines */}
    <path d="M12.5 14.5H24.6M13.5 17.4H23.6" stroke="#EFF6FF" strokeOpacity="0.7" strokeWidth="1.1" strokeLinecap="round" />
    {/* Wheels */}
    <circle cx="12.2" cy="25.2" r="2.4" fill="#1E3A8A" />
    <circle cx="12.2" cy="25.2" r="0.9" fill="#DBEAFE" />
    <circle cx="22.8" cy="25.2" r="2.4" fill="#1E3A8A" />
    <circle cx="22.8" cy="25.2" r="0.9" fill="#DBEAFE" />
  </svg>
);

/** 4. Stamp Loyalti: Lencana/pingat bulat dengan bintang di tengah dan riben di bawah */
const LoyaltyNavIcon: React.FC<NavIconProps> = ({ className = "w-6 h-6" }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="fb-nav-ribbon-l" x1="11" y1="18" x2="11" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
      <linearGradient id="fb-nav-ribbon-r" x1="21" y1="18" x2="21" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="fb-nav-medal-ring" x1="16" y1="2" x2="16" y2="23" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id="fb-nav-medal-disc" x1="16" y1="5" x2="16" y2="20" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    {/* Two ribbons hanging underneath */}
    <path
      d="M9.2 18.2L7.2 29.2L11.4 26.8L14.5 29.6L15.4 19.2L9.2 18.2Z"
      fill="url(#fb-nav-ribbon-l)"
      stroke="#1E40AF"
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      d="M22.8 18.2L24.8 29.2L20.6 26.8L17.5 29.6L16.6 19.2L22.8 18.2Z"
      fill="url(#fb-nav-ribbon-r)"
      stroke="#1E40AF"
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    {/* Round medal outer & inner discs */}
    <circle cx="16" cy="12.6" r="10.2" fill="url(#fb-nav-medal-ring)" stroke="#B45309" strokeWidth="0.9" />
    <circle cx="16" cy="12.6" r="7.4" fill="url(#fb-nav-medal-disc)" />
    {/* Top gloss shine */}
    <path d="M10.5 7.4C12 5.9 14 5.2 16 5.2C18 5.2 20 5.9 21.5 7.4" stroke="#FEF9C3" strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round" />
    {/* Crisp star in center */}
    <path
      d="M16 6.8L17.7 10.3L21.5 10.8L18.7 13.5L19.4 17.3L16 15.5L12.6 17.3L13.3 13.5L10.5 10.8L14.3 10.3L16 6.8Z"
      fill="#FFFFFF"
      stroke="#FEF08A"
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
  </svg>
);

/** 5. Aduan: Gelembung perbualan merah/merah jambu dengan tanda seru (!) tanpa latar belakang petak */
const AduanNavIcon: React.FC<NavIconProps> = ({ className = "w-6 h-6" }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="fb-nav-aduan-bg" x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FB7185" />
        <stop offset="55%" stopColor="#F43F5E" />
        <stop offset="100%" stopColor="#E11D48" />
      </linearGradient>
      <linearGradient id="fb-nav-aduan-gloss" x1="15" y1="4.5" x2="15" y2="14" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.4" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
    </defs>
    {/* Speech bubble body with bottom-left tail */}
    <path
      d="M16 3.5C8.9 3.5 3.2 8.2 3.2 14.1C3.2 17.1 4.7 19.9 7.2 21.8L5.6 27.6C5.4 28.2 6.1 28.7 6.7 28.4L12.4 25.1C13.6 25.4 14.8 25.5 16 25.5C23.1 25.5 28.8 20.8 28.8 14.9C28.8 8.2 23.1 3.5 16 3.5Z"
      fill="url(#fb-nav-aduan-bg)"
      stroke="#BE123C"
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    {/* Soft glossy highlight */}
    <ellipse cx="15.5" cy="8.2" rx="8.6" ry="3.2" fill="url(#fb-nav-aduan-gloss)" />
    {/* Crisp white exclamation mark (!) */}
    <rect x="14.3" y="8.6" width="3.4" height="8.8" rx="1.7" fill="#FFFFFF" />
    <circle cx="16" cy="20.4" r="1.9" fill="#FFFFFF" />
  </svg>
);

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
      icon: UtamaNavIcon,
    },
    {
      id: "catalog" as NavView,
      label: "Katalog",
      icon: KatalogNavIcon,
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
      icon: LoyaltyNavIcon,
    },
    {
      id: "feedback" as NavView,
      label: "Aduan/Cadangan",
      icon: AduanNavIcon,
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id="bottom-nav-active-orb">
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
                    className="flex-1 min-h-[52px] pb-1.5 px-0.5 flex flex-col items-center justify-end relative transition-all duration-200 cursor-pointer active:scale-95 group"
                  >
                    {/* Raised Center Circular Button (FamilyMart-style) */}
                    <div className="relative -mt-6 flex items-center justify-center shrink-0 overflow-visible">
                      {isActive && (
                        <motion.span
                          layoutId="bottom-nav-active-circle"
                          transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-[5px] rounded-full bg-gradient-to-br from-sky-200/85 via-blue-200/75 to-white border border-blue-300/70 shadow-[0_6px_18px_rgba(37,99,235,0.24)] z-0"
                        />
                      )}
                      <div
                        className={`relative z-10 w-[54px] h-[54px] rounded-full flex items-center justify-center border-[3px] border-white transition-all duration-200 shrink-0 ${
                          isActive
                            ? "bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-white shadow-[0_8px_22px_rgba(37,99,235,0.45)] scale-105"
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
                    </div>

                    {/* Label aligned with other tabs */}
                    <span
                      className={`text-[10px] sm:text-[11px] leading-tight tracking-tight mt-2 whitespace-nowrap ${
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
                  className={`flex-1 min-h-[52px] py-1.5 px-0.5 rounded-2xl flex flex-col items-center justify-end relative transition-colors duration-200 cursor-pointer active:scale-95 group ${
                    isActive
                      ? "text-blue-700 font-bold"
                      : "text-slate-500 hover:text-slate-800 hover:bg-sky-50/50 font-medium"
                  }`}
                >
                  {/* Uniform Icon Container with dynamic sliding soft circle behind active icon */}
                  <div className="relative w-9 h-9 flex items-center justify-center shrink-0 overflow-visible">
                    {isActive && (
                      <motion.span
                        layoutId="bottom-nav-active-circle"
                        transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-br from-sky-100/95 via-blue-100/80 to-white border border-blue-200/80 shadow-[0_3px_10px_rgba(37,99,235,0.16)] z-0"
                      />
                    )}
                    <Icon
                      className={`relative z-10 w-[25px] h-[25px] shrink-0 transition-transform duration-200 ${
                        isActive
                          ? "scale-105 drop-shadow-[0_2px_5px_rgba(37,99,235,0.2)]"
                          : "opacity-90 group-hover:opacity-100"
                      }`}
                    />
                  </div>

                  {/* Label */}
                  <span
                    className={`text-[10px] sm:text-[11px] leading-tight tracking-tight mt-0.5 whitespace-nowrap ${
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
      </LayoutGroup>
    </MotionConfig>
  );
};
