import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG } from "@/data/scene";

/**
 * 主神祭坛：三层圆柱台阶，自下而上逐层收窄，总高约 3 个单位。
 *
 * 纯黑黑曜石金属 + 极细的冷蓝棱线：表面几乎吞掉所有光，
 * 只靠一层层刻线勾出体积，像一块被切开的黑碑。
 */

const ENV_WIDTH = 512;
const ENV_HEIGHT = 256;

function createPlatformEnvironment(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = ENV_WIDTH;
  canvas.height = ENV_HEIGHT;
  const ctx = canvas.getContext("2d")!;

  // 底色与虚空一致
  ctx.fillStyle = PALETTE.void;
  ctx.fillRect(0, 0, ENV_WIDTH, ENV_HEIGHT);

  // 上半球 = 天顶方向：一团冷白，越往外越暗
  const sky = ctx.createRadialGradient(
    ENV_WIDTH / 2,
    0,
    0,
    ENV_WIDTH / 2,
    0,
    ENV_WIDTH * 0.5,
  );
  sky.addColorStop(0, "rgba(234, 242, 255, 0.95)");
  sky.addColorStop(0.18, "rgba(170, 205, 255, 0.45)");
  sky.addColorStop(0.55, "rgba(64, 92, 138, 0.1)");
  sky.addColorStop(1, "rgba(3, 4, 8, 0)");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, ENV_WIDTH, ENV_HEIGHT / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

export function GodPedestal() {
  const envMap = useMemo(createPlatformEnvironment, []);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(PALETTE.platform),
        metalness: 0.9,
        roughness: 0.1,
        envMap,
        envMapIntensity: 0.6,
      }),
    [envMap],
  );

  // 台阶棱线：普通混合的细线，不参与泛光
  const lineMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: PALETTE.godRim,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
    [],
  );

  const tiers = useMemo(() => {
    let y = 0;
    return SCENE_CONFIG.altarTiers.map(({ radius, height }) => {
      const geometry = new THREE.CylinderGeometry(radius, radius, height, 64);
      const edges = new THREE.EdgesGeometry(geometry, 8);
      const tier = { centerY: y + height / 2, geometry, edges };
      y += height;
      return tier;
    });
  }, []);

  useEffect(
    () => () => {
      material.dispose();
      lineMaterial.dispose();
      envMap.dispose();
      tiers.forEach(({ geometry, edges }) => {
        geometry.dispose();
        edges.dispose();
      });
    },
    [material, lineMaterial, envMap, tiers],
  );

  return (
    <group position={[0, SCENE_CONFIG.groundY, 0]}>
      {tiers.map((tier, index) => (
        <group key={index} position={[0, tier.centerY, 0]}>
          <mesh geometry={tier.geometry} material={material} raycast={() => null} />
          <lineSegments
            geometry={tier.edges}
            material={lineMaterial}
            raycast={() => null}
          />
        </group>
      ))}
    </group>
  );
}
