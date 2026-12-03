/**
 * 入场时间轴常量与纯函数。
 *
 * 设计：`entrance.t` 是全局唯一的入场时钟（秒），由 Canvas 内的 EntranceClock 逐帧推进。
 * 3D 层直接读取 `entrance.t` 计算插值，DOM 层通过 store 的 phase 感知阶段切换，
 * 两者都以同一个时钟为准，因此不会出现画面与文案不同步。
 */

export type Phase = "converge" | "approach" | "space";

/** 粒子汇聚阶段结束 / 相机推进阶段开始的时刻（秒） */
export const CONVERGE_END = 3;
/** 相机推进结束、进入自由观察的时刻（秒） */
export const APPROACH_END = 5.4;

/** 相机入场起点与终点。theta 为绕 Y 轴的方位角，让入场是弧线逼近而非直线推进。 */
export const CAMERA_START = { radius: 24, height: 5.4, theta: -0.5 };
export const CAMERA_END = { radius: 8.6, height: 0.7, theta: 0.1 };

/** 相机入场起点坐标，用作 Canvas 的初始机位，避免首帧出现无意义的滑动 */
export const CAMERA_START_POSITION: [number, number, number] = [
  Math.sin(CAMERA_START.theta) * CAMERA_START.radius,
  CAMERA_START.height,
  Math.cos(CAMERA_START.theta) * CAMERA_START.radius,
];

export const entrance = { t: 0 };

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const p = clamp01(t);
  return 1 - Math.pow(1 - p, 3);
}

export function easeInOutCubic(t: number): number {
  const p = clamp01(t);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function phaseAt(t: number): Phase {
  if (t < CONVERGE_END) return "converge";
  if (t < APPROACH_END) return "approach";
  return "space";
}

/** 汇聚进度：0 → 1（越接近 1，粒子越贴近核心） */
export function convergeProgress(t: number): number {
  return easeOutCubic(t / CONVERGE_END);
}

/** 相机推进进度：0 → 1（仅在推进阶段生效，用作光尘淡入等） */
export function approachProgress(t: number): number {
  return easeInOutCubic((t - CONVERGE_END) / (APPROACH_END - CONVERGE_END));
}

/**
 * 相机入场进度：0 → 1，贯穿整个入场时间轴。
 *
 * 与 approachProgress 不同，它从第 0 秒起就大于 0，因此相机全程都在缓慢推进，
 * 汇聚阶段不再静止 —— 入场是一镜到底的连续运镜，而不是「静止 + 推进」两个镜头。
 */
export function entranceProgress(t: number): number {
  return easeInOutCubic(t / APPROACH_END);
}
