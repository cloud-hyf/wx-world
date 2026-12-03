import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG } from "@/data/scene";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import {
  approachProgress,
  clamp01,
  easeOutCubic,
  entrance,
} from "@/scene/entrance";
import {
  GOD_SPHERE_FRAGMENT,
  GOD_SPHERE_VERTEX,
} from "@/scene/shaders/godSphere.glsl";

/** 判定为「点击」而非「拖拽相机」的位移上限（CSS 像素） */
const CLICK_DRAG_TOLERANCE = 6;

/** 径向渐变光晕贴图，垫在球体后面，让它在远处也能被识别为「唯一光源」 */
function createHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d")!;
  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, "rgba(234, 242, 255, 0.95)");
  gradient.addColorStop(0.2, "rgba(198, 221, 255, 0.4)");
  gradient.addColorStop(0.5, "rgba(127, 178, 255, 0.12)");
  gradient.addColorStop(1, "rgba(127, 178, 255, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

export function MainGodSphere() {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Sprite>(null);
  const haloMaterialRef = useRef<THREE.SpriteMaterial>(null);
  const hoverAmount = useRef(0);
  const hoverTarget = useRef(0);
  const pulseAmount = useRef(0);
  const pointerDown = useRef<{ x: number; y: number } | null>(null);

  const hover = useGodSpaceStore((s) => s.hover);
  const setHover = useGodSpaceStore((s) => s.setHover);
  const pulse = useGodSpaceStore((s) => s.pulse);
  const triggerPulse = useGodSpaceStore((s) => s.triggerPulse);
  const enterThirdPerson = useGodSpaceStore((s) => s.enterThirdPerson);
  const reducedMotion = usePrefersReducedMotion();

  const haloTexture = useMemo(createHaloTexture, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uHover: { value: 0 },
      uIntensity: { value: 0 },
      uCore: { value: new THREE.Color(PALETTE.godCore) },
      uRim: { value: new THREE.Color(PALETTE.godRim) },
    }),
    [],
  );

  useEffect(() => () => haloTexture.dispose(), [haloTexture]);
  useEffect(() => {
    hoverTarget.current = hover ? 1 : 0;
  }, [hover]);
  useEffect(() => {
    if (pulse > 0) pulseAmount.current = 1;
  }, [pulse]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    uniforms.uTime.value += delta;

    const grow = easeOutCubic(clamp01(entrance.t / 2.6));
    const approach = approachProgress(entrance.t);

    // 0.5Hz 呼吸（周期 2 秒）：幅度极小，只在潜意识里起作用
    const breath = reducedMotion
      ? 0.5
      : Math.sin((uniforms.uTime.value / 2) * Math.PI * 2) * 0.5 + 0.5;
    const intensity = (0.2 + 0.68 * grow) * (0.94 + 0.06 * breath);

    pulseAmount.current *= Math.exp(-delta * 3.1);
    hoverAmount.current +=
      (hoverTarget.current - hoverAmount.current) * (1 - Math.exp(-delta * 7));

    uniforms.uPulse.value = pulseAmount.current;
    uniforms.uHover.value = hoverAmount.current;
    uniforms.uIntensity.value = intensity;

    const scale =
      (0.3 + 0.7 * grow) *
      (SCENE_CONFIG.sphereRadius / 1) *
      (1 + 0.014 * breath) *
      (1 + pulseAmount.current * 0.06);

    if (groupRef.current) groupRef.current.scale.setScalar(scale);
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.02;

    if (haloRef.current) {
      const haloScale = scale * (5.4 + approach * 0.6 + pulseAmount.current * 1.4);
      haloRef.current.scale.set(haloScale, haloScale, 1);
    }
    if (haloMaterialRef.current) {
      haloMaterialRef.current.opacity =
        (0.12 + 0.28 * grow) * (0.92 + 0.08 * breath) +
        pulseAmount.current * 0.26;
    }
  });

  return (
    <group ref={groupRef} position={[0, SCENE_CONFIG.sphereY, 0]}>
      <sprite ref={haloRef}>
        <spriteMaterial
          ref={haloMaterialRef}
          map={haloTexture}
          color={PALETTE.godCore}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          opacity={0}
        />
      </sprite>

      <mesh
        ref={meshRef}
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
        onPointerDown={(event) => {
          pointerDown.current = { x: event.clientX, y: event.clientY };
        }}
        onClick={(event) => {
          const start = pointerDown.current;
          pointerDown.current = null;
          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_DRAG_TOLERANCE) {
            return;
          }
          triggerPulse();
          // 点击主神即「唤醒」：轮回者从意识态实体化，相机交到第三人称手里
          enterThirdPerson();
        }}
      >
        <sphereGeometry
          args={[
            SCENE_CONFIG.sphereRadius,
            SCENE_CONFIG.sphereSegments,
            SCENE_CONFIG.sphereSegments / 2,
          ]}
        />
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={GOD_SPHERE_VERTEX}
          fragmentShader={GOD_SPHERE_FRAGMENT}
        />
      </mesh>
    </group>
  );
}
