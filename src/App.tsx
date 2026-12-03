import { useState } from "react";
import { usePerformanceTier } from "@/hooks/usePerformanceTier";
import { usePhaseAnnouncements } from "@/hooks/usePhaseAnnouncements";
import { isWebGLAvailable } from "@/lib/webgl";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import GodSpace from "@/scene/GodSpace";
import { FilmOverlay } from "@/ui/FilmOverlay";
import { HudOverlay } from "@/ui/HudOverlay";
import { IntroSequence } from "@/ui/IntroSequence";
import { ReticleCursor } from "@/ui/ReticleCursor";
import { VoiceBar } from "@/ui/VoiceBar";

/**
 * 页面编排：3D 场景铺满全屏，其余各层按阶段与职责贴在它之上。
 * 层次自下而上 —— 场景 < 介质（暗角/颗粒）< HUD 与字幕 < 进入序列 < 光标。
 *
 * 没有 WebGL 时不挂场景，其余各层照常工作：用户仍会经历完整的进入序列与播报，
 * 只是看到的是一片虚空 —— 对主神空间这个题材来说，这恰好是个体面的兜底。
 */
export default function App() {
  const tier = usePerformanceTier();
  const phase = useGodSpaceStore((s) => s.phase);
  const [webgl] = useState(isWebGLAvailable);

  usePhaseAnnouncements();

  return (
    <main
      className="relative h-full w-full overflow-hidden bg-void"
      // 预览面板 / iframe 里页面默认拿不到键盘焦点，点一下画面把键盘交回来
      onPointerDown={() => window.focus()}
    >
      {webgl && <GodSpace tier={tier} />}

      <FilmOverlay tier={tier} />

      {phase === "space" && <HudOverlay />}
      <VoiceBar />

      {phase !== "space" && <IntroSequence />}

      <ReticleCursor />
    </main>
  );
}
