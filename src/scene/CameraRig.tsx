import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { SCENE_CONFIG } from "@/data/scene";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import {
  CAMERA_END,
  CAMERA_START,
  entrance,
  entranceProgress,
  lerp,
} from "@/scene/entrance";
import { player } from "@/scene/player";

/** 主神球心：入场镜头的注视点 */
const SPHERE_CENTER = new THREE.Vector3(0, SCENE_CONFIG.sphereY, 0);

/**
 * 第三人称：剑灵式鼠标视角。
 *
 * 相机默认停在人物背后、朝向正前方；鼠标直接控制水平与俯仰，
 * 按住 Alt 释放鼠标（方便点 UI），松开后自动重新锁定。
 * 人物仍然按 WASD 移动，移动方向以相机水平朝向为基准。
 */
const THIRD_PERSON_DISTANCE = 6.5;
const THIRD_PERSON_MIN_DISTANCE = 3.2;
const THIRD_PERSON_MAX_DISTANCE = 12;
const THIRD_PERSON_FOCUS = 1.4;
const THIRD_PERSON_PITCH_MIN = -0.1;
const THIRD_PERSON_PITCH_MAX = 1.1;
const THIRD_PERSON_PITCH_START = 0.05;
const MOUSE_YAW = 0.0028;
const MOUSE_PITCH = 0.0022;

/**
 * 相机状态机。
 *
 *   入场 / 待唤醒 —— 沿弧线从远处推进并停在光球正前方，此后机位钉死、
 *                   一直顶着光球等待点击，不切换到别的镜头；
 *   第三人称      —— 点击光球后自建鼠标视角（指针锁定），默认人物背后、朝正前方。
 */
export function CameraRig() {
  const phase = useGodSpaceStore((s) => s.phase);
  const cameraMode = useGodSpaceStore((s) => s.cameraMode);
  const controlMode = useGodSpaceStore((s) => s.controlMode);
  const { camera, gl } = useThree();

  const orbitPosition = useRef(new THREE.Vector3());
  const desiredTarget = useRef(new THREE.Vector3());
  const desiredPosition = useRef(new THREE.Vector3());

  // 第三人称视角状态
  const yaw = useRef(0);
  const pitch = useRef(THIRD_PERSON_PITCH_START);
  const thirdDistance = useRef(THIRD_PERSON_DISTANCE);
  const altHeld = useRef(false);
  const prevMode = useRef(cameraMode);
  const smoothedTarget = useRef(new THREE.Vector3());

  // 指针锁定 + 鼠标视角 + Alt 释放
  useEffect(() => {
    const canvas = gl.domElement;

    const requestLock = () => {
      const state = useGodSpaceStore.getState();
      if (state.phase !== "space" || state.cameraMode !== "third-person") return;
      // 指针锁定只属于「动作模式」；经典模式保留自由光标
      if (state.controlMode !== "action") return;
      if (altHeld.current) return;
      if (document.pointerLockElement === canvas) return;

      try {
        const result = canvas.requestPointerLock() as unknown as
          | Promise<void>
          | undefined;
        result?.catch?.(() => {});
      } catch {
        // 浏览器拒绝锁定时保持自由光标，下一次点击会再尝试
      }
    };

    const applyLook = (dx: number, dy: number) => {
      yaw.current -= dx * MOUSE_YAW;
      pitch.current = Math.min(
        THIRD_PERSON_PITCH_MAX,
        Math.max(
          THIRD_PERSON_PITCH_MIN,
          pitch.current + dy * MOUSE_PITCH,
        ),
      );
    };

    const onClick = (event: MouseEvent) => {
      if (event.target !== canvas) return;
      requestLock();
    };

    // 未锁定时的拖拽视角：
    // - 动作模式下，Alt 临时释放光标后仍可右键拖拽作为兜底
    // - 经典模式下，左键 / 右键都可以按住拖动旋转视角
    let dragging = false;
    let dragPointerId = -1;
    let lastX = 0;
    let lastY = 0;
    let skipNextMove = false;

    const onPointerDown = (event: PointerEvent) => {
      if (event.target !== canvas) return;
      const state = useGodSpaceStore.getState();
      if (state.phase !== "space" || state.cameraMode !== "third-person") return;
      if (document.pointerLockElement === canvas) return;
      if (event.button !== 0 && event.button !== 2) return;
      if (state.controlMode === "action" && event.button !== 2) return;
      // 阻止默认行为：右键不再弹菜单，左键也不会开始选中文本
      event.preventDefault();
      dragging = true;
      dragPointerId = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      // 捕获指针，拖出画布甚至拖到 HUD 上也仍然算这次拖拽
      try {
        canvas.setPointerCapture?.(event.pointerId);
      } catch {
        // 指针已失效时捕获会抛错，忽略即可，拖拽仍按坐标增量计算
      }
    };

    const stopDrag = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (event.pointerId === dragPointerId) {
        if (canvas.hasPointerCapture?.(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
        dragPointerId = -1;
      }
    };

    const onMouseMove = (event: MouseEvent) => {
      // 指针锁定时用原生 mouse 事件读取 movementX / movementY
      if (document.pointerLockElement !== canvas) return;
      if (altHeld.current) return;
      // 刚锁定时偶尔会跳一下，跳过第一帧并限制单帧位移
      if (skipNextMove) {
        skipNextMove = false;
        return;
      }
      applyLook(
        THREE.MathUtils.clamp(event.movementX, -120, 120),
        THREE.MathUtils.clamp(event.movementY, -120, 120),
      );
    };

    // 未锁定时的拖拽用 pointermove：指针被 capture 到画布后，
    // 浏览器仍会把 pointermove 冒泡到 document，拖出画布也不会中断。
    const onPointerMove = (event: PointerEvent) => {
      if (document.pointerLockElement === canvas) return;
      if (!dragging) return;
      applyLook(event.clientX - lastX, event.clientY - lastY);
      lastX = event.clientX;
      lastY = event.clientY;
    };

    const onPointerLockChange = () => {
      if (document.pointerLockElement === canvas) {
        skipNextMove = true;
      } else {
        dragging = false;
      }
    };

    const onContextMenu = (event: MouseEvent) => {
      if (event.target === canvas) event.preventDefault();
    };

    // 滚轮拉远 / 放大第三人称镜头
    const onWheel = (event: WheelEvent) => {
      const state = useGodSpaceStore.getState();
      if (state.phase !== "space" || state.cameraMode !== "third-person") return;
      event.preventDefault();
      thirdDistance.current = THREE.MathUtils.clamp(
        thirdDistance.current + event.deltaY * 0.01,
        THIRD_PERSON_MIN_DISTANCE,
        THIRD_PERSON_MAX_DISTANCE,
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      // V：随时在动作模式 / 经典模式之间切换
      if (event.code === "KeyV" && !event.repeat) {
        const state = useGodSpaceStore.getState();
        if (state.phase === "space" && state.cameraMode === "third-person") {
          state.toggleControlMode();
        }
        return;
      }
      if (event.key !== "Alt") return;
      altHeld.current = true;
      event.preventDefault();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== "Alt") return;
      altHeld.current = false;
      requestLock();
    };

    document.addEventListener("click", onClick);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", stopDrag);
    document.addEventListener("pointercancel", stopDrag);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("contextmenu", onContextMenu);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", stopDrag);
      document.removeEventListener("pointercancel", stopDrag);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
      canvas.removeEventListener("wheel", onWheel);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    };
  }, [gl]);

  // 离开第三人称时释放鼠标
  useEffect(() => {
    if (cameraMode !== "third-person" && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [cameraMode]);

  // 进入动作模式时立刻接管鼠标：点击 HUD 切换按钮 / 点击光球都发生用户手势内
  useEffect(() => {
    if (cameraMode !== "third-person" || controlMode !== "action") return;
    const canvas = gl.domElement;
    if (document.pointerLockElement === canvas) return;
    try {
      const result = canvas.requestPointerLock() as unknown as
        | Promise<void>
        | undefined;
      result?.catch?.(() => {});
    } catch {
      // 拿不到锁就等下一次画布点击
    }
  }, [cameraMode, controlMode, gl]);

  // 切到经典模式时立即交还光标，改由拖拽旋转
  useEffect(() => {
    if (controlMode !== "action" && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [controlMode]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);

    // 入场到「待唤醒」是同一个镜头：沿弧线持续推进，停在光球正前方后机位钉死。
    // 入场结束不切镜头，继续顶着光球等待点击；只有点击光球才交给第三人称。
    if (phase !== "space" || cameraMode === "first-person") {
      const progress = entranceProgress(entrance.t);
      const radius = lerp(CAMERA_START.radius, CAMERA_END.radius, progress);
      const height = lerp(CAMERA_START.height, CAMERA_END.height, progress);
      const theta = lerp(CAMERA_START.theta, CAMERA_END.theta, progress);

      orbitPosition.current.set(
        Math.sin(theta) * radius,
        height,
        Math.cos(theta) * radius,
      );
      camera.position.lerp(orbitPosition.current, 1 - Math.exp(-delta * 5.5));
      camera.lookAt(SPHERE_CENTER);
      return;
    }

    if (prevMode.current !== "third-person") {
      // 刚切进来时回到「人物背后、正前方」的默认视角
      yaw.current = 0;
      pitch.current = THIRD_PERSON_PITCH_START;
      smoothedTarget.current.set(
        player.position.x,
        player.position.y + THIRD_PERSON_FOCUS,
        player.position.z,
      );
    }
    prevMode.current = "third-person";

    desiredTarget.current.set(
      player.position.x,
      player.position.y + THIRD_PERSON_FOCUS,
      player.position.z,
    );
    smoothedTarget.current.lerp(
      desiredTarget.current,
      1 - Math.exp(-delta * 16),
    );

    const distance = thirdDistance.current;
    const cosPitch = Math.cos(pitch.current);
    desiredPosition.current.set(
      smoothedTarget.current.x +
        Math.sin(yaw.current) * cosPitch * distance,
      smoothedTarget.current.y +
        Math.sin(pitch.current) * distance,
      smoothedTarget.current.z +
        Math.cos(yaw.current) * cosPitch * distance,
    );
    camera.position.lerp(desiredPosition.current, 1 - Math.exp(-delta * 12));
    camera.lookAt(smoothedTarget.current);
  });

  return null;
}
