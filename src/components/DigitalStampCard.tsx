import React from "react";
import { Check } from "lucide-react";
import kadSetemLoyaltiImg from "../assets/images/kad_setem_loyalti_1797354145948.jpg";

interface DigitalStampCardProps {
  /** Bilangan setem yang sudah terisi daripada backend */
  filledCount?: number;
  /** Jumlah sasaran slot pada kad (lalai: 10) */
  totalSlots?: number;
  /** Nama ganjaran (cth: PERCUMA) */
  rewardLabel?: string;
  /** Mod pratonton sebelum pelanggan membuat carian */
  isPreview?: boolean;
}

const STAMP_CARD_IMAGE_SRC = kadSetemLoyaltiImg;

/** Koordinat pusat tepat 10 bulatan pada gambar kad (1536 x 1024) */
const SLOT_POSITIONS: ReadonlyArray<{ slot: number; cx: number; cy: number }> = [
  { slot: 1, cx: 18.52, cy: 39.16 },
  { slot: 2, cx: 34.28, cy: 39.16 },
  { slot: 3, cx: 49.90, cy: 39.16 },
  { slot: 4, cx: 65.56, cy: 39.16 },
  { slot: 5, cx: 81.28, cy: 39.16 },
  { slot: 6, cx: 18.52, cy: 60.35 },
  { slot: 7, cx: 34.28, cy: 60.35 },
  { slot: 8, cx: 49.93, cy: 60.35 },
  { slot: 9, cx: 65.56, cy: 60.35 },
  { slot: 10, cx: 81.28, cy: 60.35 },
];

export const DigitalStampCard: React.FC<DigitalStampCardProps> = ({
  filledCount = 4,
  totalSlots = 10,
  isPreview = false,
}) => {
  const safeTotal = Math.max(1, Math.min(20, totalSlots));
  const safeFilled = Math.max(0, Math.min(safeTotal, filledCount));

  return (
    <div id="kad-stamp-loyalti-card" className="space-y-2.5">
      <div className="relative w-full aspect-[3/2] rounded-2xl sm:rounded-3xl overflow-hidden border border-blue-200 shadow-md bg-[#EBF5FF]">
        <img
          src={STAMP_CARD_IMAGE_SRC}
          alt="Kad Setem Loyalti FrozenBergerak"
          className="w-full h-full object-cover block select-none"
        />

        {/* 10 Slot Dinamik: Slot diperoleh (lori biru bergerak + tanda semak ✓), slot baki (bulatan putus-putus bernombor) */}
        {SLOT_POSITIONS.map(({ slot, cx, cy }) => {
          if (slot > safeTotal) return null;
          const isStamped = slot <= safeFilled;

          return (
            <div
              key={`stamp-slot-dynamic-${slot}`}
              style={{
                left: `${cx}%`,
                top: `${cy}%`,
                width: isStamped ? "13.5%" : "13.9%",
                transform: "translate(-50%, -50%)",
              }}
              className="absolute aspect-square pointer-events-none"
              aria-label={
                isStamped
                  ? `Slot ${slot} terisi setem lori FrozenBergerak`
                  : `Slot ${slot} kosong`
              }
            >
              {isStamped ? (
                <div className="relative w-full h-full rounded-full border-[2px] sm:border-[3px] border-[#2170D8]">
                  <span
                    className="absolute -top-[4%] -right-[4%] w-[27%] aspect-square rounded-full bg-[#1967D2] text-white border-[1.5px] sm:border-2 border-white flex items-center justify-center shadow-xs"
                    aria-hidden="true"
                  >
                    <Check className="w-[62%] h-[62%] stroke-[3]" />
                  </span>
                </div>
              ) : (
                <div className="w-full h-full rounded-full bg-white border-[2px] sm:border-[2.5px] border-dashed border-[#4D99F0] flex items-center justify-center">
                  <span className="text-xs sm:text-xl md:text-2xl font-extrabold text-[#2B7DE0] tabular-nums leading-none">
                    {slot}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!isPreview && (
        <div className="flex items-center justify-between text-xs font-bold text-blue-900 px-1 tabular-nums">
          <span>Kemajuan Kad Setem Loyalti</span>
          <span className="text-blue-700">
            {safeFilled} / {safeTotal} Setem
          </span>
        </div>
      )}
    </div>
  );
};
