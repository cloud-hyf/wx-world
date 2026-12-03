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
  const controlMode = useGodSpaceStore((s) => s.controlMode);
  const setControlMode = useGodSpaceStore((s) => s.setControlMode);
  const materialized = cameraMode === "third-person";
  const actionMode = controlMode === "action";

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

  // 每次切换视角或操作模式都重新给出当前的操作提示
  useEffect(() => {
    setHintVisible(true);
    const timer = window.setTimeout(() => setHintVisible(false), HINT_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [cameraMode, controlMode]);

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
        <div className="anim-fade-in pointer-events-auto absolute right-[5vmin] top-[5vmin] z-20 flex flex-col items-end gap-2.5 font-mono text-[10px] tracking-[0.2em]">
          <span className="text-god/35" title="快捷键 V 也可切换">
            操作模式 · V
          </span>
          <div
            className="flex overflow-hidden rounded-full border border-god/20"
            role="group"
            aria-label="操作模式"
          >
            {(
              [
                { id: "action", label: "动作" },
                { id: "classic", label: "经典" },
              ] as const
            ).map((mode) => {
              const active = controlMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setControlMode(mode.id)}
                  aria-pressed={active}
                  title={
                    mode.id === "action"
                      ? "动作模式：移动鼠标转视角，角色朝移动方向转身"
                      : "经典模式：光标自由，拖拽转视角，角色面向镜头、S 后退"
                  }
                  className={[
                    "px-3 py-1.5 transition-colors duration-200",
                    active
                      ? "bg-god/15 text-god/95"
                      : "text-god/40 hover:text-god/80",
                  ].join(" ")}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>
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
          actionMode ? (
            <>
              <div>移动鼠标 · 环绕观察</div>
              {finePointer && <div>滚轮 · 推近拉远</div>}
              <div>WASD · 单击走 / 双击跑 / 三击冲刺</div>
              <div>Shift + 方向 · 翻滚　J · 攻击</div>
              <div>Alt · 释放光标</div>
            </>
          ) : (
            <>
              <div>左/右键拖拽 · 环绕观察</div>
              {finePointer && <div>滚轮 · 推近拉远</div>}
              <div>WASD · 单击走 / 双击跑 / 三击冲刺</div>
              <div>Shift + 方向 · 翻滚　J · 攻击</div>
              <div>V · 切换操作模式</div>
            </>
          )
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
