import { create } from "zustand";
import { INITIAL_HUD } from "@/data/hud";
import { CLICK_LINES, type VoiceLine } from "@/data/voiceLines";
import { APPROACH_END, entrance, type Phase } from "@/scene/entrance";

/** 视角状态机：未实体化时是第一人称环视，点击主神后进入第三人称 */
export type CameraMode = "first-person" | "third-person";

/**
 * 操作模式（参照剑灵）：
 * - action  动作模式：指针锁定，移动鼠标直接转视角，角色朝移动方向转身；
 * - classic 经典模式：光标自由，按住鼠标拖拽转视角，角色始终面向镜头，S 后退。
 */
export type ControlMode = "action" | "classic";

interface GodSpaceState {
  phase: Phase;
  cameraMode: CameraMode;
  /** 当前正在播报的台词；voiceSeq 让同一句重复播报也能触发动画 */
  voice: VoiceLine | null;
  voiceSeq: number;
  hover: boolean;
  /** 两套操作模式，可随时切换（HUD 按钮 / 快捷键 V） */
  controlMode: ControlMode;
  /** 点击冲击计数器，3D 层订阅它来触发脉动 */
  pulse: number;
  clickCount: number;
  runnerId: string;
  points: number;
  status: string;

  setPhase: (phase: Phase) => void;
  enterThirdPerson: () => void;
  skip: () => void;
  speak: (line: VoiceLine) => void;
  setHover: (hover: boolean) => void;
  setControlMode: (mode: ControlMode) => void;
  toggleControlMode: () => void;
  triggerPulse: () => void;
}

export const useGodSpaceStore = create<GodSpaceState>((set, get) => ({
  phase: "converge",
  cameraMode: "first-person",
  voice: null,
  voiceSeq: 0,
  hover: false,
  controlMode: "action",
  pulse: 0,
  clickCount: 0,
  runnerId: INITIAL_HUD.runnerId,
  points: INITIAL_HUD.points,
  status: INITIAL_HUD.status,

  setPhase: (phase) => set({ phase }),

  enterThirdPerson: () => {
    if (get().cameraMode === "third-person") return;
    set({ cameraMode: "third-person", status: "轮回者已实体化" });
  },

  skip: () => {
    if (get().phase === "space") return;
    // 把入场时钟直接推到终点，3D 层会在半秒内平滑追上，不会硬切
    entrance.t = APPROACH_END;
    set({ phase: "space" });
  },

  speak: (line) => set((state) => ({ voice: line, voiceSeq: state.voiceSeq + 1 })),

  setHover: (hover) => set({ hover }),

  setControlMode: (controlMode) => set({ controlMode }),

  toggleControlMode: () =>
    set((state) => ({
      controlMode: state.controlMode === "action" ? "classic" : "action",
    })),

  triggerPulse: () => {
    const next = get().clickCount;
    set({
      pulse: get().pulse + 1,
      clickCount: next + 1,
    });
    get().speak(CLICK_LINES[next % CLICK_LINES.length]);
  },
}));
