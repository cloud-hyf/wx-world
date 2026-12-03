import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG, type PerformanceTier } from "@/data/scene";
import { CAMERA_START_POSITION } from "@/scene/entrance";
import { CameraRig } from "@/scene/CameraRig";
import { DustField } from "@/scene/DustField";
import { EntranceClock } from "@/scene/EntranceClock";
import { HallGates } from "@/scene/HallGates";
import { MainGodSphere } from "@/scene/MainGodSphere";
import { GodPedestal } from "@/scene/GodPedestal";
import { GodBarrier } from "@/scene/GodBarrier";
import { PlayerAvatar } from "@/scene/PlayerAvatar";
import { PlazaFloor } from "@/scene/PlazaFloor";
import { PostFX } from "@/scene/PostFX";
import { RippleRings } from "@/scene/RippleRings";

/**
 * 主神空间场景。
 *
 * 色彩策略：关闭 three 的自动色彩管理，并把输出色彩空间设为线性，
 * 让 shader 里写的数值原样呈现 —— 全场景材质都是自写 shader，
 * 这样调色所见即所得，不会出现「编辑器里一套、真机另一套」的偏差。
 */
export default function GodSpace({ tier }: { tier: PerformanceTier }) {
  return (
    <Canvas
      flat
      legacy
      dpr={[1, tier.maxPixelRatio]}
      gl={{
        antialias: false,
        alpha: false,
        powerPreference: "high-performance",
        outputColorSpace: THREE.LinearSRGBColorSpace,
      }}
      camera={{
        fov: 45,
        near: 0.1,
        far: 400,
        position: CAMERA_START_POSITION,
      }}
    >
      <EntranceClock />
      <color attach="background" args={[PALETTE.void]} />
      {/* 黑雾：远处的石门与广场边缘一起沉进虚空，边界始终看不清 */}
      <fogExp2 attach="fog" args={[PALETTE.void, SCENE_CONFIG.fogDensity]} />

      {/* 主神光球是场景唯一的光源：除此之外这里没有任何照明，只有极低的冷蓝环境光兜住暗部 */}
      <ambientLight color={PALETTE.godRim} intensity={SCENE_CONFIG.ambientIntensity} />
      <pointLight
        color={PALETTE.godCore}
        intensity={64}
        decay={2}
        position={[0, SCENE_CONFIG.sphereY, 0]}
      />

      <MainGodSphere />
      <GodBarrier />
      <GodPedestal />
      <PlazaFloor />
      <PlayerAvatar />
      <HallGates />
      <DustField count={SCENE_CONFIG.streamCount} stream />
      <DustField count={tier.dustCount} stream={false} />
      <RippleRings />

      <CameraRig />

      {tier.bloomEnabled && <PostFX tier={tier} />}
    </Canvas>
  );
}
