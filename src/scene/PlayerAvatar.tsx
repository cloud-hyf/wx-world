import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG } from "@/data/scene";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import {
  clampToPlaza,
  player,
  PLAYER_HEIGHT,
  PLAYER_SPEED,
} from "@/scene/player";

const UP = new THREE.Vector3(0, 1, 0);

/** 轮回者模型：Unreal Animation Library 标准人偶（单骨架 + 43 条命名动画） */
const MODEL_URL = new URL("../ui/glb/UAL1_Standard.glb", import.meta.url).href;

/** 从动画库里按名字取片段 */
function findClip(
  clips: THREE.AnimationClip[],
  name: string,
): THREE.AnimationClip | null {
  return clips.find((clip) => clip.name === name) ?? null;
}

/** 方向键集合：用于判断「Shift + 方向」是否成立 */
const DIRECTION_CODES = [
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
];

/**
 * 把一次键盘事件归一到 WASD / 方向键的规范码。
 *
 * 优先用 event.code（不受大小写与输入法影响）；若宿主环境没给 code，
 * 再退回 event.key —— 中文输入法把 key 变成 "Process" 时这一步会落空，
 * 但 code 那一关通常仍然有效，两层兜底能覆盖绝大多数环境。
 */
function normalizeKey(event: KeyboardEvent): string | null {
  const { code, key } = event;
  if (code === "KeyW" || code === "KeyA" || code === "KeyS" || code === "KeyD") {
    return code;
  }
  if (
    code === "ArrowUp" ||
    code === "ArrowDown" ||
    code === "ArrowLeft" ||
    code === "ArrowRight"
  ) {
    return code;
  }
  if (code === "ShiftLeft" || code === "ShiftRight") {
    return code;
  }
  const lower = key?.toLowerCase();
  if (code === "Space" || key === " " || key === "Spacebar") {
    return "Space";
  }
  if (lower === "w" || lower === "a" || lower === "s" || lower === "d") {
    return `Key${lower.toUpperCase()}`;
  }
  if (lower === "arrowup" || lower === "arrowdown" || lower === "arrowleft" || lower === "arrowright") {
    return code || key;
  }
  return null;
}

/** 起跳初速度与重力：约 0.93 个单位的跳跃高度 */
const JUMP_SPEED = 6.1;
const GRAVITY = 20;
/** 移动动画播放倍速：Sprint_Loop 一个循环 0.67s，按 7 单位/秒的移速取 1.8 减少滑步 */
const RUN_TIME_SCALE = 1.8;
/** 常规行走速度与动画倍速（Walk_Loop 一个循环 1.33s） */
const WALK_SPEED = 2.8;
const WALK_TIME_SCALE = 1.6;
/** 中速跑：Jog_Fwd_Loop 一个循环 0.93s */
const JOG_SPEED = 4.8;
const JOG_TIME_SCALE = 1.5;
/** 连按方向键的判定窗口：320ms 内再按一次即升一档（走 → 跑 → 冲刺） */
const TAP_WINDOW = 320;
/** 翻滚：位移距离与过程时长（Roll 原片 1.47s，按 2.2 倍速压到 0.65s） */
const ROLL_DISTANCE = 4.2;
const ROLL_TIME = 0.65;
/** 滞空动画播放倍速，0.61s 的滞空里刚好完成一组收腿循环 */
const JUMP_TIME_SCALE = 1.3;
/** 落地缓冲动作压到的时长，之后淡回行走 / 待机 */
const LAND_TIME = 0.5;

/**
 * 把当前角度沿最短方向逼近目标角度。
 * 经典模式下角色转向镜头方向时用它做平滑转身，避免转身瞬间甩头。
 */
function approachAngle(current: number, target: number, k: number): number {
  const TAU = Math.PI * 2;
  const diff = (((target - current + Math.PI) % TAU) + TAU) % TAU - Math.PI;
  return current + diff * k;
}

/**
 * 加载 GLB 并就地改造：
 * - 缩放到 PLAYER_HEIGHT，脚底对齐 y = 0
 * - 保留模型自带的蒙皮与材质（贴图已内嵌在 GLB 里）
 * - 待机 / 移动 / 滞空 / 落地四段动作交给 AnimationMixer 混合
 * - 关闭 raycast，免得挡住主神光球的点击
 */
function RunnerModel({
  mixerRef,
  walkActionRef,
  jogActionRef,
  runActionRef,
  idleActionRef,
  jumpActionRef,
  landActionRef,
  rollActionRef,
  attackActionsRef,
}: {
  mixerRef: MutableRefObject<THREE.AnimationMixer | null>;
  walkActionRef: MutableRefObject<THREE.AnimationAction | null>;
  jogActionRef: MutableRefObject<THREE.AnimationAction | null>;
  runActionRef: MutableRefObject<THREE.AnimationAction | null>;
  idleActionRef: MutableRefObject<THREE.AnimationAction | null>;
  jumpActionRef: MutableRefObject<THREE.AnimationAction | null>;
  landActionRef: MutableRefObject<THREE.AnimationAction | null>;
  rollActionRef: MutableRefObject<THREE.AnimationAction | null>;
  attackActionsRef: MutableRefObject<{
    jab: THREE.AnimationAction;
    cross: THREE.AnimationAction;
  } | null>;
}) {
  const { scene, animations } = useGLTF(MODEL_URL);

  const prepared = useMemo(() => {
    scene.updateMatrixWorld(true);
    // 这个模型带蒙皮，且骨架节点（Armature）带 90° 旋转：
    // 直接量几何包围盒会把「躺下的绑定姿态」当成真实尺寸，
    // 按它缩放会得到比例离谱的人。先让骨架矩阵就位，再按蒙皮后的顶点量一次真实高度。
    scene.traverse((object) => {
      const skinned = object as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh) skinned.skeleton.update();
    });
    const box = new THREE.Box3().setFromObject(scene, true);
    const size = new THREE.Vector3();
    box.getSize(size);

    const scale = size.y > 1e-4 ? PLAYER_HEIGHT / size.y : 1;
    const footprint = Math.max(size.x, size.z);
    const ringOuter = footprint * 0.42;

    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.raycast = () => null;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    });

    return { scale, offsetY: -box.min.y * scale, ringOuter };
  }, [scene]);

  // UAL1 的动画全部是原地动画（root 骨骼全程为 0），位移完全交给代码驱动，
  // 因此不需要像之前的 Mixamo 素材那样剔除根骨骼位移轨道。
  const clips = useMemo(() => {
    // 单击方向键走、双击跑、三击冲刺，三档各用一条循环动画
    const walk = findClip(animations, "Walk_Loop");
    const jog = findClip(animations, "Jog_Fwd_Loop");
    const run = findClip(animations, "Sprint_Loop");
    const idle = findClip(animations, "Idle_Loop");
    const jump = findClip(animations, "Jump_Loop");
    const land = findClip(animations, "Jump_Land");
    const roll = findClip(animations, "Roll");
    // 徒手连段：直拳 / 摆拳
    const jab = findClip(animations, "Punch_Jab");
    const cross = findClip(animations, "Punch_Cross");
    return { walk, jog, run, idle, jump, land, roll, jab, cross };
  }, [animations]);

  useEffect(() => {
    if (!clips.walk || !clips.idle) return;
    const mixer = new THREE.AnimationMixer(scene);

    const walkAction = mixer.clipAction(clips.walk);
    walkAction.play();
    walkAction.setEffectiveWeight(0);
    walkAction.setEffectiveTimeScale(0);

    const jogAction = clips.jog ? mixer.clipAction(clips.jog) : null;
    if (jogAction) {
      jogAction.play();
      jogAction.setEffectiveWeight(0);
      jogAction.setEffectiveTimeScale(0);
    }

    const runAction = clips.run ? mixer.clipAction(clips.run) : null;
    if (runAction) {
      runAction.play();
      runAction.setEffectiveWeight(0);
      runAction.setEffectiveTimeScale(0);
    }

    const idleAction = mixer.clipAction(clips.idle);
    idleAction.play();
    idleAction.setEffectiveWeight(1);

    let jumpAction: THREE.AnimationAction | null = null;
    if (clips.jump) {
      jumpAction = mixer.clipAction(clips.jump);
      jumpAction.play();
      jumpAction.setEffectiveWeight(0);
      // 滞空用 Jump_Loop 循环片段，0.61s 的滞空里播完约一组收腿动作
      jumpAction.setEffectiveTimeScale(JUMP_TIME_SCALE);
    }

    let landAction: THREE.AnimationAction | null = null;
    if (clips.land) {
      landAction = mixer.clipAction(clips.land);
      landAction.play();
      landAction.setEffectiveWeight(0);
      // 落地缓冲只取前半段，压到 0.5s，落地瞬间读起来更利落
      landAction.setEffectiveTimeScale(clips.land.duration / LAND_TIME);
      landAction.setLoop(THREE.LoopOnce, 1);
      landAction.clampWhenFinished = true;
    }

    let rollAction: THREE.AnimationAction | null = null;
    if (clips.roll) {
      rollAction = mixer.clipAction(clips.roll);
      rollAction.play();
      rollAction.setEffectiveWeight(0);
      // 1.47s 的原片压到 0.65s，和翻滚位移时长对齐
      rollAction.setEffectiveTimeScale(clips.roll.duration / ROLL_TIME);
      rollAction.setLoop(THREE.LoopOnce, 1);
      rollAction.clampWhenFinished = true;
    }

    let attackActions: { jab: THREE.AnimationAction; cross: THREE.AnimationAction } | null = null;
    if (clips.jab && clips.cross) {
      const jab = mixer.clipAction(clips.jab);
      const cross = mixer.clipAction(clips.cross);
      for (const action of [jab, cross]) {
        action.play();
        action.setEffectiveWeight(0);
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      attackActions = { jab, cross };
    }

    mixerRef.current = mixer;
    walkActionRef.current = walkAction;
    jogActionRef.current = jogAction;
    runActionRef.current = runAction;
    idleActionRef.current = idleAction;
    jumpActionRef.current = jumpAction;
    landActionRef.current = landAction;
    rollActionRef.current = rollAction;
    attackActionsRef.current = attackActions;

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      mixerRef.current = null;
      walkActionRef.current = null;
      jogActionRef.current = null;
      runActionRef.current = null;
      idleActionRef.current = null;
      jumpActionRef.current = null;
      landActionRef.current = null;
      rollActionRef.current = null;
      attackActionsRef.current = null;
    };
  }, [
    scene,
    clips,
    mixerRef,
    walkActionRef,
    jogActionRef,
    runActionRef,
    idleActionRef,
    jumpActionRef,
    landActionRef,
    rollActionRef,
    attackActionsRef,
  ]);

  return (
    <group scale={prepared.scale} position={[0, prepared.offsetY, 0]}>
      <primitive object={scene} />

      {/* 脚下光环：既是「已实体化」的标记，也让移动在近乎全黑的场景里有参照 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} raycast={() => null}>
        <ringGeometry args={[prepared.ringOuter * 0.78, prepared.ringOuter, 48]} />
        <meshBasicMaterial
          color={PALETTE.godRim}
          transparent
          opacity={0.2}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/**
 * 轮回者本体。
 *
 * 第一人称阶段它是隐藏的 —— 那段时间玩家还没有「身体」；点击主神后实体化，
 * 模型从地面长出，此后 WASD 驱动它在这块石台上行走。
 * 移动方向以相机水平朝向为基准，因此「前进」永远等于「推向画面深处」。
 *
 * 键盘监听挂在 document 的捕获阶段，而不是 window 的冒泡阶段：
 * 只要按键落在这个文档里就一定收得到，不会被中途的 stopPropagation 截胡。
 */
export function PlayerAvatar() {
  const cameraMode = useGodSpaceStore((s) => s.cameraMode);
  const controlMode = useGodSpaceStore((s) => s.controlMode);
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const walkActionRef = useRef<THREE.AnimationAction | null>(null);
  const jogActionRef = useRef<THREE.AnimationAction | null>(null);
  const runActionRef = useRef<THREE.AnimationAction | null>(null);
  const idleActionRef = useRef<THREE.AnimationAction | null>(null);
  const jumpActionRef = useRef<THREE.AnimationAction | null>(null);
  const landActionRef = useRef<THREE.AnimationAction | null>(null);
  const rollActionRef = useRef<THREE.AnimationAction | null>(null);
  const attackActionsRef = useRef<{
    jab: THREE.AnimationAction;
    cross: THREE.AnimationAction;
  } | null>(null);
  const walkBlend = useRef(0);
  const jumpBlend = useRef(0);
  const landBlend = useRef(0);
  /** 落地缓冲已播放的时长；-1 表示当前没有在播 */
  const landTimer = useRef(-1);
  /** 移动档位：1 走 / 2 跑 / 3 冲刺；gaitBlend 是档位之间的平滑值 */
  const gait = useRef(1);
  const gaitBlend = useRef(1);
  const tapState = useRef(new Map<string, { count: number; at: number }>());
  /** 翻滚状态 */
  const rollQueued = useRef(false);
  const rolling = useRef(false);
  const rollTime = useRef(0);
  const rollBlend = useRef(0);
  /** 攻击连段状态 */
  const attackQueued = useRef(false);
  const comboQueued = useRef(false);
  const attacking = useRef(false);
  const attackTime = useRef(0);
  const attackDuration = useRef(1);
  const attackIndex = useRef(0);
  const attackBlend = useRef(0);
  const activeAttack = useRef<THREE.AnimationAction | null>(null);
  const keys = useRef<Set<string>>(new Set());
  const growth = useRef(0);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const jumpQueued = useRef(false);
  const verticalSpeed = useRef(0);
  const grounded = useRef(true);

  const forward = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const move = useMemo(() => new THREE.Vector3(), []);
  const rollDir = useMemo(() => new THREE.Vector3(), []);
  const rimDir = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const onDown = (event: KeyboardEvent) => {
      if (event.code === "KeyJ") {
        // J：徒手攻击，连续按可接直拳 / 摆拳
        event.preventDefault();
        if (!event.repeat) attackQueued.current = true;
        return;
      }
      const code = normalizeKey(event);
      if (!code) return;
      if (code === "ShiftLeft" || code === "ShiftRight") {
        // Shift：必须配合方向键才翻滚；先按 Shift 再按方向键同样生效
        keys.current.add(code);
        if (!event.repeat && DIRECTION_CODES.some((key) => keys.current.has(key))) {
          rollQueued.current = true;
        }
        return;
      }
      if (code === "Space") {
        // 空格只用来起跳，顺便阻止页面滚动
        event.preventDefault();
        if (!event.repeat) jumpQueued.current = true;
        return;
      }
      // 方向键连按分档：单击走、双击跑、三击冲刺
      if (!event.repeat) {
        const now = performance.now();
        const prev = tapState.current.get(code);
        const count = prev && now - prev.at <= TAP_WINDOW ? prev.count + 1 : 1;
        tapState.current.set(code, { count, at: now });
        gait.current = Math.min(count, 3);
        // 按住 Shift 时按方向键 → 翻滚
        if (keys.current.has("ShiftLeft") || keys.current.has("ShiftRight")) {
          rollQueued.current = true;
        }
      }
      keys.current.add(code);
    };
    const onUp = (event: KeyboardEvent) => {
      const code = normalizeKey(event);
      if (code) keys.current.delete(code);
    };
    const onBlur = () => keys.current.clear();

    document.addEventListener("keydown", onDown, true);
    document.addEventListener("keyup", onUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("keydown", onDown, true);
      document.removeEventListener("keyup", onUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const materialized = cameraMode === "third-person";

    // 实体化：从地面向上长出来，而不是凭空闪现一个静止的人偶
    const growTarget = materialized ? 1 : 0;
    growth.current += (growTarget - growth.current) * (1 - Math.exp(-delta * 6));

    const group = groupRef.current;
    if (group) {
      const scale = Math.max(0.001, growth.current);
      group.visible = growth.current > 0.01;
      group.scale.set(scale, scale, scale);
    }

    // 轮廓补光：从主神方向斜上方打来。
    // distance 卡在脚底（2.4）以内，光只够到人物上半身，不会在地面留下光斑。
    const rim = rimLightRef.current;
    if (rim) {
      rimDir.set(-player.position.x, 0, -player.position.z);
      if (rimDir.lengthSq() > 1e-6) rimDir.normalize();
      rim.position.set(
        player.position.x + rimDir.x,
        player.position.y + 2.4,
        player.position.z + rimDir.z,
      );
      rim.visible = materialized;
      rim.intensity = materialized ? 1.7 : 0;
    }

    if (!materialized) {
      // 回到第一人称时把移动 / 跳跃 / 攻击状态清干净
      jumpQueued.current = false;
      verticalSpeed.current = 0;
      grounded.current = true;
      jumpBlend.current = 0;
      landBlend.current = 0;
      landTimer.current = -1;
      attacking.current = false;
      attackBlend.current = 0;
      comboQueued.current = false;
      activeAttack.current = null;
      rolling.current = false;
      rollQueued.current = false;
      rollBlend.current = 0;
      gait.current = 1;
      gaitBlend.current = 1;
      return;
    }

    const wasAirborne = !grounded.current;

    // 空格起跳 + 重力落地
    if (jumpQueued.current) {
      jumpQueued.current = false;
      if (grounded.current && !attacking.current && !rolling.current) {
        verticalSpeed.current = JUMP_SPEED;
        grounded.current = false;
        // 从第一帧重新播放滞空循环
        jumpActionRef.current?.reset().play();
      }
    }
    if (!grounded.current) {
      verticalSpeed.current -= GRAVITY * delta;
      player.position.y += verticalSpeed.current * delta;
      if (player.position.y <= SCENE_CONFIG.groundY) {
        player.position.y = SCENE_CONFIG.groundY;
        verticalSpeed.current = 0;
        grounded.current = true;
      }
    }
    const justLanded = wasAirborne && grounded.current;

    // 以相机的水平朝向为「前」
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();
    right.crossVectors(forward, UP).normalize();

    move.set(0, 0, 0);
    const pressed = keys.current;
    if (pressed.has("KeyW") || pressed.has("ArrowUp")) move.add(forward);
    if (pressed.has("KeyS") || pressed.has("ArrowDown")) move.sub(forward);
    if (pressed.has("KeyD") || pressed.has("ArrowRight")) move.add(right);
    if (pressed.has("KeyA") || pressed.has("ArrowLeft")) move.sub(right);

    const hasMoveInput = move.lengthSq() > 1e-6;
    if (hasMoveInput) move.normalize();

    // —— 翻滚（Shift + 方向）：优先级最高，期间锁住移动与攻击 ——
    if (rollQueued.current) {
      rollQueued.current = false;
      if (grounded.current && !attacking.current && !rolling.current) {
        if (hasMoveInput) {
          rollDir.copy(move);
        } else if (group) {
          // 没有方向输入时朝当前面朝方向翻滚
          rollDir.set(Math.sin(group.rotation.y), 0, Math.cos(group.rotation.y));
        }
        rollDir.y = 0;
        if (rollDir.lengthSq() > 1e-6) {
          rollDir.normalize();
          rolling.current = true;
          rollTime.current = 0;
          rollActionRef.current?.reset().play();
          if (group) group.rotation.y = Math.atan2(rollDir.x, rollDir.z);
        }
      }
    }
    if (rolling.current) {
      rollTime.current += delta;
      // 速度从高到底衰减，积分后正好滚出 ROLL_DISTANCE
      const t = Math.min(rollTime.current / ROLL_TIME, 1);
      const speed = ((2 * ROLL_DISTANCE) / ROLL_TIME) * (1 - t);
      player.position.addScaledVector(rollDir, speed * delta);
      clampToPlaza(player.position);
      if (rollTime.current >= ROLL_TIME) rolling.current = false;
    }

    // —— 徒手攻击：J 起手，攻击中再按可衔接下一段 ——
    const startAttack = () => {
      const actions = attackActionsRef.current;
      if (!actions) return;
      const action = attackIndex.current % 2 === 0 ? actions.jab : actions.cross;
      attackIndex.current += 1;
      action.reset();
      action.setEffectiveTimeScale(1);
      action.play();
      activeAttack.current = action;
      attackDuration.current = action.getClip().duration;
      attackTime.current = 0;
      attacking.current = true;
    };

    if (attackQueued.current) {
      attackQueued.current = false;
      if (grounded.current && !rolling.current) {
        if (!attacking.current) {
          startAttack();
        } else if (attackTime.current > attackDuration.current * 0.35) {
          comboQueued.current = true;
        }
      }
    }
    if (attacking.current) {
      attackTime.current += delta;
      if (attackTime.current >= attackDuration.current) {
        attacking.current = false;
        if (comboQueued.current) {
          comboQueued.current = false;
          startAttack();
        }
      }
    }

    const walking = hasMoveInput && !rolling.current;

    if (walking && !attacking.current) {
      const speed =
        gait.current >= 3 ? PLAYER_SPEED : gait.current === 2 ? JOG_SPEED : WALK_SPEED;
      player.position.addScaledVector(move, speed * delta);
      clampToPlaza(player.position);
    }

    // 朝向：
    // - 动作模式：角色朝移动方向转身（WASD 相对镜头）
    // - 经典模式：角色始终面向镜头正前方，A/D 侧移、S 后退
    if (group) {
      if (controlMode === "classic" && !rolling.current) {
        const targetYaw = Math.atan2(forward.x, forward.z);
        group.rotation.y = approachAngle(
          group.rotation.y,
          targetYaw,
          1 - Math.exp(-delta * 14),
        );
      } else if (walking && !attacking.current) {
        group.rotation.y = Math.atan2(move.x, move.z);
      }
      group.position.copy(player.position);
    }

    // 待机 / 走 / 跑 / 滞空 / 落地 / 攻击按权重混合，总和始终归一，不会闪 A-pose。
    const walkAction = walkActionRef.current;
    const jogAction = jogActionRef.current;
    const runAction = runActionRef.current;
    const idleAction = idleActionRef.current;
    const jumpAction = jumpActionRef.current;
    const landAction = landActionRef.current;
    const rollAction = rollActionRef.current;
    const attackActions = attackActionsRef.current;
    const mixer = mixerRef.current;
    if (walkAction && idleAction) {
      const airborne = !grounded.current;
      const moving = walking && !airborne && !attacking.current;

      const walkTarget = moving ? 1 : 0;
      walkBlend.current += (walkTarget - walkBlend.current) * (1 - Math.exp(-delta * 10));
      // 档位 1/2/3 之间平滑过渡，避免走跑切换时硬切
      gaitBlend.current +=
        (gait.current - gaitBlend.current) * (1 - Math.exp(-delta * 12));
      jumpBlend.current +=
        ((airborne ? 1 : 0) - jumpBlend.current) * (1 - Math.exp(-delta * 18));

      if (justLanded) {
        landTimer.current = 0;
        landAction?.reset().play();
      }
      if (landTimer.current >= 0) {
        landTimer.current += delta;
        if (landTimer.current > LAND_TIME) landTimer.current = -1;
      }
      const landTarget =
        landTimer.current >= 0 && landTimer.current < LAND_TIME * 0.55 ? 1 : 0;
      landBlend.current +=
        (landTarget - landBlend.current) * (1 - Math.exp(-delta * 16));

      // 攻击权重：起手快速淡入，收招后淡出
      attackBlend.current +=
        ((attacking.current ? 1 : 0) - attackBlend.current) * (1 - Math.exp(-delta * 20));
      if (!attacking.current && attackBlend.current < 0.01) {
        attackBlend.current = 0;
        activeAttack.current = null;
      }

      // 翻滚权重
      rollBlend.current +=
        ((rolling.current ? 1 : 0) - rollBlend.current) * (1 - Math.exp(-delta * 22));

      const walkWeight = walkBlend.current < 0.005 ? 0 : walkBlend.current;
      const jumpWeight = jumpBlend.current < 0.005 ? 0 : jumpBlend.current;
      const landWeight = landBlend.current < 0.005 ? 0 : landBlend.current;
      const attackWeight = attackBlend.current < 0.005 ? 0 : attackBlend.current;
      const rollWeight = rollBlend.current < 0.005 ? 0 : rollBlend.current;
      const locoWeight = Math.max(
        0,
        1 - jumpWeight - landWeight - attackWeight - rollWeight,
      );

      // 三档移动权重：b=1 全走，b=2 全跑，b=3 全冲刺
      const b = gaitBlend.current;
      let walkRatio = 0;
      let jogRatio = 0;
      let runRatio = 0;
      if (b <= 2) {
        walkRatio = Math.max(0, 2 - b);
        jogRatio = Math.max(0, b - 1);
      } else {
        jogRatio = Math.max(0, 3 - b);
        runRatio = Math.max(0, b - 2);
      }

      walkAction.setEffectiveWeight(walkWeight * walkRatio * locoWeight);
      walkAction.setEffectiveTimeScale(moving ? WALK_TIME_SCALE : 0);
      if (jogAction) {
        jogAction.setEffectiveWeight(walkWeight * jogRatio * locoWeight);
        jogAction.setEffectiveTimeScale(moving ? JOG_TIME_SCALE : 0);
      }
      if (runAction) {
        runAction.setEffectiveWeight(walkWeight * runRatio * locoWeight);
        runAction.setEffectiveTimeScale(moving ? RUN_TIME_SCALE : 0);
      }
      idleAction.setEffectiveWeight((1 - walkWeight) * locoWeight);
      if (jumpAction) jumpAction.setEffectiveWeight(jumpWeight);
      if (landAction) landAction.setEffectiveWeight(landWeight);
      if (rollAction) rollAction.setEffectiveWeight(rollWeight);
      if (attackActions) {
        attackActions.jab.setEffectiveWeight(
          activeAttack.current === attackActions.jab ? attackWeight : 0,
        );
        attackActions.cross.setEffectiveWeight(
          activeAttack.current === attackActions.cross ? attackWeight : 0,
        );
      }
    }
    if (mixer) mixer.update(delta);
  });

  return (
    <>
      <pointLight
        ref={rimLightRef}
        color={PALETTE.godRim}
        intensity={0}
        distance={2.4}
        decay={2}
        visible={false}
      />
      <group ref={groupRef} visible={false}>
        <Suspense fallback={null}>
          <RunnerModel
            mixerRef={mixerRef}
            walkActionRef={walkActionRef}
            jogActionRef={jogActionRef}
            runActionRef={runActionRef}
            idleActionRef={idleActionRef}
            jumpActionRef={jumpActionRef}
            landActionRef={landActionRef}
            rollActionRef={rollActionRef}
            attackActionsRef={attackActionsRef}
          />
        </Suspense>
      </group>
    </>
  );
}

useGLTF.preload(MODEL_URL);
