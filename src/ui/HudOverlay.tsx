import { useEffect, useMemo, useState } from "react";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import { useRollingNumber } from "@/hooks/useRollingNumber";

const HINT_VISIBLE_MS = 8000;

/** 左上角身份与点数、右下角操作提示。刻意贴着画面边缘，绝不侵入中心。 */
export function HudOverlay() {
  const runnerId = useGodSpaceStore((s) => s.runnerId);
  const points = useGodSpaceStore((s) => s.points);
  const status = useGodSpaceStore((s) => s.status);
  const cameraMode = useGodSpaceStore((s) => s.cameraMode);
  const autoLook = useGodSpaceStore((s) => s.autoLook);
  const setAutoLook = useGodSpaceStore((s) => s.setAutoLook);
  const materialized = cameraMode === "third-person";

  const shownPoints = useRollingNumber(points, true);
  const [hintVisible, setHintVisible] = useState(true);
  const [focused, setFocused] = useState(
    () => typeof document === "undefined" || document.hasFocus(),
  );
  const finePointer = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches,
    [],
  );

  // 键盘焦点不在本页时（常见于 IDE 预览面板 / iframe），WASD 到不了这里，
  // 于是明确提示「点一下画面」，而不是让用户以为操作失灵
  useEffect(() => {
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // 每次切换视角都重新给出该阶段的操作提示
  useEffect(() => {
    setHintVisible(true);
    const timer = window.setTimeout(() => setHintVisible(false), HINT_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [cameraMode]);

  return (
    <>
      <div className="anim-fade-in pointer-events-none absolute left-[5vmin] top-[5vmin] z-20">
        <div className="font-mono text-[10px] tracking-oracle text-god/35">
          MAIN GOD SPACE
        </div>
        <div className="mt-3 flex items-baseline gap-3 font-mono text-[11px] text-god/60">
          <span className="tracking-[0.18em]">{runnerId}</span>
          <span className="h-3 w-px bg-god/20" />
          <span className="tracking-[0.14em]">奖励点数</span>
          <span className="text-[clamp(14px,1.7vmin,18px)] tabular-nums text-god/95 text-glow">
            {shownPoints}
          </span>
        </div>
        <div className="mt-1.5 text-[11px] tracking-[0.2em] text-aether/70">
          {status}
        </div>
      </div>

      {materialized && (
        <button
          type="button"
          onClick={() => setAutoLook(!autoLook)}
          aria-pressed={autoLook}
          title={autoLook ? "关闭后可用左/右键拖拽旋转视角" : "开启后移动鼠标即可旋转视角"}
          className={[
            "anim-fade-in pointer-events-auto absolute right-[5vmin] top-[5vmin] z-20",
            "flex items-center gap-2.5 font-mono text-[10px] tracking-[0.2em]",
            "text-god/45 transition-colors hover:text-god/85",
          ].join(" ")}
        >
          <span>鼠标视角</span>
          <span
            className={[
              "relative h-[14px] w-[26px] rounded-full border transition-colors duration-300",
              autoLook ? "border-god/50 bg-god/20" : "border-god/25 bg-transparent",
            ].join(" ")}
          >
            <span
              className={[
                "absolute top-1/2 h-[8px] w-[8px] -translate-y-1/2 rounded-full transition-all duration-300",
                autoLook ? "left-[15px] bg-god/90" : "left-[3px] bg-god/40",
              ].join(" ")}
            />
          </span>
        </button>
      )}

      <div
        className={[
          "pointer-events-none absolute bottom-[5vmin] right-[5vmin] z-20 text-right",
          "font-sans text-[11px] leading-[1.9] tracking-[0.16em] text-god/45",
          "transition-opacity duration-[1200ms]",
          hintVisible ? "opacity-100" : "opacity-0",
        ].join(" ")}
      >
        {materialized ? (
          <>
            <div>{autoLook ? "移动鼠标 · 环绕观察" : "左/右键拖拽 · 环绕观察"}</div>
            {finePointer && <div>滚轮 · 推近拉远</div>}
            <div>WASD · 移动</div>
          </>
        ) : (
          <div>点击光球 · 唤醒主神</div>
        )}
      </div>

      {materialized && !focused && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="anim-fade-in font-mono text-[12px] tracking-[0.28em] text-god/70 text-glow">
            点击画面 · 接管键盘
          </div>
        </div>
      )}
    </>
  );
}
