import { useEffect, useState } from "react";

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  "pointerdown",
  "pointermove",
  "wheel",
  "touchstart",
  "keydown",
];

/**
 * 全局空闲探测：任意交互把状态重置为「活跃」，静默 delayMs 后回到「空闲」。
 * 主神空间用它来决定何时恢复相机自转。
 */
export function useIdleTimer(delayMs: number): boolean {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    let timer = 0;

    const markActive = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), delayMs);
    };

    ACTIVITY_EVENTS.forEach((event) =>
      window.addEventListener(event, markActive, { passive: true }),
    );
    markActive();

    return () => {
      window.clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((event) =>
        window.removeEventListener(event, markActive),
      );
    };
  }, [delayMs]);

  return idle;
}
