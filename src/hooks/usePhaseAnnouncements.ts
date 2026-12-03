import { useEffect, useRef } from "react";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import { SPACE_ENTER_LINE } from "@/data/voiceLines";

/**
 * 进入主神空间后的第一句播报。
 * 它同时承担教学作用 —— 提示用户中央那个光球是可以点的。
 */
export function usePhaseAnnouncements() {
  const phase = useGodSpaceStore((s) => s.phase);
  const announcedRef = useRef(false);

  useEffect(() => {
    if (phase !== "space" || announcedRef.current) return;
    announcedRef.current = true;

    const timer = window.setTimeout(() => {
      useGodSpaceStore.getState().speak(SPACE_ENTER_LINE);
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [phase]);
}
