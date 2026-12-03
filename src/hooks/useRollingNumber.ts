import { useEffect, useState } from "react";

/**
 * 数值滚动入场：从 target 之上 3600 开始快速回落并锁定到 target。
 * 语义上表达「点数被清空」，同时避免 HUD 数字是静止的。
 */
export function useRollingNumber(
  target: number,
  active: boolean,
  durationMs = 1300,
): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    if (!active) {
      setValue(target);
      return;
    }

    const from = target + 3600;
    const startedAt = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 4);
      setValue(Math.round(from + (target - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active, durationMs]);

  return value;
}
