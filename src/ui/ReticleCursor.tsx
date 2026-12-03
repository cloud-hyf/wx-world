import { useEffect, useMemo, useRef, useState } from "react";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import { cn } from "@/lib/utils";

/**
 * 自定义光标：静止时是一个极小的点，悬停到主神上时张开成一个细环。
 * 只在「有精确指针」的设备上启用，触摸设备保留系统默认行为。
 *
 * 动作模式（指针锁定、鼠标转视角）下不显示 —— 系统中没有可见光标，
 * 只留一个冻结的光点反而碍事；经典模式与入场阶段则作为光标本体。
 */
export function ReticleCursor() {
  const hover = useGodSpaceStore((s) => s.hover);
  const cameraMode = useGodSpaceStore((s) => s.cameraMode);
  const finePointer = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches,
    [],
  );
  const [ready, setReady] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!finePointer) return;
    const onMove = (event: PointerEvent) => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      anchor.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0) translate(-50%, -50%)`;
      setReady(true);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [finePointer]);

  if (!finePointer) return null;

  // 第三人称阶段交给系统光标：动作模式由指针锁定隐去，经典模式直接显示箭头。
  if (cameraMode === "third-person") return null;

  return (
    // 这一层只是光标的可视载体：必须让指针事件穿透到 canvas，
    // 否则 OrbitControls 收不到拖拽，滚轮与点击也会被整屏吃掉。
    <div className="cursor-hidden pointer-events-none absolute inset-0 z-40">
      <div
        ref={anchorRef}
        className={cn(
          "pointer-events-none fixed left-0 top-0 transition-opacity duration-300",
          ready ? "opacity-100" : "opacity-0",
        )}
      >
        <div
          className={cn(
            "rounded-full border transition-all duration-[320ms] ease-out",
            hover
              ? "h-[46px] w-[46px] border-god/60 bg-god/5"
              : "h-[5px] w-[5px] border-transparent bg-god/40",
          )}
        />
      </div>
    </div>
  );
}
