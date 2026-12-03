import * as THREE from "three";
import { SCENE_CONFIG } from "@/data/scene";

/**
 * 玩家运行时状态。
 *
 * 与 entrance 一样是一个可变的模块级单例：它的位置每帧都在变，
 * 若塞进 zustand，会把整棵 UI 拖进每秒 60 次的重渲染。
 */

/** 轮回者身高：与第一人称视高 1.6 相称的常人尺寸 */
export const PLAYER_HEIGHT = 1.75;
/** 第三人称相机注视点高度（相对玩家脚底），约在胸口 */
export const PLAYER_FOCUS_HEIGHT = 1.15;

/** 移动速度（世界单位 / 秒） */
export const PLAYER_SPEED = 7;
/** 活动半径：既不能走下广场，也不能钻进主神祭坛 */
export const PLAYER_MIN_RADIUS = 3.8;
export const PLAYER_MAX_RADIUS = 22;

export const player = {
  /** 脚底位置：站在祭坛第一层台阶旁 */
  position: new THREE.Vector3(0, SCENE_CONFIG.groundY, 4.4),
};

/** 把玩家约束在广场的可行走环带内 */
export function clampToPlaza(vector: THREE.Vector3): void {
  const radius = Math.hypot(vector.x, vector.z);
  if (radius < 1e-4) return;
  const clamped = Math.min(
    PLAYER_MAX_RADIUS,
    Math.max(PLAYER_MIN_RADIUS, radius),
  );
  if (clamped !== radius) {
    const scale = clamped / radius;
    vector.x *= scale;
    vector.z *= scale;
  }
}
