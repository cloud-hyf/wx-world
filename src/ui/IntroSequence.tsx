import { useEffect, useState } from "react";
import { INTRO_LINES } from "@/data/voiceLines";
import { useTypewriter } from "@/hooks/useTypewriter";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import { cn } from "@/lib/utils";

/**
 * 进入序列。三分之二的时间在播报，剩下的时间让位给 3D 层 ——
 * 文案消失的那一刻，正好是相机开始推向主神的那一刻。
 */
export function IntroSequence() {
  const phase = useGodSpaceStore((s) => s.phase);
  const skip = useGodSpaceStore((s) => s.skip);
  const [index, setIndex] = useState(0);

  const current = INTRO_LINES[Math.min(index, INTRO_LINES.length - 1)];
  const { shown, done } = useTypewriter(current.text, {
    charMs: 70,
    startDelayMs: index === 0 ? 420 : 200,
    resetKey: index,
  });

  useEffect(() => {
    if (!done || index >= INTRO_LINES.length - 1) return;
    const timer = window.setTimeout(() => setIndex((value) => value + 1), 420);
    return () => window.clearTimeout(timer);
  }, [done, index]);

  const fading = phase === "approach";
  const progress = (index + (done ? 1 : 0)) / INTRO_LINES.length;

  return (
    <div
      onClick={skip}
      className={cn(
        "absolute inset-0 z-30 flex flex-col items-center justify-center bg-void/95 px-[8vmin]",
        fading ? "anim-fade-out-up pointer-events-none" : "anim-fade-in cursor-pointer",
      )}
    >
      <div className="w-full max-w-[26rem]">
        <div className="font-mono text-[10px] tracking-oracle text-aether/70">
          MAIN GOD SPACE
        </div>

        <div className="mt-10 space-y-4">
          {INTRO_LINES.slice(0, index).map((line) => (
            <p
              key={line.id}
              className="font-serif text-[clamp(14px,2.05vmin,19px)] leading-relaxed tracking-[0.14em] text-god/40"
            >
              {line.text}
            </p>
          ))}

          <p
            className={cn(
              "font-serif text-[clamp(14px,2.05vmin,19px)] leading-relaxed tracking-[0.14em]",
              current.tone === "verdict" ? "text-god/95 text-glow" : "text-god/75",
            )}
          >
            {shown}
            {!done && (
              <span className="anim-caret ml-1 inline-block h-[0.95em] w-[2px] translate-y-[2px] bg-god/80" />
            )}
          </p>
        </div>

        <div className="mt-12 h-px w-full bg-god/10">
          <div
            className="h-px bg-aether/70 transition-[width] duration-500 ease-out"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <div className="mt-3 flex justify-between font-mono text-[10px] tracking-[0.24em] text-god/30">
          <span>身份确认中</span>
          <span>{String(Math.round(progress * 100)).padStart(3, "0")}%</span>
        </div>
      </div>

      <button
        type="button"
        onClick={skip}
        className="absolute bottom-[6vmin] right-[6vmin] font-mono text-[10px] tracking-[0.24em] text-god/35 transition-colors duration-300 hover:text-god/80"
      >
        跳过 SKIP
      </button>
    </div>
  );
}
