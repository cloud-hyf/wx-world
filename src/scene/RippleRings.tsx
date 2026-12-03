import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG } from "@/data/scene";
import { useGodSpaceStore } from "@/store/useGodSpaceStore";
import { SHELL_FRAGMENT, SHELL_VERTEX } from "@/scene/shaders/godSphere.glsl";

const SHELL_COUNT = 3;
const SHELL_DURATION = 1.5;
const SHELL_STAGGER = 0.2;
const SHELL_START_SCALE = 1.04;
const SHELL_END_SCALE = 7.2;

interface ShellState {
  material: THREE.ShaderMaterial;
  age: number;
  active: boolean;
}

/**
 * 点击主神时向外扩散的光壳。
 * 用「膨胀的球壳」而不是「地面上的水波」来表达冲击，是因为主神悬浮在虚空里，
 * 它发出的东西本就该向四面八方走 —— 也保证任何机位下都看得见。
 */
export function RippleRings() {
  const groupRef = useRef<THREE.Group>(null);
  const shells = useRef<ShellState[]>([]);
  const pulse = useGodSpaceStore((s) => s.pulse);

  const materials = useMemo(
    () =>
      Array.from({ length: SHELL_COUNT }, () => {
        const material = new THREE.ShaderMaterial({
          vertexShader: SHELL_VERTEX,
          fragmentShader: SHELL_FRAGMENT,
          uniforms: {
            uOpacity: { value: 0 },
            uColor: { value: new THREE.Color(PALETTE.godCore) },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
        return material;
      }),
    [],
  );

  useEffect(() => {
    shells.current = materials.map((material) => ({
      material,
      age: 0,
      active: false,
    }));
    return () => materials.forEach((material) => material.dispose());
  }, [materials]);

  useEffect(() => {
    if (pulse === 0) return;
    shells.current.forEach((shell, index) => {
      shell.age = -index * SHELL_STAGGER;
      shell.active = true;
    });
  }, [pulse]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const children = groupRef.current?.children ?? [];

    shells.current.forEach((shell, index) => {
      const mesh = children[index];
      if (!mesh) return;

      if (!shell.active) {
        shell.material.uniforms.uOpacity.value = 0;
        return;
      }

      shell.age += delta;
      if (shell.age < 0) {
        shell.material.uniforms.uOpacity.value = 0;
        return;
      }

      const progress = shell.age / SHELL_DURATION;
      if (progress >= 1) {
        shell.active = false;
        shell.material.uniforms.uOpacity.value = 0;
        return;
      }

      const eased = 1 - Math.pow(1 - progress, 2.4);
      const scale =
        SCENE_CONFIG.sphereRadius *
        (SHELL_START_SCALE + (SHELL_END_SCALE - SHELL_START_SCALE) * eased);
      mesh.scale.setScalar(scale);
      shell.material.uniforms.uOpacity.value = Math.pow(1 - progress, 1.7) * 0.95;
    });
  });

  return (
    <group ref={groupRef} position={[0, SCENE_CONFIG.sphereY, 0]}>
      {materials.map((material, index) => (
        <mesh key={index} material={material} raycast={() => null}>
          <sphereGeometry args={[1, 48, 32]} />
        </mesh>
      ))}
    </group>
  );
}
