import { useState } from "react";
import { PERFORMANCE_TIERS, type PerformanceTier } from "@/data/scene";

/**
 * 首帧前做一次同步的设备能力探测，决定渲染档位。
 * 判断依据：指针类型（触摸设备普遍更弱）、逻辑核心数、内存上限、设备像素比。
 */
function detectTier(): PerformanceTier {
  if (typeof window === "undefined") return PERFORMANCE_TIERS.medium;

  const dpr = window.devicePixelRatio || 1;
  const cores = navigator.hardwareConcurrency || 4;
  const memory =
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

  if (coarsePointer) {
    return cores >= 8 && memory >= 6
      ? PERFORMANCE_TIERS.medium
      : PERFORMANCE_TIERS.low;
  }

  if (cores >= 8 && memory >= 8) return PERFORMANCE_TIERS.high;
  return PERFORMANCE_TIERS.medium;
}

export function usePerformanceTier(): PerformanceTier {
  const [tier] = useState<PerformanceTier>(detectTier);
  return tier;
}
