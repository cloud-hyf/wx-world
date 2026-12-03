import { useFrame } from "@react-three/fiber";
import {
  phaseAt,
  entrance,
  APPROACH_END,
} from "@/scene/entrance";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";

/**
 * 入场时钟：整个进场过程唯一的计时来源。
 * 3D 层读 entrance.t 做插值，DOM 层通过 store.phase 感知阶段切换，
 * 两者同源，因此不会出现「画面已经进去了、文案还在打字」的错位。
 */
export function EntranceClock() {
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const { phase, setPhase } = useGodSpaceStore.getState();

    if (phase === "space") {
      entrance.t = APPROACH_END;
      return;
    }

    entrance.t = Math.min(entrance.t + delta, APPROACH_END);

    const next = phaseAt(entrance.t);
    if (next !== phase) setPhase(next);
  });

  return null;
}
