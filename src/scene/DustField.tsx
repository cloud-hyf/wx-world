import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG } from "@/data/scene";
import { mulberry32 } from "@/lib/random";
import { approachProgress, convergeProgress, entrance } from "@/scene/entrance";
import { DUST_FRAGMENT, DUST_VERTEX } from "@/scene/shaders/dust.glsl";

interface DustFieldProps {
  count: number;
  /** true = 入场汇聚流（向内收束并消失）；false = 主场景环境浮尘 */
  stream: boolean;
}

interface DustBuffers {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
}

function buildDust(count: number, inner: number, outer: number, seed: number): DustBuffers {
  const random = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    // 方向取球面均匀分布，半径按体积均匀 —— 否则粒子会在球心附近堆成一团
    const u = random() * 2 - 1;
    const phi = random() * Math.PI * 2;
    const r = Math.cbrt(u);
    const theta = Math.acos(r);
    const sinTheta = Math.sin(theta);
    const radius = Math.cbrt(
      inner * inner * inner + random() * (outer * outer * outer - inner * inner * inner),
    );

    positions[i * 3] = Math.cos(phi) * sinTheta * radius;
    positions[i * 3 + 1] = Math.cos(theta) * radius;
    positions[i * 3 + 2] = Math.sin(phi) * sinTheta * radius;
    seeds[i] = random();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: DUST_VERTEX,
    fragmentShader: DUST_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: 0.04 },
      uPixelScale: { value: 600 },
      uConverge: { value: 0 },
      uInner: { value: inner },
      uOuter: { value: outer },
      uColor: { value: new THREE.Color(PALETTE.dust) },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  return { geometry, material };
}

export function DustField({ count, stream }: DustFieldProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const { size, viewport, camera } = useThree();
  const inner = SCENE_CONFIG.dustInner;
  const outer = SCENE_CONFIG.dustOuter;

  const dust = useMemo(
    () => buildDust(count, inner, outer, stream ? 20240117 : 19960704),
    [count, inner, outer, stream],
  );

  useEffect(
    () => () => {
      dust.geometry.dispose();
      dust.material.dispose();
    },
    [dust],
  );

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const uniforms = dust.material.uniforms;
    uniforms.uTime.value += delta;

    // gl_PointSize 以设备像素为单位，需要把世界尺寸换算过去
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 45;
    const heightPx = size.height * viewport.dpr;
    uniforms.uPixelScale.value =
      heightPx / (2 * Math.tan((fov * Math.PI) / 360));

    if (stream) {
      const k = convergeProgress(entrance.t);
      uniforms.uConverge.value = k;
      uniforms.uOpacity.value = 0.9 * (1 - k * 0.2);
    } else {
      // 环境浮尘在相机推进阶段缓慢显形，之后一直是场景的深度线索
      uniforms.uOpacity.value = 0.5 * approachProgress(entrance.t);
      if (pointsRef.current) pointsRef.current.rotation.y += delta * 0.006;
    }
  });

  return (
    <points
      ref={pointsRef}
      geometry={dust.geometry}
      material={dust.material}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
