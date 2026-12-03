import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PALETTE, SCENE_CONFIG } from "@/data/scene";
import { mulberry32 } from "@/lib/random";
import { CONVERGE_END, clamp01, easeOutCubic } from "@/scene/entrance";

/**
 * 环绕广场边缘的二十扇石门。
 *
 * 它们不是发光的传送门，而是主神凭空捏出的封闭门扉：
 * 吸光的磨砂金属、厚重门框、没有把手，只在门楣留一条显示编号的幽蓝光条。
 * 门本身不发光，只靠广场的环境光与主神余光勾出微弱轮廓，
 * 远处再由雾吞掉 —— 空间边界始终处在「看不清」的状态。
 */

/** 门框边条宽度 */
const FRAME = 0.42;
/** 门楣光条尺寸 */
const STRIP_WIDTH = 2.4;
const STRIP_HEIGHT = 0.22;
/** 门从地面以下升起的下沉量 */
const SINK = SCENE_CONFIG.gateHeight + FRAME + 0.3;

const CODE_WIDTH = 256;
const CODE_HEIGHT = 64;

function createCodeTexture(index: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CODE_WIDTH;
  canvas.height = CODE_HEIGHT;
  const ctx = canvas.getContext("2d")!;

  // 光条底色：中间亮、两端暗，像一条嵌进门楣的能量槽
  const gradient = ctx.createLinearGradient(0, 0, 0, CODE_HEIGHT);
  gradient.addColorStop(0, "rgba(127, 178, 255, 0.06)");
  gradient.addColorStop(0.5, "rgba(127, 178, 255, 0.34)");
  gradient.addColorStop(1, "rgba(127, 178, 255, 0.06)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CODE_WIDTH, CODE_HEIGHT);

  // 上下两条极细亮线，给出金属槽的厚度
  ctx.fillStyle = "rgba(190, 220, 255, 0.5)";
  ctx.fillRect(0, 2, CODE_WIDTH, 1);
  ctx.fillRect(0, CODE_HEIGHT - 3, CODE_WIDTH, 1);

  // 轮回者编号
  ctx.font = "600 30px Consolas, 'SFMono-Regular', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(127, 178, 255, 0.9)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "rgb(205, 228, 255)";
  ctx.fillText(`RX-${String(index).padStart(6, "0")}`, CODE_WIDTH / 2, CODE_HEIGHT / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function HallGates() {
  const groupRefs = useRef<(THREE.Group | null)[]>([]);

  // 门板与门框：吸光的磨砂金属，靠环境光只浮出微弱体量，不自己发光
  const doorMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(PALETTE.gate),
        metalness: 0.35,
        roughness: 0.88,
      }),
    [],
  );

  const frameMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(PALETTE.gateFrame),
        metalness: 0.45,
        roughness: 0.76,
      }),
    [],
  );

  // 中缝：门闭合后仅存的一线幽蓝，暗示门后有能量在等待
  const seamMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: PALETTE.godRim,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );

  // 位置与朝向一次算好：每扇门立在广场边缘、正面朝向中心
  const gates = useMemo(() => {
    const random = mulberry32(31415);
    const { gateCount, gateRadius } = SCENE_CONFIG;
    return Array.from({ length: gateCount }, (_, i) => {
      const theta = (i / gateCount) * Math.PI * 2 + (random() - 0.5) * 0.06;
      return {
        x: Math.cos(theta) * gateRadius,
        z: Math.sin(theta) * gateRadius,
        rotation: -theta - Math.PI / 2,
      };
    });
  }, []);

  // 每扇门一条独立的编号光条
  const strips = useMemo(
    () =>
      gates.map((_, index) => {
        const texture = createCodeTexture(index);
        const material = new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });
        return { texture, material };
      }),
    [gates],
  );

  useEffect(
    () => () => {
      doorMaterial.dispose();
      frameMaterial.dispose();
      seamMaterial.dispose();
      strips.forEach(({ texture, material }) => {
        texture.dispose();
        material.dispose();
      });
    },
    [doorMaterial, frameMaterial, seamMaterial, strips],
  );

  useFrame((state) => {
    // 入场时，门像被从地面阴影里「推」出来，并逐扇错峰。
    // 这里必须用渲染时钟而不是 entrance.t —— 后者在 5.4s 就被钳住，
    // 排在后面的门会永远卡在升起途中，导致高低不齐。
    const t = state.clock.elapsedTime;
    gates.forEach((_, index) => {
      const group = groupRefs.current[index];
      if (!group) return;
      const start = CONVERGE_END + 0.9 + index * 0.07;
      const progress = easeOutCubic(clamp01((t - start) / 1.2));
      group.position.y = SCENE_CONFIG.groundY - (1 - progress) * SINK;
    });
  });

  const { gateHeight, gateWidth, gateDepth } = SCENE_CONFIG;

  return (
    <group>
      {gates.map((gate, index) => (
        <group
          key={index}
          ref={(node) => {
            groupRefs.current[index] = node;
          }}
          position={[gate.x, SCENE_CONFIG.groundY - SINK, gate.z]}
          rotation={[0, gate.rotation, 0]}
        >
          {/* 门板：闭合、无把手 */}
          <mesh
            position={[0, gateHeight / 2, 0]}
            material={doorMaterial}
            raycast={() => null}
          >
            <boxGeometry args={[gateWidth, gateHeight, gateDepth]} />
          </mesh>

          {/* 门框：左右立梃 + 上楣 + 下门槛，都比门板更厚 */}
          <mesh
            position={[-(gateWidth / 2 + FRAME / 2), gateHeight / 2, 0]}
            material={frameMaterial}
            raycast={() => null}
          >
            <boxGeometry args={[FRAME, gateHeight + FRAME, gateDepth + 0.16]} />
          </mesh>
          <mesh
            position={[gateWidth / 2 + FRAME / 2, gateHeight / 2, 0]}
            material={frameMaterial}
            raycast={() => null}
          >
            <boxGeometry args={[FRAME, gateHeight + FRAME, gateDepth + 0.16]} />
          </mesh>
          <mesh
            position={[0, gateHeight + FRAME / 2, 0]}
            material={frameMaterial}
            raycast={() => null}
          >
            <boxGeometry args={[gateWidth + FRAME * 2, FRAME, gateDepth + 0.16]} />
          </mesh>
          <mesh position={[0, 0.14, 0]} material={frameMaterial} raycast={() => null}>
            <boxGeometry args={[gateWidth + FRAME * 2, 0.28, gateDepth + 0.16]} />
          </mesh>

          {/* 门楣光条：唯一的自发光部分，显示轮回者编号 */}
          <mesh
            position={[0, gateHeight - 0.5, gateDepth / 2 + 0.012]}
            material={strips[index].material}
            raycast={() => null}
          >
            <planeGeometry args={[STRIP_WIDTH, STRIP_HEIGHT]} />
          </mesh>

          {/* 中缝：一条几乎看不见的幽蓝，提示门是两扇合拢的 */}
          <mesh
            position={[0, gateHeight / 2, gateDepth / 2 + 0.006]}
            material={seamMaterial}
            raycast={() => null}
          >
            <planeGeometry args={[0.03, gateHeight * 0.86]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
