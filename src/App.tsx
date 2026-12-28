/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from "react";
import { 
  Search, 
  AlertCircle, 
  RefreshCw, 
  Sparkles, 
  WifiOff, 
  ArrowLeft,
  Flame,
  Sun,
  LayoutGrid,
  List
} from "lucide-react";
import { Product, Category, CartItem, StoreConfig, PromoItem, BannerItem } from "./types";
import {
  fetchLiveCatalog,
  fetchLivePromos,
  fetchLiveSeasonalPromos,
  fetchLiveBanners,
  readCachedPromos,
  readCachedBanners,
  buildCategoriesFromProducts,
  isPromoActiveStatus
} from "./data/catalogData";
import { Navbar } from "./components/Navbar";
import { Sidebar } from "./components/Sidebar";
import { ProductCard } from "./components/ProductCard";
import { ProductModal } from "./components/ProductModal";
import { isProductPriceHidden } from "./utils/formatters";
import { CartDrawer } from "./components/CartDrawer";
import { Footer } from "./components/Footer";
import { InstallPwaBanner } from "./components/InstallPwaBanner";
import { HomeDashboard } from "./components/HomeDashboard";
import { ScheduleView } from "./components/ScheduleView";
import { LoyaltyView } from "./components/LoyaltyView";
import { FeedbackView } from "./components/FeedbackView";
import { BottomNav, NavView } from "./components/BottomNav";
import { FeedbackModal } from "./components/FeedbackModal";
import { TeamScheduleModal } from "./components/TeamScheduleModal";
import { SlotBookingModal } from "./components/SlotBookingModal";
import { AnimatedNotificationBanner, LiveNotificationPayload } from "./components/AnimatedNotificationBanner";
import { subscribeToFcmForegroundMessages } from "./lib/firebase";
import { syncExistingFcmSubscription } from "./utils/pushNotifications";
import { syncNotiSolatData, checkAndTriggerDuePrayerNotification } from "./utils/notiSolat";
import { usePWA } from "./hooks/usePWA";
import { SplashScreen } from "./components/SplashScreen";

interface LoggedInMemberInfo {
  name: string;
  role: "admin" | "team";
}

const ACTIVE_VIEW_STORAGE_KEY = "frozenbergerak_active_view";
const CATALOG_VIEW_MODE_STORAGE_KEY = "frozenbergerak_catalog_view_mode";
const VALID_NAV_VIEWS: NavView[] = ["home", "catalog", "schedule", "loyalty", "feedback"];

function isValidNavView(val: unknown): val is NavView {
  return typeof val === "string" && (VALID_NAV_VIEWS as string[]).includes(val);
}

function resolveInitialView(): NavView {
  try {
    if (typeof window !== "undefined") {
      const hash = window.location.hash;
      if (hash === "#section-jadual-pergerakan" || hash === "#jadual" || hash === "#schedule") return "schedule";
      if (hash === "#loyalti" || hash === "#loyalty" || hash.startsWith("#loyalti?") || hash.startsWith("#loyalty?")) return "loyalty";
      if (hash === "#aduan" || hash === "#feedback") return "feedback";
      if (hash === "#katalog" || hash === "#catalog") return "catalog";
      if (hash === "#utama" || hash === "#home") return "home";

      const saved = window.localStorage?.getItem(ACTIVE_VIEW_STORAGE_KEY);
      if (isValidNavView(saved)) {
        return saved;
      }
    }
  } catch {}
  return "home";
}

function resolveLoggedInMember(): LoggedInMemberInfo | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const rawUser = localStorage.getItem("fb_auth_user");
    const rawToken = localStorage.getItem("fb_auth_token");
    if (!rawUser || !rawToken) return null;

    const parsed = JSON.parse(rawUser);
    if (!parsed || !parsed.email) return null;

    const emailLower = String(parsed.email || "").trim().toLowerCase();
    const localPart = emailLower.split("@")[0] || "";
    const isAdmin = parsed.role === "admin" || emailLower === "maktabahumrr@gmail.com";

    if (parsed.role !== "team" && !isAdmin) return null;

    const rawName = String(parsed.name || "").trim();

    if (isAdmin) {
      const looksLikeRawEmail =
        !rawName ||
        rawName.includes("@") ||
        rawName.toLowerCase() === localPart ||
        rawName.toLowerCase() === "maktabahumrr";

      return {
        name: looksLikeRawEmail ? "Admin" : rawName,
        role: "admin",
      };
    }

    const combined = `${rawName.toLowerCase()} ${emailLower}`;

    if (combined.includes("nazihah") || combined.includes("izyan") || combined.includes("anaghurabak")) {
      return { name: "Nazihah", role: "team" };
    }
    if (combined.includes("ahda")) {
      return { name: "Ahda", role: "team" };
    }
    if (combined.includes("husna") || combined.includes("ummuanas")) {
      return { name: "Husna", role: "team" };
    }
    if (combined.includes("alia")) {
      return { name: "Alia", role: "team" };
    }

    if (rawName && !rawName.includes("@")) {
      return { name: rawName, role: "team" };
    }
    const formattedLocal = localPart
      ? localPart.charAt(0).toUpperCase() + localPart.slice(1)
      : "Pasukan";
    return { name: formattedLocal, role: "team" };
  } catch {
    return null;
  }
}

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [promos, setPromos] = useState<PromoItem[]>(() => readCachedPromos("cached_all_time_promos"));
  const [seasonalPromos, setSeasonalPromos] = useState<PromoItem[]>(() => readCachedPromos("cached_seasonal_promos"));
  const [banners, setBanners] = useState<BannerItem[]>(() => readCachedBanners());
  const [loggedInMember, setLoggedInMember] = useState<LoggedInMemberInfo | null>(() => resolveLoggedInMember());
  const [stampCount] = useState<number>(() => {
    try {
      const saved = typeof window !== "undefined" && window.localStorage
        ? Number(localStorage.getItem("frozenbergerak_stamp_count"))
        : NaN;
      return Number.isFinite(saved) && saved >= 0 ? Math.min(10, saved) : 3;
    } catch {
      return 3;
    }
  });
  const [storeConfig, setStoreConfig] = useState<StoreConfig | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [isSplashFadingOut, setIsSplashFadingOut] = useState<boolean>(false);
  const splashStartRef = useRef<number>(Date.now());
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      setIsSplashFadingOut(true);
    }, 1500);
    return () => clearTimeout(safetyTimer);
  }, []);

  useEffect(() => {
    if (loading) return;
    const elapsed = Date.now() - splashStartRef.current;
    const delay = Math.max(0, 700 - elapsed);
    const timer = setTimeout(() => {
      setIsSplashFadingOut(true);
    }, delay);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    if (!isSplashFadingOut) return;
    const hideTimer = setTimeout(() => {
      setShowSplash(false);
    }, 320);
    return () => clearTimeout(hideTimer);
  }, [isSplashFadingOut]);

  // Team Approvals Live Sync State across all devices
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [pendingApprovalsList, setPendingApprovalsList] = useState<any[]>([]);
  const [isAdminTeamModalOpen, setIsAdminTeamModalOpen] = useState<boolean>(false);
  const [adminTeamModalTab, setAdminTeamModalTab] = useState<"manage" | "approvals" | "roles" | "password" | "sheets">("approvals");

  // Active View State: 5 Views (home | catalog | schedule | loyalty | feedback), persisted across reloads
  const [activeView, setActiveView] = useState<NavView>(() => resolveInitialView());

  // Feedback & Slot Booking Modal State
  const [isFeedbackOpen, setIsFeedbackOpen] = useState<boolean>(false);
  const [isSlotBookingOpen, setIsSlotBookingOpen] = useState<boolean>(false);

  // Live Animated Push Notification Banner State (Vehicle Moving Animation)
  const [liveNotification, setLiveNotification] = useState<LiveNotificationPayload | null>(null);

  // PWA Capabilities & Lifecycle
  const { isInstallable, isInstalled, isOffline, isIOS, promptInstall } = usePWA();
  const [installGuideMode, setInstallGuideMode] = useState<"ios" | "browser" | null>(null);

  const handleRequestInstall = async (): Promise<boolean> => {
    setInstallGuideMode(isIOS ? "ios" : "browser");
    return false;
  };

  // Filters & Search
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");
  const [activePromoFilter, setActivePromoFilter] = useState<"alltime" | "seasonal" | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showPopularOnly, setShowPopularOnly] = useState<boolean>(false);
  const [catalogViewMode, setCatalogViewMode] = useState<"grid" | "list">(() => {
    try {
      const saved =
        typeof window !== "undefined" && window.localStorage
          ? localStorage.getItem(CATALOG_VIEW_MODE_STORAGE_KEY)
          : null;
      return saved === "list" ? "list" : "grid";
    } catch {
      return "grid";
    }
  });

  useEffect(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        localStorage.setItem(CATALOG_VIEW_MODE_STORAGE_KEY, catalogViewMode);
      }
    } catch {}
  }, [catalogViewMode]);

  // Cart & Modals
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem("frozenbergerak_cart");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  };

  // Persist active tab/view to localStorage and keep URL hash in sync across reloads
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, activeView);
      }
      if (typeof window !== "undefined" && window.history?.replaceState) {
        const currentHash = window.location.hash;
        const hashMap: Record<NavView, string> = {
          home: "#utama",
          catalog: "#katalog",
          schedule: "#jadual",
          loyalty: "#loyalti",
          feedback: "#aduan",
        };
        const targetHash = hashMap[activeView];
        const keepScheduleDeepLink =
          activeView === "schedule" &&
          (currentHash === "#section-jadual-pergerakan" || currentHash === "#schedule");
        const keepLoyaltyDeepLink =
          activeView === "loyalty" &&
          (currentHash.startsWith("#loyalti?") || currentHash.startsWith("#loyalty?"));
        if (!keepScheduleDeepLink && !keepLoyaltyDeepLink && currentHash !== targetHash) {
          const nextUrl =
            activeView === "home" && !currentHash
              ? window.location.pathname + window.location.search
              : `${window.location.pathname}${window.location.search}${targetHash}`;
          window.history.replaceState(null, "", nextUrl);
        }
      }
    } catch {}
  }, [activeView]);

  // Listen to hash for direct deep-linking from Push Notifications (e.g. /#jadual)
  useEffect(() => {
    const handleHashCheck = () => {
      const hash = window.location.hash;
      if (hash === "#section-jadual-pergerakan" || hash === "#jadual" || hash === "#schedule") {
        setActiveView("schedule");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash === "#loyalti" || hash === "#loyalty" || hash.startsWith("#loyalti?") || hash.startsWith("#loyalty?")) {
        setActiveView("loyalty");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash === "#aduan" || hash === "#feedback") {
        setActiveView("feedback");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash === "#katalog" || hash === "#catalog") {
        setActiveView("catalog");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash === "#utama" || hash === "#home") {
        setActiveView("home");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };

    handleHashCheck();
    window.addEventListener("hashchange", handleHashCheck);
    return () => window.removeEventListener("hashchange", handleHashCheck);
  }, []);

  // Listen to Service Worker messages and custom live notifications to show the moving Frozen vehicle
  useEffect(() => {
    let lastSwPushAt = 0;

    const handleSWMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "NAVIGATE_VIEW") {
        const view = event.data.view;
        if (view === "schedule" || view === "catalog" || view === "loyalty" || view === "feedback" || view === "home") {
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }
      if (event.data && event.data.type === "PUSH_NOTIFICATION_RECEIVED" && event.data.payload) {
        lastSwPushAt = Date.now();
        setLiveNotification({
          id: String(Date.now()),
          title: event.data.payload.title || "FrozenBergerak 📍 Jadual Pergerakan",
          body: event.data.payload.body || "Sila semak jadual pergerakan terkini!",
          url: event.data.payload.url || "/#section-jadual-pergerakan",
          timestamp: Date.now()
        });
      }
    };

    const handleCustomLiveNotification = (event: CustomEvent<LiveNotificationPayload>) => {
      if (event.detail) {
        setLiveNotification({
          ...event.detail,
          id: String(Date.now())
        });
      }
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSWMessage);
    }
    window.addEventListener("frozen_live_notification" as any, handleCustomLiveNotification as EventListener);

    let unsubscribeFcm: (() => void) | null = null;
    subscribeToFcmForegroundMessages((payload) => {
      const notifTitle = payload?.notification?.title || payload?.data?.title || "FrozenBergerak 📍 Kemaskini Terkini";
      const notifBody = payload?.notification?.body || payload?.data?.body || "Sila semak jadual pergerakan pasukan hari ini.";
      const notifUrl = payload?.data?.url || "/#section-jadual-pergerakan";
      const notifTag = payload?.data?.tag || `frozenbergerak-fg-${Date.now()}`;

      setLiveNotification({
        id: String(Date.now()),
        title: notifTitle,
        body: notifBody,
        url: notifUrl,
        timestamp: Date.now()
      });

      // If SW push event didn't already show an OS notification in the last 3s, display one with sound (silent: false)
      if (
        Date.now() - lastSwPushAt > 3000 &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        const showOptions: NotificationOptions = {
          body: notifBody,
          icon: "/icons/icon-192.png",
          badge: "/icons/icon-192.png",
          tag: notifTag,
          silent: false,
          data: { url: notifUrl }
        };
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker
            .getRegistration()
            .then((reg) => {
              if (reg && reg.showNotification) {
                return reg.showNotification(notifTitle, {
                  ...showOptions,
                  renotify: true,
                  vibrate: [200, 100, 200]
                } as NotificationOptions);
              }
              new Notification(notifTitle, showOptions);
            })
            .catch(() => {
              try {
                new Notification(notifTitle, showOptions);
              } catch {}
            });
        } else {
          try {
            new Notification(notifTitle, showOptions);
          } catch {}
        }
      }
    }).then((unsub) => {
      unsubscribeFcm = unsub;
    });

    syncExistingFcmSubscription().catch(() => {});

    return () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSWMessage);
      }
      window.removeEventListener("frozen_live_notification" as any, handleCustomLiveNotification as EventListener);
      if (unsubscribeFcm) unsubscribeFcm();
    };
  }, []);

  // Offline-capable 5-waktu Solat notification sync & scheduler
  useEffect(() => {
    let active = true;

    const runSyncAndCheck = async () => {
      try {
        await syncNotiSolatData();
      } catch {}
      if (active) {
        checkAndTriggerDuePrayerNotification().catch(() => {});
      }
    };

    const runCheckOnly = () => {
      if (active) {
        checkAndTriggerDuePrayerNotification().catch(() => {});
      }
    };

    runSyncAndCheck();
    const intervalId = window.setInterval(runCheckOnly, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        runCheckOnly();
      }
    };

    window.addEventListener("focus", runCheckOnly);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", runSyncAndCheck);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", runCheckOnly);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", runSyncAndCheck);
    };
  }, []);

  // Persist cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("frozenbergerak_cart", JSON.stringify(cart));
    } catch (e) {
      console.error("Gagal menyimpan data cart", e);
    }
  }, [cart]);

  // Live polling for pending team access approvals directly from AKSES TEAM (with local cache fallback)
  const refreshPendingApprovals = async () => {
    try {
      const res = await fetch(`/api/team-access/pending-count?_t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.pendingList)) {
          setPendingApprovalsCount(Number(data.pendingCount ?? data.pendingList.length) || 0);
          setPendingApprovalsList(data.pendingList);
          return;
        }
      }
    } catch {}
    try {
      const stored = localStorage.getItem("fb_team_approvals");
      if (stored) {
        const list = JSON.parse(stored);
        if (Array.isArray(list)) {
          const pending = list.filter((a: any) => a.status === "pending");
          setPendingApprovalsCount(pending.length);
          setPendingApprovalsList(pending);
        }
      }
    } catch {}
  };

  useEffect(() => {
    const syncAuthStatus = () => {
      setLoggedInMember(resolveLoggedInMember());
    };
    syncAuthStatus();
    window.addEventListener("fb_auth_updated", syncAuthStatus);
    window.addEventListener("storage", syncAuthStatus);
    return () => {
      window.removeEventListener("fb_auth_updated", syncAuthStatus);
      window.removeEventListener("storage", syncAuthStatus);
    };
  }, []);

  useEffect(() => {
    refreshPendingApprovals();
    const interval = setInterval(refreshPendingApprovals, 15000);
    const handleFocus = () => {
      refreshPendingApprovals();
      setLoggedInMember(resolveLoggedInMember());
    };
    const handleCustomUpdate = () => refreshPendingApprovals();
    window.addEventListener("focus", handleFocus);
    window.addEventListener("fb_approvals_updated", handleCustomUpdate);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("fb_approvals_updated", handleCustomUpdate);
    };
  }, []);

  // Fetch product catalog, promos, and store config concurrently with resilient multi-layer fallbacks
  const fetchData = async (forceRefresh = false) => {
    try {
      if (forceRefresh) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      let customSheet = "";
      try {
        customSheet = typeof window !== "undefined" && window.localStorage ? (localStorage.getItem("custom_google_sheet_url") || "") : "";
      } catch {
        customSheet = "";
      }

      const cacheBuster = `_t=${Date.now()}`;

      // Run all data fetches concurrently so All Time Promo, Banner & Produk resolve together without lag
      const [catalogResult, promoResult, seasonalResult, bannerResult, confRes] = await Promise.all([
        fetchLiveCatalog(customSheet, forceRefresh).catch(() => null),
        fetchLivePromos(customSheet, forceRefresh).catch(() => null),
        fetchLiveSeasonalPromos(customSheet, forceRefresh).catch(() => null),
        fetchLiveBanners(customSheet, forceRefresh).catch(() => null),
        fetch(`/api/config?${cacheBuster}`, { cache: "no-store" }).catch(() => null)
      ]);

      const catalogProducts = Array.isArray(catalogResult?.products) ? catalogResult.products : [];
      const catalogCategories = Array.isArray(catalogResult?.categories) ? catalogResult.categories : [];

      if (catalogProducts.length > 0) {
        setProducts(catalogProducts);
        setCategories(catalogCategories);
      } else {
        setProducts((prev) => (Array.isArray(prev) && prev.length > 0 ? prev : []));
        setCategories((prev) => (Array.isArray(prev) && prev.length > 0 ? prev : []));
      }

      if (promoResult) {
        if (promoResult.promos.length > 0) {
          setPromos(promoResult.promos);
        } else if (promoResult.confirmedEmpty) {
          setPromos([]);
        }
      }

      if (seasonalResult) {
        if (seasonalResult.promos.length > 0) {
          setSeasonalPromos(seasonalResult.promos);
        } else if (seasonalResult.confirmedEmpty) {
          setSeasonalPromos([]);
        }
      }

      if (bannerResult) {
        if (bannerResult.banners.length > 0) {
          setBanners(bannerResult.banners);
        } else if (bannerResult.confirmedEmpty) {
          setBanners([]);
        }
      }

      if (confRes && confRes.ok) {
        try {
          const contentType = confRes.headers.get("content-type") || "";
          const confText = (await confRes.text()).trim();
          if (confText && !confText.startsWith("<") && !contentType.includes("text/html")) {
            const parsedConf = JSON.parse(confText);
            if (parsedConf && typeof parsedConf === "object") {
              setStoreConfig(parsedConf);
            }
          }
        } catch {}
      }

      if (forceRefresh) {
        showToast(`✓ Data produk berjaya dikemaskini (${catalogProducts.length} produk)!`);
      }
    } catch (err: any) {
      console.warn("Issue encountered during catalog fetch, falling back gracefully:", err);
      setProducts((prev) => (Array.isArray(prev) && prev.length > 0 ? prev : []));
      setCategories((prev) => (Array.isArray(prev) && prev.length > 0 ? prev : []));
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Merge products with any promo items from Alltimepromo and Seasonalpromo sheet tabs
  const allMergedProducts = useMemo(() => {
    try {
      const safeProducts = Array.isArray(products) ? products : [];
      const safePromos = Array.isArray(promos) ? promos : [];
      const safeSeasonalPromos = Array.isArray(seasonalPromos) ? seasonalPromos : [];

      const extraPromoProducts: Product[] = [];
      const allPromos = [...safePromos, ...safeSeasonalPromos];

      const normalizeKey = (value: unknown) =>
        String(value || "").replace(/\s+/g, " ").trim().toLowerCase();

      allPromos.forEach((pr) => {
        if (!pr || !pr.id) return;
        const promoTitle = normalizeKey(pr.title);
        const promoId = normalizeKey(pr.id);

        const exists = safeProducts.some(
          (p) =>
            (p?.id && promoId && normalizeKey(p.id) === promoId) ||
            (p?.name && promoTitle && normalizeKey(p.name) === promoTitle)
        );
        const isAlreadyInExtra = extraPromoProducts.some(
          (p) =>
            (p?.id && promoId && normalizeKey(p.id) === promoId) ||
            (p?.name && promoTitle && normalizeKey(p.name) === promoTitle)
        );
        if (!exists && !isAlreadyInExtra) {
          const isSeasonal = safeSeasonalPromos.some((sp) => sp?.id === pr.id);
          extraPromoProducts.push({
            id: pr.id,
            name: pr.title || "Promosi Istimewa",
            category: isSeasonal ? "PROMOSI BERMUSIM" : "All Time Promo",
            price: pr.promoPrice || pr.originalPrice || 0,
            originalPrice: pr.originalPrice,
            promoPrice: pr.promoPrice,
            unit: pr.unit || "1 pek",
            description: pr.description || "Tawaran promosi istimewa daripada FrozenBergerak.",
            imageUrl: pr.imageUrl,
            cookedImageUrl: pr.imageUrl,
            isPopular: true,
            isNew: false,
            inStock: !String(pr.status || "").toLowerCase().includes("habis") && !String(pr.status || "").toLowerCase().includes("tidak"),
            halalCertified: true,
            storageInfo: "Simpan pada suhu sejuk beku (-18°C).",
            hidePrice: isSeasonal
          });
        }
      });

      return [...safeProducts, ...extraPromoProducts];
    } catch (e) {
      console.warn("Error calculating allMergedProducts:", e);
      return Array.isArray(products) ? products : [];
    }
  }, [products, promos, seasonalPromos]);

  // Derive accurate categories from merged products so counts & filters stay synced
  const catalogCategories = useMemo(() => {
    if (allMergedProducts.length > 0) {
      return buildCategoriesFromProducts(allMergedProducts);
    }
    return categories;
  }, [allMergedProducts, categories]);

  // Filtered products calculation for Catalog
  const filteredProducts = useMemo(() => {
    try {
      const safeMerged = Array.isArray(allMergedProducts) ? allMergedProducts : [];
      const safePromos = Array.isArray(promos) ? promos : [];
      const safeSeasonal = Array.isArray(seasonalPromos) ? seasonalPromos : [];
      const normalizedActiveCat = String(activeCategoryId || "all").replace(/\s+/g, " ").trim().toLowerCase();
      const queryTokens = searchQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);

      const normalizeKey = (value: unknown) =>
        String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
      const isExactAllTimePromoCategory = (category: unknown) => {
        const normalized = normalizeKey(category).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
        return (
          normalized === "all time promo" ||
          normalized === "alltimepromo" ||
          normalized === "alltime promo"
        );
      };

      return safeMerged.filter((item) => {
        if (!item) return false;
        const itemName = normalizeKey(item?.name);
        const itemCategory = normalizeKey(item?.category);
        const itemId = normalizeKey(item?.id);

        // Promo filter (All Time Promo or Seasonal Promo)
        if (activePromoFilter === "alltime") {
          const isAllTimeCategory = isExactAllTimePromoCategory(itemCategory);
          const matchesPromoTab = safePromos.some((pr) => {
            if (!pr || !isPromoActiveStatus(pr.status)) return false;
            const prTitle = normalizeKey(pr.title);
            const prId = normalizeKey(pr.id);
            return Boolean(
              (prId && itemId && prId === itemId) ||
              (prTitle && itemName && prTitle === itemName)
            );
          });
          if (!isAllTimeCategory && !matchesPromoTab) {
            return false;
          }
        }

        if (activePromoFilter === "seasonal") {
          const matchesSeasonalPromoTab = safeSeasonal.some(
            (sp) => {
              const spTitle = String(sp?.title || "").trim().toLowerCase();
              const spId = String(sp?.id || "").toLowerCase();
              return (
                spTitle === itemName ||
                spId === itemId ||
                (spTitle && itemName.includes(spTitle)) ||
                (itemName && spTitle.includes(itemName))
              );
            }
          );
          const isSeasonalCategory = itemCategory.includes("seasonal") || itemCategory.includes("musiman");

          if (!matchesSeasonalPromoTab && !isSeasonalCategory) {
            return false;
          }
        }

        // Category filter (normalized case-insensitive & trimmed)
        if (normalizedActiveCat !== "all" && itemCategory !== normalizedActiveCat) {
          return false;
        }

        // Popular filter
        if (showPopularOnly && !item.isPopular && !(item.promoPrice && item.originalPrice && item.promoPrice < item.originalPrice)) {
          return false;
        }

        // Multi-word token search across name, category, description, and ID
        if (queryTokens.length > 0) {
          const haystack = `${itemName} ${itemCategory} ${String(item.description || "").toLowerCase()} ${itemId}`;
          const allTokensMatch = queryTokens.every((token) => haystack.includes(token));
          if (!allTokensMatch) {
            return false;
          }
        }

        return true;
      });
    } catch (e) {
      console.warn("Error calculating filteredProducts:", e);
      return [];
    }
  }, [allMergedProducts, promos, seasonalPromos, activePromoFilter, activeCategoryId, showPopularOnly, searchQuery]);

  // Group products by category for sectioned horizontal carousels when viewing full catalog
  const isSectionedCarouselView = Boolean(
    activeCategoryId === "all" &&
    !activePromoFilter &&
    !showPopularOnly &&
    !searchQuery.trim()
  );

  const groupedCatalogSections = useMemo(() => {
    const groupsMap = new Map<string, { categoryId: string; categoryName: string; items: Product[] }>();

    // Preserve catalogCategories order first (excluding "all")
    catalogCategories.forEach((cat) => {
      if (!cat || cat.id === "all") return;
      const key = String(cat.id || cat.name).replace(/\s+/g, " ").trim().toLowerCase();
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          categoryId: cat.id,
          categoryName: cat.name,
          items: []
        });
      }
    });

    filteredProducts.forEach((product) => {
      if (!product) return;
      const rawCat = String(product.category || "Lain-lain").replace(/\s+/g, " ").trim();
      const key = rawCat.toLowerCase();
      const existing = groupsMap.get(key);
      if (existing) {
        existing.items.push(product);
      } else {
        groupsMap.set(key, {
          categoryId: rawCat,
          categoryName: rawCat,
          items: [product]
        });
      }
    });

    return Array.from(groupsMap.values()).filter((g) => g.items.length > 0);
  }, [filteredProducts, catalogCategories]);

  // Navigation Handlers
  const handleNavigateToCatalog = (
    categoryId?: string, 
    promoType?: "alltime" | "seasonal" | "popular" | boolean
  ) => {
    if (categoryId) {
      setActiveCategoryId(categoryId);
    } else {
      setActiveCategoryId("all");
    }

    if (promoType === "alltime") {
      setActivePromoFilter("alltime");
      setShowPopularOnly(false);
    } else if (promoType === "seasonal") {
      setActivePromoFilter("seasonal");
      setShowPopularOnly(false);
    } else if (promoType === "popular" || promoType === true) {
      setActivePromoFilter(null);
      setShowPopularOnly(true);
    } else {
      setActivePromoFilter(null);
      setShowPopularOnly(false);
    }

    setActiveView("catalog");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Cart operations
  const handleAddToCart = (product: Product, quantityToAdd: number = 1) => {
    if (!product || !product.id) return;
    const prodId = product.id;
    setCart((prevCart) => {
      const safeCart = Array.isArray(prevCart) ? prevCart : [];
      const existingIndex = safeCart.findIndex((i) => i?.product?.id === prodId);
      if (existingIndex > -1) {
        const updated = [...safeCart];
        updated[existingIndex].quantity = (Number(updated[existingIndex].quantity) || 0) + quantityToAdd;
        return updated;
      } else {
        return [...safeCart, { product, quantity: quantityToAdd }];
      }
    });
    showToast(`✓ ${product.name || "Produk"} dimasukkan ke senarai pesanan!`);
  };

  const handleUpdateQuantity = (productId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      handleRemoveFromCart(productId);
      return;
    }
    setCart((prev) => {
      const safeCart = Array.isArray(prev) ? prev : [];
      return safeCart.map((item) =>
        item?.product?.id === productId ? { ...item, quantity: newQuantity } : item
      );
    });
  };

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev) => {
      const safeCart = Array.isArray(prev) ? prev : [];
      return safeCart.filter((item) => item?.product?.id !== productId);
    });
    showToast("Produk dikeluarkan dari senarai pesanan.");
  };

  const handleClearCart = () => {
    setCart([]);
    showToast("Senarai pesanan dikosongkan.");
  };

  const totalCartCount = useMemo(
    () => (Array.isArray(cart) ? cart : []).reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0),
    [cart]
  );

  const totalCartValue = useMemo(
    () =>
      (Array.isArray(cart) ? cart : []).reduce((sum, item) => {
        if (isProductPriceHidden(item?.product)) return sum;
        return sum + (Number(item?.product?.price) || 0) * (Number(item?.quantity) || 1);
      }, 0),
    [cart]
  );

  const whatsappNumber = storeConfig?.whatsappNumber || "60123456789";

  return (
    <div className="min-h-screen flex flex-col bg-[#E8F6FF] font-sans text-[#0F2744] selection:bg-[#3BA7F2] selection:text-white pb-20 sm:pb-16 overflow-x-clip">
      <SplashScreen isVisible={showSplash} isFadingOut={isSplashFadingOut} />
      
      {/* Sticky Top Wrapper: PWA Install Banner + Offline Notice + Top Navbar */}
      <div className="sticky top-0 z-40 w-full">
        {/* PWA Install Banner */}
        <InstallPwaBanner
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          isIOS={isIOS}
          onInstall={handleRequestInstall}
          onNativeInstall={promptInstall}
          guideMode={installGuideMode}
          onCloseGuide={() => setInstallGuideMode(null)}
        />

        {/* Offline Alert Banner if Internet Disconnected */}
        {isOffline && (
          <div className="bg-amber-500 text-white text-xs font-semibold py-1.5 px-4 text-center flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Anda sedang dalam mod luar talian (Offline). Aplikasi menggunakan data simpanan cache PWA.</span>
          </div>
        )}

        {/* Top Navbar */}
        <Navbar
          totalCartCount={totalCartCount}
          totalCartValue={totalCartValue}
          onOpenCart={() => setIsCartOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          whatsappNumber={whatsappNumber}
          onRefresh={() => fetchData(true)}
          isRefreshing={isRefreshing}
          isOffline={isOffline}
          activeView={activeView}
          onNavigateView={(view) => {
            setActiveView(view);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onNavigateToContact={() => {
            setActiveView("feedback");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onOpenNotifications={() => {
            setActiveView("schedule");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          teamMemberName={loggedInMember?.name ?? null}
          teamMemberRole={loggedInMember?.role ?? null}
        />
      </div>

      {/* VIEW 1: UTAMA / HALAMAN UTAMA (Hero, All Time Promo, Seasonal Promo) */}
      {activeView === "home" && (
        <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          <HomeDashboard
            products={allMergedProducts}
            categories={categories}
            promos={promos}
            seasonalPromos={seasonalPromos}
            banners={banners}
            stampCount={stampCount}
            storeConfig={storeConfig}
            isLoading={loading}
            onNavigateToCatalog={handleNavigateToCatalog}
            onNavigateToSchedule={() => {
              setActiveView("schedule");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onOpenSlotBooking={() => setIsSlotBookingOpen(true)}
            onNavigateView={(view) => {
              setActiveView(view);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onViewProductDetails={(p) => setSelectedProduct(p)}
            onAddToCart={handleAddToCart}
            onOpenFeedback={() => {
              setActiveView("feedback");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onOpenCart={() => setIsCartOpen(true)}
            cartCount={totalCartCount}
          />
        </div>
      )}

      {/* VIEW 2: KATALOG (Semua Kategori, All Time Promo & Seasonal Promo filters) */}
      {activeView === "catalog" && (
        <div className="flex-1 flex flex-col max-w-7xl w-full mx-auto bg-white sm:bg-transparent">
          {/* Compact Catalog Header & Search Bar (Full width above split) */}
          {!error && (
            <div className="px-3 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-3 bg-white border-b border-blue-100 space-y-2.5">
              <div className="flex items-start sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView("home");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      <span>Utama</span>
                    </button>
                    <span className="text-slate-300 text-xs" aria-hidden="true">·</span>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      {filteredProducts.length} produk
                    </span>
                    {activePromoFilter === "alltime" && (
                      <>
                        <span className="text-slate-300 text-xs" aria-hidden="true">·</span>
                        <span className="text-[11px] font-bold text-rose-600 inline-flex items-center gap-0.5">
                          <Flame className="w-3 h-3" />
                          All Time Promo
                        </span>
                      </>
                    )}
                    {activePromoFilter === "seasonal" && (
                      <>
                        <span className="text-slate-300 text-xs" aria-hidden="true">·</span>
                        <span className="text-[11px] font-bold text-amber-600 inline-flex items-center gap-0.5">
                          <Sun className="w-3 h-3" />
                          Tawaran Terhad
                        </span>
                      </>
                    )}
                    {showPopularOnly && (
                      <>
                        <span className="text-slate-300 text-xs" aria-hidden="true">·</span>
                        <span className="text-[11px] font-bold text-amber-700">
                          Paling Laris
                        </span>
                      </>
                    )}
                  </div>

                  <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                    {activePromoFilter === "alltime"
                      ? "Koleksi All Time Promo"
                      : activePromoFilter === "seasonal"
                      ? "Koleksi Tawaran Terhad"
                      : activeCategoryId === "all"
                      ? "Katalog Makanan Sejuk Beku"
                      : activeCategoryId}
                  </h1>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {(activeCategoryId !== "all" || searchQuery || showPopularOnly || activePromoFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategoryId("all");
                        setActivePromoFilter(null);
                        setSearchQuery("");
                        setShowPopularOnly(false);
                      }}
                      className="text-[11px] sm:text-xs font-bold text-[#0B3D91] hover:bg-[#3BA7F2]/20 bg-[#E8F6FF] px-2.5 py-1.5 rounded-xl border border-[#3BA7F2]/25 transition-all cursor-pointer whitespace-nowrap active:scale-[0.98]"
                    >
                      Padam
                    </button>
                  )}

                  {/* View Mode Toggle: 2-Column Grid vs 1-Column List */}
                  <div
                    role="group"
                    aria-label="Pilih paparan katalog"
                    className="inline-flex items-center p-0.5 rounded-xl bg-[#E8F6FF] border border-[#3BA7F2]/25 shrink-0"
                  >
                    <button
                      type="button"
                      id="catalog-view-grid-btn"
                      onClick={() => setCatalogViewMode("grid")}
                      aria-label="Paparan grid 2 kolum"
                      aria-pressed={catalogViewMode === "grid"}
                      title="Grid 2 kolum"
                      className={`p-1.5 rounded-lg transition-all cursor-pointer active:scale-[0.98] ${
                        catalogViewMode === "grid"
                          ? "bg-[#0B3D91] text-white shadow-2xs"
                          : "text-[#0B3D91]/70 hover:text-[#0B3D91] hover:bg-white/70"
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      id="catalog-view-list-btn"
                      onClick={() => setCatalogViewMode("list")}
                      aria-label="Paparan senarai 1 kolum"
                      aria-pressed={catalogViewMode === "list"}
                      title="Senarai 1 kolum"
                      className={`p-1.5 rounded-lg transition-all cursor-pointer active:scale-[0.98] ${
                        catalogViewMode === "list"
                          ? "bg-[#0B3D91] text-white shadow-2xs"
                          : "text-[#0B3D91]/70 hover:text-[#0B3D91] hover:bg-white/70"
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => fetchData(true)}
                    disabled={isRefreshing}
                    aria-label="Segar semula katalog produk"
                    className="text-[11px] sm:text-xs font-semibold text-[#0B3D91] hover:bg-[#E8F6FF] bg-white border border-[#3BA7F2]/25 px-2.5 py-1.5 rounded-xl shadow-2xs transition-all inline-flex items-center gap-1 cursor-pointer whitespace-nowrap active:scale-[0.98]"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#3BA7F2] ${isRefreshing ? "animate-spin" : ""}`} />
                    <span className="hidden sm:inline">Segar Semula</span>
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="catalog-search-input"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari produk (cth: pau, karipap, dimsum, kuih)..."
                  aria-label="Cari produk dalam katalog"
                  className="w-full pl-9 pr-16 py-2 bg-slate-50 border border-blue-100 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-500 hover:text-slate-800 bg-slate-200/80 px-2 py-0.5 rounded-md cursor-pointer"
                  >
                    Padam
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Split Container: Vertical Category Sidebar (Left) + 2-Column Product Grid (Right) */}
          <div className="flex-1 flex items-start w-full min-w-0">
            {catalogCategories.length > 0 && !error && (
              <Sidebar
                categories={catalogCategories}
                activeCategoryId={activeCategoryId}
                onSelectCategory={(id) => {
                  setActiveCategoryId(id);
                  setActivePromoFilter(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                showPopularOnly={showPopularOnly}
                onTogglePopularOnly={() => {
                  setShowPopularOnly(!showPopularOnly);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                totalProductsCount={allMergedProducts.length}
                activePromoFilter={activePromoFilter}
                onSelectPromoFilter={(filter) => {
                  setActivePromoFilter(filter);
                  if (filter) {
                    setActiveCategoryId("all");
                    setShowPopularOnly(false);
                  }
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}

            <main className="flex-1 min-w-0 p-2 sm:p-4 lg:p-6 flex flex-col gap-4 sm:gap-6 bg-slate-50/50">
              {/* Active Refresh Indicator */}
              {isRefreshing && !loading && (
                <div role="status" className="flex items-center gap-2 text-xs font-bold text-blue-700 px-1">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyediakan katalog...</span>
                </div>
              )}

              {/* Loading State */}
              {loading && (
                <div className="py-16 text-center space-y-3">
                  <div className="w-9 h-9 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-bold text-slate-600">Menyediakan katalog...</p>
                </div>
              )}

              {/* Error State */}
              {!loading && error && (
                <div className="py-8 px-5 max-w-xl mx-auto text-left bg-white border border-red-200 rounded-2xl shadow-sm space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                      <AlertCircle className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-red-900 text-sm sm:text-base">
                        Gagal Memuatkan Katalog Produk
                      </h3>
                      <p className="text-xs text-red-700 mt-1 leading-relaxed">{error}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchData(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl shadow-xs hover:bg-blue-700 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                    <span>Cuba Muat Semula</span>
                  </button>
                </div>
              )}

              {/* Empty Search Result State */}
              {!loading && !error && filteredProducts.length === 0 && (
                <div className="py-12 px-4 text-center bg-white rounded-2xl border border-blue-100 shadow-2xs space-y-3">
                  <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mx-auto">
                    <Search className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800">
                    Tiada Produk Ditemui
                  </h3>
                  <p className="text-xs text-slate-500">
                    {searchQuery
                      ? `Tiada produk sepadan dengan "${searchQuery}"${activeCategoryId !== "all" ? ` dalam kategori ${activeCategoryId}` : ""}.`
                      : activePromoFilter === "alltime"
                        ? "Tiada produk All Time Promo buat masa ini."
                        : "Tiada produk dalam kategori yang dipilih."}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {searchQuery && (activeCategoryId !== "all" || activePromoFilter || showPopularOnly) && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCategoryId("all");
                          setActivePromoFilter(null);
                          setShowPopularOnly(false);
                        }}
                        className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer"
                      >
                        Cari Dalam Semua Kategori
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setActiveCategoryId("all");
                        setActivePromoFilter(null);
                        setShowPopularOnly(false);
                      }}
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Semua Produk
                    </button>
                  </div>
                </div>
              )}

              {/* Product Grid: Always 2 Columns on Right (Tealive-style grouped sections or focused category grid) */}
              {!loading && !error && filteredProducts.length > 0 && (
                isSectionedCarouselView ? (
                  <div className="space-y-5 sm:space-y-7 min-w-0 w-full">
                    {groupedCatalogSections.map((group) => (
                      <section
                        key={`cat-section-${group.categoryId}`}
                        aria-label={group.categoryName}
                        className="space-y-2.5 sm:space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-blue-100">
                          <h2 className="text-xs sm:text-base font-extrabold text-slate-900 tracking-tight truncate">
                            {group.categoryName}
                          </h2>
                          <button
                            type="button"
                            onClick={() => {
                              const matchedCat = catalogCategories.find(
                                (c) =>
                                  c.id !== "all" &&
                                  (c.id.toLowerCase() === group.categoryName.toLowerCase() ||
                                    c.name.toLowerCase() === group.categoryName.toLowerCase())
                              );
                              setActiveCategoryId(matchedCat ? matchedCat.id : group.categoryId);
                              setActivePromoFilter(null);
                              setShowPopularOnly(false);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="text-[11px] sm:text-xs font-bold text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {group.items.length} item ›
                          </button>
                        </div>

                        <div
                          className={
                            catalogViewMode === "list"
                              ? "grid grid-cols-1 gap-2.5 sm:gap-3.5"
                              : "grid grid-cols-2 gap-2 sm:gap-4 lg:gap-5"
                          }
                        >
                          {group.items.map((product) => {
                            if (!product) return null;
                            const cartItem = (Array.isArray(cart) ? cart : []).find(
                              (i) => i?.product?.id === product.id
                            );
                            const isSeasonalCard = Boolean(product.hidePrice);
                            return (
                              <ProductCard
                                key={product.id}
                                product={product}
                                whatsappNumber={whatsappNumber}
                                hidePrice={isSeasonalCard}
                                viewMode={catalogViewMode}
                                onViewDetails={(p) =>
                                  setSelectedProduct(isSeasonalCard ? { ...p, hidePrice: true } : p)
                                }
                                onAddToCart={(p) =>
                                  handleAddToCart(isSeasonalCard ? { ...p, hidePrice: true } : p, 1)
                                }
                                isInCart={Boolean(cartItem)}
                                cartQuantity={cartItem ? Number(cartItem.quantity) || 0 : 0}
                              />
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div
                    className={
                      catalogViewMode === "list"
                        ? "grid grid-cols-1 gap-2.5 sm:gap-3.5"
                        : "grid grid-cols-2 gap-2 sm:gap-4 lg:gap-5"
                    }
                  >
                    {(filteredProducts || []).map((product) => {
                      if (!product) return null;
                      const cartItem = (Array.isArray(cart) ? cart : []).find(
                        (i) => i?.product?.id === product.id
                      );
                      const isSeasonalCard =
                        activePromoFilter === "seasonal" || Boolean(product.hidePrice);
                      const cardProduct =
                        isSeasonalCard && !product.hidePrice
                          ? { ...product, hidePrice: true }
                          : product;
                      return (
                        <ProductCard
                          key={product.id || Math.random().toString()}
                          product={cardProduct}
                          whatsappNumber={whatsappNumber}
                          hidePrice={isSeasonalCard}
                          viewMode={catalogViewMode}
                          onViewDetails={(p) =>
                            setSelectedProduct(isSeasonalCard ? { ...p, hidePrice: true } : p)
                          }
                          onAddToCart={(p) =>
                            handleAddToCart(isSeasonalCard ? { ...p, hidePrice: true } : p, 1)
                          }
                          isInCart={Boolean(cartItem)}
                          cartQuantity={cartItem ? Number(cartItem.quantity) || 0 : 0}
                        />
                      );
                    })}
                  </div>
                )
              )}
            </main>
          </div>
        </div>
      )}

      {/* VIEW 3: JADUAL (Jadual Pergerakan Pasukan) */}
      {activeView === "schedule" && (
        <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          <ScheduleView
            storeConfig={storeConfig}
            onNavigateToCatalog={() => handleNavigateToCatalog("all")}
          />
        </div>
      )}

      {/* VIEW 4: STAMP LOYALTI (Ganjaran & Stamp Card Digital) */}
      {activeView === "loyalty" && (
        <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          <LoyaltyView
            storeConfig={storeConfig}
            stampCount={stampCount}
            loggedInMember={loggedInMember}
            onNavigateToCatalog={() => handleNavigateToCatalog("all")}
          />
        </div>
      )}

      {/* VIEW 5: ADUAN / CADANGAN (Maklum Balas, Emel & WhatsApp Pengurusan) */}
      {activeView === "feedback" && (
        <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          <FeedbackView
            storeConfig={storeConfig}
            onNavigateToCatalog={() => handleNavigateToCatalog("all")}
          />
        </div>
      )}

      {/* Live Animated Notification Banner with Moving Frozen Vehicle */}
      <AnimatedNotificationBanner
        notification={liveNotification}
        onDismiss={() => setLiveNotification(null)}
        onClickAction={(url) => {
          if (url && url.includes("jadual")) {
            setActiveView("schedule");
            window.scrollTo({ top: 0, behavior: "smooth" });
          } else if (url && url.includes("katalog")) {
            setActiveView("catalog");
            window.scrollTo({ top: 0, behavior: "smooth" });
          } else {
            setActiveView("schedule");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }}
      />

      {/* Floating Bottom Cart Bar for Mobile (Positioned above bottom nav) */}
      {totalCartCount > 0 && !isCartOpen && (
        <div className="fixed bottom-18 left-4 right-4 z-40 lg:hidden">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="w-full bg-slate-900 text-white p-3.5 rounded-2xl shadow-xl flex items-center justify-between border border-slate-700 active:scale-98 transition-transform cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-xs">
                {totalCartCount}
              </div>
              <span className="font-bold text-xs">Lihat Senarai Pesanan</span>
            </div>
            <span className="font-black text-sm text-blue-300">
              {totalCartValue > 0 ? `RM ${totalCartValue.toFixed(2)}` : "Disahkan team"} ➔
            </span>
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 right-6 z-50 bg-slate-900 text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2 animate-bounce">
          <Sparkles className="w-4 h-4 text-blue-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Fixed Bottom Navigation Bar (5 Items) */}
      <BottomNav
        activeView={activeView}
        onSelectView={(view) => {
          setActiveView(view);
        }}
        productsCount={products.length}
        hasActiveSchedule={true}
      />

      {/* Feedback Modal */}
      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
        whatsappNumber={whatsappNumber}
      />

      {/* Product Detail Modal */}
      <ProductModal
        product={selectedProduct}
        isOpen={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        whatsappNumber={whatsappNumber}
        onAddToCart={handleAddToCart}
      />

      {/* Order / Cart Slide-over Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveFromCart}
        onClearCart={handleClearCart}
        whatsappNumber={whatsappNumber}
      />

      {/* Admin Team Approvals & Schedule Modal */}
      <TeamScheduleModal
        isOpen={isAdminTeamModalOpen}
        initialTab={adminTeamModalTab}
        onClose={() => {
          setIsAdminTeamModalOpen(false);
          refreshPendingApprovals();
        }}
        onScheduleUpdated={() => {
          fetchData(true);
        }}
      />

      {/* Slot Booking Modal (Dual Action CTA from Home) */}
      <SlotBookingModal
        isOpen={isSlotBookingOpen}
        onClose={() => setIsSlotBookingOpen(false)}
      />

      {/* Footer */}
      <Footer config={storeConfig} />

    </div>
  );
}
