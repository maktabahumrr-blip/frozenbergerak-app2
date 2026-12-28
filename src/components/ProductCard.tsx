import React, { useEffect, useState } from "react";
import { ShoppingBag, Eye, Check, ShieldCheck, Sparkles, Tag, Maximize2 } from "lucide-react";
import { Product } from "../types";
import { formatCurrency, isProductPriceHidden } from "../utils/formatters";
import { formatImageUrl, getCategoryFallbackImage } from "../utils/googleDrive";
import { ImageLightbox } from "./ImageLightbox";

interface ProductCardProps {
  product: Product;
  whatsappNumber: string;
  onViewDetails: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  isInCart: boolean;
  cartQuantity: number;
  hidePrice?: boolean;
  viewMode?: "grid" | "list";
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  whatsappNumber: _whatsappNumber,
  onViewDetails,
  onAddToCart,
  isInCart,
  cartQuantity,
  hidePrice = false,
  viewMode = "grid",
}) => {
  const [showPackaging, setShowPackaging] = useState<boolean>(
    () => !product?.cookedImageUrl && !product?.imageUrl && Boolean(product?.packagingImageUrl)
  );
  const [cookedFailed, setCookedFailed] = useState<boolean>(false);
  const [originalFailed, setOriginalFailed] = useState<boolean>(false);
  const [packagingFailed, setPackagingFailed] = useState<boolean>(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  useEffect(() => {
    setShowPackaging(!product?.cookedImageUrl && !product?.imageUrl && Boolean(product?.packagingImageUrl));
    setCookedFailed(false);
    setOriginalFailed(false);
    setPackagingFailed(false);
  }, [product?.id, product?.cookedImageUrl, product?.imageUrl, product?.packagingImageUrl]);

  if (!product) return null;

  const usableCookedRaw = product.cookedImageUrl && !cookedFailed ? product.cookedImageUrl : "";
  const usableOriginalRaw = product.imageUrl && !originalFailed ? product.imageUrl : "";
  const usablePackagingRaw = product.packagingImageUrl && !packagingFailed ? product.packagingImageUrl : "";

  const hasBothImages = Boolean(product.cookedImageUrl && product.packagingImageUrl);
  const canSwitchToCooked = Boolean(usableCookedRaw || usableOriginalRaw);
  const canSwitchToPackaging = Boolean(usablePackagingRaw);

  const activeImageType: "cooked" | "packaging" =
    showPackaging && canSwitchToPackaging
      ? "packaging"
      : canSwitchToCooked
      ? "cooked"
      : canSwitchToPackaging
      ? "packaging"
      : "cooked";

  // Priority chain:
  // - Default ("Masak"): cookedImageUrl -> imageUrl (original) -> packagingImageUrl -> category fallback
  // - Switch ("Pek"): packagingImageUrl -> imageUrl -> cookedImageUrl -> category fallback
  let selectedRawUrl = "";
  let selectedSourceKind: "cooked" | "original" | "packaging" | "fallback" = "fallback";

  if (activeImageType === "packaging") {
    if (usablePackagingRaw) {
      selectedRawUrl = usablePackagingRaw;
      selectedSourceKind = "packaging";
    } else if (usableOriginalRaw) {
      selectedRawUrl = usableOriginalRaw;
      selectedSourceKind = "original";
    } else if (usableCookedRaw) {
      selectedRawUrl = usableCookedRaw;
      selectedSourceKind = "cooked";
    }
  } else {
    if (usableCookedRaw) {
      selectedRawUrl = usableCookedRaw;
      selectedSourceKind = "cooked";
    } else if (usableOriginalRaw) {
      selectedRawUrl = usableOriginalRaw;
      selectedSourceKind = "original";
    } else if (usablePackagingRaw) {
      selectedRawUrl = usablePackagingRaw;
      selectedSourceKind = "packaging";
    }
  }

  const currentImageSrc = selectedRawUrl
    ? formatImageUrl(selectedRawUrl, product.category, product.name, "card")
    : getCategoryFallbackImage(product.category, product.name, "card");

  const handleImageError = (imgEl: HTMLImageElement) => {
    const currentSrc = imgEl.getAttribute("src") || "";
    // 1. Retry standard Drive CDN JPEG if WebP (-rw) failed
    if (
      currentSrc.includes("lh3.googleusercontent.com/d/") &&
      currentSrc.includes("-rw") &&
      !imgEl.dataset.retriedStd
    ) {
      imgEl.dataset.retriedStd = "1";
      imgEl.src = currentSrc.replace(/-rw$/, "");
      return;
    }

    // 2. Automatically fall back to original / packaging image from Google Sheets
    if (selectedSourceKind === "cooked" && !cookedFailed) {
      setCookedFailed(true);
      return;
    }
    if (selectedSourceKind === "packaging" && !packagingFailed) {
      setPackagingFailed(true);
      return;
    }
    if (selectedSourceKind === "original" && !originalFailed) {
      setOriginalFailed(true);
      return;
    }

    // 3. Final fallback to category placeholder image
    const fallback = getCategoryFallbackImage(product.category, product.name, "card");
    if (currentSrc !== fallback) {
      imgEl.src = fallback;
    }
  };

  const isPriceHidden = Boolean(hidePrice || isProductPriceHidden(product));
  const hasPromo = Boolean(
    !isPriceHidden &&
      product.promoPrice &&
      product.originalPrice &&
      product.promoPrice < product.originalPrice
  );

  if (viewMode === "list") {
    return (
      <div
        id={`product-card-${product.id || "item"}`}
        className="w-full min-w-0 bg-white rounded-xl border border-[#3BA7F2]/20 shadow-[0_2px_10px_rgba(11,61,145,0.05)] hover:shadow-md hover:border-[#3BA7F2]/55 p-2 sm:p-3 flex flex-row items-stretch gap-2.5 sm:gap-4 transition-all duration-200 group active:scale-[0.98]"
      >
        {/* Left: Crisp 4:3 Photo */}
        <div
          className="w-28 sm:w-40 md:w-44 aspect-[4/3] self-center rounded-lg bg-[#E8F6FF]/60 relative overflow-hidden cursor-zoom-in shrink-0"
          onClick={() => setIsLightboxOpen(true)}
          title="Tekan untuk besarkan gambar"
        >
          <img
            key={currentImageSrc}
            src={currentImageSrc}
            alt={product.name || "Produk Frozen"}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={(e) => handleImageError(e.currentTarget)}
            className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
          />

          {(hasPromo || product.isPopular) && (
            <div className="absolute top-1.5 left-1.5 pointer-events-none">
              {hasPromo ? (
                <span className="bg-[#0B3D91] text-white text-[9px] sm:text-[10px] font-extrabold px-1.5 sm:px-2 py-0.5 rounded-full shadow-xs inline-flex items-center gap-0.5 leading-none">
                  <Tag className="w-2.5 h-2.5 shrink-0 text-[#7FE7D6]" />
                  <span>PROMO</span>
                </span>
              ) : (
                <span className="bg-[#7FE7D6] text-[#0B3D91] text-[9px] sm:text-[10px] font-extrabold px-1.5 sm:px-2 py-0.5 rounded-full shadow-xs inline-flex items-center gap-0.5 leading-none">
                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                  <span>Laris</span>
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsLightboxOpen(true);
            }}
            aria-label="Besarkan Gambar"
            title="Besarkan Gambar"
            className="absolute bottom-1.5 right-1.5 w-6 h-6 bg-white/90 hover:bg-white text-slate-700 rounded-md shadow-xs flex items-center justify-center transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>

        {/* Right: Name, Price, Halal, Masak/Pek & Action Buttons */}
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
          <div className="min-w-0 space-y-1">
            <h4
              onClick={() => onViewDetails(product)}
              title={product.name || ""}
              className="font-bold text-xs sm:text-sm lg:text-base text-[#0F2744] leading-snug line-clamp-2 group-hover:text-[#0B3D91] transition-colors cursor-pointer"
            >
              {product.name || "Produk"}
            </h4>

            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 min-w-0">
              {!isPriceHidden ? (
                <div className="flex items-baseline gap-1.5 min-w-0 tabular-nums">
                  <span className="font-extrabold text-xs sm:text-sm lg:text-base text-[#0B3D91] leading-none whitespace-nowrap">
                    {formatCurrency(product.price)}
                  </span>
                  {hasPromo && product.originalPrice && (
                    <span className="text-[10px] sm:text-xs text-slate-400 line-through font-semibold whitespace-nowrap">
                      {formatCurrency(product.originalPrice)}
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-[11px] sm:text-xs font-bold text-[#0B3D91] leading-none">
                  Tawaran Khas
                </span>
              )}

              {!isPriceHidden && (
                <span className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                  {product.unit || "1 pek"}
                  {product.weight ? ` · ${product.weight}` : ""}
                </span>
              )}
            </div>

            {product.description && (
              <p className="hidden sm:block text-slate-500 text-xs line-clamp-1 leading-relaxed">
                {product.description}
              </p>
            )}

            {/* Badges Row: Halal + Masak / Pek Toggle */}
            {(product.halalCertified || hasBothImages) && (
              <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
                {product.halalCertified && (
                  <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-bold text-[#0B3D91] bg-[#E8F6FF] border border-[#7FE7D6] px-1.5 py-0.5 rounded-full leading-none shrink-0">
                    <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 text-[#3BA7F2]" />
                    <span>Halal</span>
                  </span>
                )}

                {hasBothImages && (
                  <div
                    className="inline-flex items-center bg-[#E8F6FF] border border-[#3BA7F2]/25 rounded-full p-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setShowPackaging(false)}
                      className={`px-2 py-0.5 text-[9px] sm:text-[10px] font-bold rounded-full transition-all leading-tight cursor-pointer active:scale-[0.98] ${
                        activeImageType === "cooked"
                          ? "bg-[#0B3D91] text-white shadow-2xs"
                          : "text-[#0B3D91]/75 hover:text-[#0B3D91]"
                      }`}
                    >
                      Masak
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPackaging(true)}
                      className={`px-2 py-0.5 text-[9px] sm:text-[10px] font-bold rounded-full transition-all leading-tight cursor-pointer active:scale-[0.98] ${
                        activeImageType === "packaging"
                          ? "bg-[#0B3D91] text-white shadow-2xs"
                          : "text-[#0B3D91]/75 hover:text-[#0B3D91]"
                      }`}
                    >
                      Pek
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 pt-0.5">
            <button
              type="button"
              id={`add-btn-${product.id || "item"}`}
              onClick={() => onAddToCart(product)}
              className={`flex-1 sm:flex-none sm:min-w-[128px] min-h-[32px] sm:min-h-[36px] px-2.5 sm:px-3.5 rounded-xl font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                isInCart
                  ? "bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/40"
                  : "bg-[#0B3D91] hover:bg-[#093278] text-white shadow-xs"
              }`}
            >
              {isInCart ? (
                <>
                  <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#3BA7F2] shrink-0" />
                  <span className="tabular-nums">({cartQuantity})</span>
                  <span>Dipilih</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Tambah</span>
                </>
              )}
            </button>

            <button
              type="button"
              id={`order-now-btn-${product.id || "item"}`}
              onClick={() => onViewDetails(product)}
              aria-label={`Lihat butiran ${product.name || "produk"}`}
              title="Lihat butiran & pesan"
              className="min-w-[32px] h-[32px] sm:h-[36px] sm:px-3 rounded-xl bg-[#E8F6FF] hover:bg-[#3BA7F2]/20 text-[#0B3D91] font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 transition-colors shrink-0 cursor-pointer active:scale-[0.98]"
            >
              <Eye className="w-3.5 h-3.5 text-[#0B3D91] shrink-0" />
              <span className="hidden sm:inline">Info</span>
            </button>
          </div>
        </div>

        {/* Lightbox Modal */}
        <ImageLightbox
          isOpen={isLightboxOpen}
          onClose={() => setIsLightboxOpen(false)}
          productName={product.name || ""}
          category={product.category}
          cookedImageUrl={usableCookedRaw || usableOriginalRaw || undefined}
          packagingImageUrl={usablePackagingRaw || undefined}
          activeType={activeImageType}
          onSelectType={(type) => setShowPackaging(type === "packaging")}
        />
      </div>
    );
  }

  return (
    <div
      id={`product-card-${product.id || "item"}`}
      className="h-full min-w-0 bg-white rounded-xl border border-[#3BA7F2]/20 shadow-[0_2px_10px_rgba(11,61,145,0.05)] hover:shadow-md hover:border-[#3BA7F2]/55 p-1.5 sm:p-2.5 flex flex-col transition-all duration-200 group"
    >
      {/* Product Image Box: rectangular with small rounded-lg corners to preserve wooden tray, backdrop & packaging */}
      <div
        className="w-full aspect-[4/3] rounded-lg bg-[#E8F6FF]/60 relative overflow-hidden cursor-zoom-in shrink-0"
        onClick={() => setIsLightboxOpen(true)}
        title="Tekan untuk besarkan gambar"
      >
        <img
          key={currentImageSrc}
          src={currentImageSrc}
          alt={product.name || "Produk Frozen"}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={(e) => handleImageError(e.currentTarget)}
          className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
        />

        {/* Compact Promo / Popular Tag */}
        {(hasPromo || product.isPopular) && (
          <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 pointer-events-none">
            {hasPromo ? (
              <span className="bg-[#0B3D91] text-white text-[9px] sm:text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs inline-flex items-center gap-0.5 leading-none">
                <Tag className="w-2.5 h-2.5 shrink-0 text-[#7FE7D6]" />
                <span>PROMO</span>
              </span>
            ) : (
              <span className="bg-[#7FE7D6] text-[#0B3D91] text-[9px] sm:text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs inline-flex items-center gap-0.5 leading-none">
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                <span>Laris</span>
              </span>
            )}
          </div>
        )}

        {/* Masak / Pek Switcher synced with Google Sheets */}
        {hasBothImages && (
          <div
            className="absolute bottom-1.5 left-1.5 sm:bottom-2 sm:left-2 z-10 bg-[#0B3D91]/80 backdrop-blur-xs rounded-full p-0.5 flex items-center shadow-xs border border-white/25"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowPackaging(false)}
              className={`px-2 sm:px-2.5 py-0.5 text-[9px] sm:text-[10px] font-bold rounded-full transition-all leading-tight cursor-pointer active:scale-[0.98] ${
                activeImageType === "cooked"
                  ? "bg-white text-[#0B3D91] shadow-2xs"
                  : "text-white/85 hover:text-white"
              }`}
            >
              Masak
            </button>
            <button
              type="button"
              onClick={() => setShowPackaging(true)}
              className={`px-2 sm:px-2.5 py-0.5 text-[9px] sm:text-[10px] font-bold rounded-full transition-all leading-tight cursor-pointer active:scale-[0.98] ${
                activeImageType === "packaging"
                  ? "bg-white text-[#0B3D91] shadow-2xs"
                  : "text-white/85 hover:text-white"
              }`}
            >
              Pek
            </button>
          </div>
        )}

        {/* Compact Zoom Trigger */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsLightboxOpen(true);
          }}
          aria-label="Besarkan Gambar"
          title="Besarkan Gambar"
          className="absolute bottom-1.5 right-1.5 sm:bottom-2 sm:right-2 w-6 h-6 sm:w-7 sm:h-7 bg-white/90 hover:bg-white text-slate-700 rounded-md shadow-xs flex items-center justify-center transition-colors cursor-pointer"
        >
          <Maximize2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </button>
      </div>

      {/* Product Info */}
      <div className="pt-2 px-0.5 sm:pt-2.5 sm:px-1 flex flex-col flex-1 min-w-0">
        <h4
          onClick={() => onViewDetails(product)}
          title={product.name || ""}
          className="font-bold text-[11px] sm:text-sm lg:text-[15px] text-[#0F2744] leading-snug line-clamp-2 min-h-[1.85rem] sm:min-h-[2.45rem] group-hover:text-[#0B3D91] transition-colors cursor-pointer"
        >
          {product.name || "Produk"}
        </h4>

        {/* Price + Halal Badge Row (aligned cleanly with zero overlap in narrow columns) */}
        <div className="mt-1 flex items-end justify-between gap-1 flex-wrap min-w-0">
          {!isPriceHidden ? (
            <div className="flex items-baseline gap-1 min-w-0 tabular-nums">
              <span
                className={`font-extrabold text-[12px] sm:text-sm lg:text-base leading-none whitespace-nowrap ${
                  hasPromo ? "text-[#0B3D91]" : "text-[#0B3D91]"
                }`}
              >
                {formatCurrency(product.price)}
              </span>
              {hasPromo && product.originalPrice && (
                <span className="text-[9px] sm:text-[11px] text-slate-400 line-through font-semibold whitespace-nowrap">
                  {formatCurrency(product.originalPrice)}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[10px] sm:text-xs font-bold text-[#0B3D91] leading-none">
              Tawaran Khas
            </span>
          )}

          {product.halalCertified && (
            <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-bold text-[#0B3D91] bg-[#E8F6FF] border border-[#7FE7D6] px-1.5 py-0.5 rounded-full leading-none shrink-0">
              <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 text-[#3BA7F2]" />
              <span>Halal</span>
            </span>
          )}
        </div>

        {/* Unit / Weight Meta */}
        {!isPriceHidden && (
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-400 truncate">
            {product.unit || "1 pek"}
            {product.weight ? ` · ${product.weight}` : ""}
          </div>
        )}

        {/* Description shown only on wider screens to keep 2-column mobile grid crisp */}
        {product.description && (
          <p className="hidden sm:block text-slate-500 text-xs mt-1.5 line-clamp-2 leading-relaxed">
            {product.description}
          </p>
        )}

        {/* Action Buttons */}
        <div className="mt-auto pt-2 flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            id={`add-btn-${product.id || "item"}`}
            onClick={() => onAddToCart(product)}
            className={`flex-1 min-w-0 min-h-[32px] sm:min-h-[38px] px-1.5 sm:px-3 rounded-xl font-bold text-[10px] sm:text-xs flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
              isInCart
                ? "bg-[#E8F6FF] text-[#0B3D91] border border-[#3BA7F2]/40"
                : "bg-[#0B3D91] hover:bg-[#093278] text-white shadow-xs"
            }`}
          >
            {isInCart ? (
              <>
                <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#3BA7F2] shrink-0" />
                <span className="tabular-nums">({cartQuantity})</span>
                <span className="hidden sm:inline">Dipilih</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="sm:hidden">Tambah</span>
                <span className="hidden sm:inline">+ Pesanan</span>
              </>
            )}
          </button>

          <button
            type="button"
            id={`order-now-btn-${product.id || "item"}`}
            onClick={() => onViewDetails(product)}
            aria-label={`Lihat butiran ${product.name || "produk"}`}
            title="Lihat butiran & pesan"
            className="min-w-[32px] h-[32px] sm:h-[38px] sm:px-3 rounded-xl bg-[#E8F6FF] hover:bg-[#3BA7F2]/20 text-[#0B3D91] font-bold text-[10px] sm:text-xs flex items-center justify-center gap-1 transition-colors shrink-0 cursor-pointer active:scale-[0.98]"
          >
            <Eye className="w-3.5 h-3.5 text-[#0B3D91] shrink-0" />
            <span className="hidden sm:inline">Info</span>
          </button>
        </div>
      </div>

      {/* Lightbox Modal */}
      <ImageLightbox
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        productName={product.name || ""}
        category={product.category}
        cookedImageUrl={usableCookedRaw || usableOriginalRaw || undefined}
        packagingImageUrl={usablePackagingRaw || undefined}
        activeType={activeImageType}
        onSelectType={(type) => setShowPackaging(type === "packaging")}
      />
    </div>
  );
};
