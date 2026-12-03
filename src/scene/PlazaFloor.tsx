import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG } from "@/data/scene";
import { mulberry32 } from "@/lib/random";

/**
 * 广场：主神正下方一块巨大、平整的圆形石质平台。
 *
 * 它不发光、不反射 —— 只有被中心光球直射的近心区域才浮出一层微弱的冷灰，
 * 外圈连同边缘一起沉入纯黑，因此它没有轮廓线，只有「一块被照亮的深色巨石」。
 * 石质本色与极淡的同心刻线由一张程序化生成的贴图提供，不引入任何外部贴图文件。
 */

const TEXTURE_SIZE = 1024;
const RING_COUNT = 16;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(TEXTURE_SIZE, TEXTURE_SIZE);
  const data = image.data;

  const base = new THREE.Color(PALETTE.stone);
  const random = mulberry32(90210);

  for (let y = 0; y < TEXTURE_SIZE; y += 1) {
    for (let x = 0; x < TEXTURE_SIZE; x += 1) {
      const index = (y * TEXTURE_SIZE + x) * 4;

      // uv → 以圆盘中心为原点的归一化半径（1.0 = 平台边缘）
      const nx = x / TEXTURE_SIZE - 0.5;
      const ny = y / TEXTURE_SIZE - 0.5;
      const rr = Math.sqrt(nx * nx + ny * ny) * 2;

      // 花岗岩颗粒：逐像素微噪，幅度很小，只在近处可辨
      let value = 1 + (random() - 0.5) * 0.34;

      if (rr <= 1) {
        // 极淡的同心刻线：细、暗、间距均匀，不发光。相位偏移让圆心处不出现亮点
        const ring = Math.abs(Math.sin((rr * RING_COUNT + 0.5) * Math.PI));
        value += Math.pow(1 - ring, 26) * 0.22;
      }

      // 径向衰减：平台外缘完全沉入黑暗，所以看不到任何生硬的边界线
      value *= 1 - smoothstep(0.52, 1.0, rr);

      data[index] = Math.max(0, Math.min(255, base.r * 255 * value));
      data[index + 1] = Math.max(0, Math.min(255, base.g * 255 * value));
      data[index + 2] = Math.max(0, Math.min(255, base.b * 255 * value));
      data[index + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function PlazaFloor() {
  const texture = useMemo(createStoneTexture, []);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, SCENE_CONFIG.groundY, 0]}
      raycast={() => null}
    >
      <circleGeometry args={[SCENE_CONFIG.groundRadius, 160]} />
      <meshStandardMaterial
        map={texture}
        roughness={0.97}
        metalness={0}
        dithering
      />
    </mesh>
  );
}
