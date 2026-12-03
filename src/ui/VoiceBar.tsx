import { useEffect, useState } from "react";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import { useTypewriter } from "@/hooks/useTypewriter";
import { cn } from "@/lib/utils";

/** 打完最后一个字之后，字幕停留的时间 */
const HOLD_MS = 4000;

const TONE_CLASS: Record<string, string> = {
  system: "text-god/75",
  verdict: "text-aether/90",
  warning: "text-verdict/85",
};

/** 底部播报字幕条。主神说话时，画面其他地方都应该安静下来。 */
export function VoiceBar() {
  const voice = useGodSpaceStore((s) => s.voice);
  const voiceSeq = useGodSpaceStore((s) => s.voiceSeq);
  const [visible, setVisible] = useState(false);

  const { shown, done } = useTypewriter(voice?.text ?? "", {
    charMs: 62,
    startDelayMs: 220,
    resetKey: voiceSeq,
  });

  useEffect(() => {
    setVisible(Boolean(voice));
  }, [voice, voiceSeq]);

  useEffect(() => {
    if (!done || !visible) return;
    const timer = window.setTimeout(() => setVisible(false), HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [done, visible]);

  if (!voice) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[13vmin] z-20 flex justify-center px-[10vmin]">
      <div
        className={cn(
          "flex max-w-[46rem] flex-col items-center gap-3 transition-opacity duration-[800ms]",
          visible ? "opacity-100" : "opacity-0",
        )}
      >
        <span className="h-4 w-px bg-god/25" />
        <p
          className={cn(
            "text-center font-serif text-[clamp(13px,1.95vmin,17px)] leading-relaxed tracking-[0.15em]",
            TONE_CLASS[voice.tone] ?? TONE_CLASS.system,
          )}
        >
          {shown}
          {!done && (
            <span className="anim-caret ml-1 inline-block h-[0.9em] w-[2px] translate-y-[2px] bg-god/60" />
          )}
        </p>
        <span className="h-4 w-px bg-god/25" />
      </div>
    </div>
  );
}
