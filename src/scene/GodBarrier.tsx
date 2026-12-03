import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG } from "@/data/scene";

/**
 * 包裹光球与祭坛的圆柱能量结界。
 *
 * 只是一层极淡的冷蓝圆柱壁：上下两端渐隐，中段叠加上涌的能量噪声。
 * 加色混合 + 不写深度，所以它只会「加光」，永远不会挡住光球本身。
 */

const BARRIER_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const BARRIER_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
  // 顶部与底部渐隐
  float bottomFade = smoothstep(0.0, 0.08, vUv.y);
  float topFade = 1.0 - smoothstep(0.92, 1.0, vUv.y);
  float fade = bottomFade * topFade;

  // 向上涌动的能量：两层不同速度的条带叠加，避免规则条纹
  float flowA = 0.5 + 0.5 * sin(vUv.y * 26.0 - uTime * 1.8 + sin(vUv.x * 40.0) * 1.6);
  float flowB = 0.5 + 0.5 * sin(vUv.y * 9.0 - uTime * 0.7 + vUv.x * 12.0);
  float energy = 0.45 + 0.55 * (flowA * 0.65 + flowB * 0.35);

  // 侧缘按视线方向做明暗渐变：正对镜头的一面亮、掠射的边缘暗，
  // 这样圆柱面才有弧度，不会看成一块平板玻璃。
  float facing = abs(dot(normalize(vNormalW), normalize(vViewDir)));
  float curvature = 0.3 + 0.7 * pow(facing, 1.2);

  gl_FragColor = vec4(uColor, fade * energy * curvature * uOpacity);
}
`;

export function GodBarrier() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(PALETTE.godRim) },
          uOpacity: { value: 0.07 },
          uTime: { value: 0 },
        },
        vertexShader: BARRIER_VERTEX,
        fragmentShader: BARRIER_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });

  const { sphereY, sphereRadius, groundY, altarTiers } = SCENE_CONFIG;
  // 比最高层台阶大一圈，高度从地面贯穿到光球上方
  const topTierRadius = altarTiers[altarTiers.length - 1].radius;
  const radius = topTierRadius + 0.25;
  const bottom = groundY - 0.1;
  const top = sphereY + sphereRadius + 0.8;
  const height = Math.max(0.1, top - bottom);

  return (
    <mesh position={[0, (top + bottom) / 2, 0]} material={material} raycast={() => null}>
      <cylinderGeometry args={[radius, radius, height, 64, 1, true]} />
    </mesh>
  );
}
