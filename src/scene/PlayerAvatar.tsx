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

/** 轮回者模型（含 Mixamo 骨骼与行走动画） */
const MODEL_URL = new URL("../ui/glb/role_player.glb", import.meta.url).href;
/** 跳跃动画（纯骨骼，与 role_player 同一套 Mixamo 骨架） */
const JUMP_URL = new URL("../ui/glb/jump.glb", import.meta.url).href;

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
/** 一次完整跳跃的滞空时间，用来把 1.93s 的跳跃动画压进这段物理时间 */
const AIR_TIME = (2 * JUMP_SPEED) / GRAVITY;

/**
 * 用行走动画的第一帧做一段静止的「站立」动画。
 *
 * 模型只带了行走这一条动画，没有待机动作；停下时若只是把播放速度压到 0，
 * 人会定格在一个迈步的半途姿势上。这里把首帧抽出来做成静止片段，
 * 停下时淡入它，人物就回到刚实体化时的站姿。
 */
function createStandingClip(source: THREE.AnimationClip): THREE.AnimationClip {
  const clip = source.clone();
  clip.name = "standing";
  for (const track of clip.tracks) {
    const stride = track.getValueSize();
    const first = track.values.slice(0, stride);
    const values = new Float32Array(stride * 2);
    values.set(first, 0);
    values.set(first, stride);
    track.times = new Float32Array([0, 1]);
    track.values = values;
  }
  clip.resetDuration();
  return clip;
}

/**
 * 把 jump.glb 的动画整理成可直接在 role_player 骨架上播放的片段。
 *
 * jump.glb 与 role_player 是同一套 Mixamo 骨架（65 根骨骼、命名一致、静止姿态一致），
 * 唯一差别是 jump.glb 的 Armature 带 0.01 缩放，所以它的骨骼位移是厘米级 ——
 * 这里把 position 轨道统一乘 0.01 换算回米；位移轨道照例剔除，跳跃位移由物理驱动。
 */
function createJumpClip(source: THREE.AnimationClip): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const track of source.tracks) {
    if (/Hips\.position$/.test(track.name)) continue;
    const cloned = track.clone();
    if (/\.position$/.test(cloned.name)) {
      for (let i = 0; i < cloned.values.length; i++) cloned.values[i] *= 0.01;
    }
    tracks.push(cloned);
  }
  return new THREE.AnimationClip("jump", source.duration, tracks);
}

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
 * - 行走动画与站立姿态两条动作交给 AnimationMixer 混合
 * - 关闭 raycast，免得挡住主神光球的点击
 */
function RunnerModel({
  mixerRef,
  walkActionRef,
  idleActionRef,
  jumpActionRef,
}: {
  mixerRef: MutableRefObject<THREE.AnimationMixer | null>;
  walkActionRef: MutableRefObject<THREE.AnimationAction | null>;
  idleActionRef: MutableRefObject<THREE.AnimationAction | null>;
  jumpActionRef: MutableRefObject<THREE.AnimationAction | null>;
}) {
  const { scene, animations } = useGLTF(MODEL_URL);
  // 跳跃文件只有骨架和动画，没有网格；在同一个 mixer 里按骨骼名绑定即可
  const { animations: jumpAnimations } = useGLTF(JUMP_URL);

  const prepared = useMemo(() => {
    scene.updateMatrixWorld(true);
    // 这个模型带蒙皮，且骨架节点（Armature）带 90° 旋转：
    // 直接量几何包围盒会把「躺下的绑定姿态」当成真实尺寸（高度只有 0.44），
    // 缩放出 4 倍大的人，相机直接钻进模型内部什么也看不到。
    // 先让骨架矩阵就位，再按蒙皮后的顶点精确量一次，才拿到真实高度 1.83。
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

  // 这段 Mixamo 动画把根骨骼（Hips）的位移也烘焙了进来，且数值空间与 glTF 节点不一致：
  // 直接播放会把人拽到地下约 2.6 个单位，还会持续高速漂移（0.9 秒跑了 150 个单位）。
  // 人物位移本来就由代码驱动，这里去掉根骨骼位移轨道，只保留旋转，让人在原地走。
  const walkClip = useMemo(() => {
    const source = animations[0];
    if (!source) return null;
    return new THREE.AnimationClip(
      source.name,
      source.duration,
      source.tracks.filter((track) => !/Hips\.position$/.test(track.name)),
    );
  }, [animations]);

  const jumpClip = useMemo(() => {
    const source = jumpAnimations[0];
    if (!source) return null;
    return createJumpClip(source);
  }, [jumpAnimations]);

  useEffect(() => {
    if (!walkClip) return;
    const mixer = new THREE.AnimationMixer(scene);

    const walkAction = mixer.clipAction(walkClip);
    walkAction.play();
    walkAction.setEffectiveWeight(0);
    walkAction.setEffectiveTimeScale(0);

    const idleAction = mixer.clipAction(createStandingClip(walkClip));
    idleAction.play();
    idleAction.setEffectiveWeight(1);

    let jumpAction: THREE.AnimationAction | null = null;
    if (jumpClip) {
      jumpAction = mixer.clipAction(jumpClip);
      jumpAction.play();
      jumpAction.setEffectiveWeight(0);
      // 动画原速 1.93s，物理滞空只有 0.61s：整体加速，落地时正好播完
      jumpAction.setEffectiveTimeScale(jumpClip.duration / AIR_TIME);
      jumpAction.setLoop(THREE.LoopOnce, 1);
      jumpAction.clampWhenFinished = true;
    }

    mixerRef.current = mixer;
    walkActionRef.current = walkAction;
    idleActionRef.current = idleAction;
    jumpActionRef.current = jumpAction;

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      mixerRef.current = null;
      walkActionRef.current = null;
      idleActionRef.current = null;
      jumpActionRef.current = null;
    };
  }, [scene, walkClip, jumpClip, mixerRef, walkActionRef, idleActionRef, jumpActionRef]);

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
  const idleActionRef = useRef<THREE.AnimationAction | null>(null);
  const jumpActionRef = useRef<THREE.AnimationAction | null>(null);
  const walkBlend = useRef(0);
  const jumpBlend = useRef(0);
  const keys = useRef<Set<string>>(new Set());
  const growth = useRef(0);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const jumpQueued = useRef(false);
  const verticalSpeed = useRef(0);
  const grounded = useRef(true);

  const forward = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const move = useMemo(() => new THREE.Vector3(), []);
  const rimDir = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const onDown = (event: KeyboardEvent) => {
      const code = normalizeKey(event);
      if (!code) return;
      if (code === "Space") {
        // 空格只用来起跳，顺便阻止页面滚动
        event.preventDefault();
        if (!event.repeat) jumpQueued.current = true;
        return;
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
      // 回到第一人称时把跳跃状态清干净，避免带着速度切回第三人称
      jumpQueued.current = false;
      verticalSpeed.current = 0;
      grounded.current = true;
      jumpBlend.current = 0;
      return;
    }

    // 空格起跳 + 重力落地
    if (jumpQueued.current) {
      jumpQueued.current = false;
      if (grounded.current) {
        verticalSpeed.current = JUMP_SPEED;
        grounded.current = false;
        // 从第一帧重新播放加速后的跳跃动画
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

    const walking = move.lengthSq() > 1e-6;

    if (walking) {
      move.normalize();
      player.position.addScaledVector(move, PLAYER_SPEED * delta);
      clampToPlaza(player.position);
    }

    // 朝向：
    // - 动作模式：角色朝移动方向转身（WASD 相对镜头）
    // - 经典模式：角色始终面向镜头正前方，A/D 侧移、S 后退
    if (group) {
      if (controlMode === "classic") {
        const targetYaw = Math.atan2(forward.x, forward.z);
        group.rotation.y = approachAngle(
          group.rotation.y,
          targetYaw,
          1 - Math.exp(-delta * 14),
        );
      } else if (walking) {
        group.rotation.y = Math.atan2(move.x, move.z);
      }
      group.position.copy(player.position);
    }

    // 走路 / 跳跃 / 站立三段动作按状态平滑混合：
    // 滞空时跳跃动画接管，落地后与行走 / 站姿交叉淡出，不会定格在迈步或滞空姿势。
    const walkAction = walkActionRef.current;
    const idleAction = idleActionRef.current;
    const jumpAction = jumpActionRef.current;
    const mixer = mixerRef.current;
    if (walkAction && idleAction) {
      const airborne = !grounded.current;

      const walkTarget = walking && !airborne ? 1 : 0;
      walkBlend.current += (walkTarget - walkBlend.current) * (1 - Math.exp(-delta * 10));
      jumpBlend.current +=
        ((airborne ? 1 : 0) - jumpBlend.current) * (1 - Math.exp(-delta * 18));

      const walkWeight = walkBlend.current < 0.005 ? 0 : walkBlend.current;
      const jumpWeight = jumpBlend.current < 0.005 ? 0 : jumpBlend.current;

      walkAction.setEffectiveWeight(walkWeight * (1 - jumpWeight));
      walkAction.setEffectiveTimeScale(walking && !airborne ? 1 : 0);
      idleAction.setEffectiveWeight((1 - walkWeight) * (1 - jumpWeight));
      if (jumpAction) jumpAction.setEffectiveWeight(jumpWeight);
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
            idleActionRef={idleActionRef}
            jumpActionRef={jumpActionRef}
          />
        </Suspense>
      </group>
    </>
  );
}

useGLTF.preload(MODEL_URL);
useGLTF.preload(JUMP_URL);
