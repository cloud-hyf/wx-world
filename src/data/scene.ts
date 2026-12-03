/**
 * 场景静态配置。全部为编译期常量，不参与运行时状态。
 */

export interface SceneConfig {
  /** 主神光球基准半径（世界单位） */
  sphereRadius: number;
  /** 球体经纬细分，决定菲涅尔边缘的圆滑度 */
  sphereSegments: number;
  /** 主神光球球心高度：悬停在高台顶面之上 */
  sphereY: number;
  /** 主神祭坛：自下而上三层圆柱台阶（半径、高度），总高约 3 个单位 */
  altarTiers: { radius: number; height: number }[];
  /** 环境光强度：唯一用来兜住暗部的常量 */
  ambientIntensity: number;
  /** 主场景环境光尘数量（高档位；实际按性能档位取用） */
  dustCount: number;
  /** 入场汇聚粒子数量 */
  streamCount: number;
  /** 相机最近 / 最远距离 */
  cameraMinDistance: number;
  cameraMaxDistance: number;
  /** 空闲自转角速度（弧度 / 秒） */
  autoRotateSpeed: number;
  /** 无操作多久后恢复自转（秒） */
  idleResumeDelay: number;
  /** 光尘球壳内外半径 */
  dustInner: number;
  dustOuter: number;
  /** 广场（圆形石质平台）半径 */
  groundRadius: number;
  /** 广场所在高度 */
  groundY: number;
  /** 广场边缘石门的数量 */
  gateCount: number;
  /** 石门所在圆半径 */
  gateRadius: number;
  /** 石门高度 / 宽度 / 厚度（世界单位） */
  gateHeight: number;
  gateWidth: number;
  gateDepth: number;
  /** 黑雾密度：让远处的门与广场边缘一起沉进黑暗 */
  fogDensity: number;
}

export const SCENE_CONFIG: SceneConfig = {
  sphereRadius: 1.0,
  sphereSegments: 96,
  sphereY: 3.0,
  altarTiers: [
    { radius: 3.2, height: 1.1 },
    { radius: 2.5, height: 1.0 },
    { radius: 1.9, height: 0.9 },
  ],
  ambientIntensity: 0.28,
  dustCount: 9000,
  streamCount: 4200,
  cameraMinDistance: 5,
  cameraMaxDistance: 20,
  autoRotateSpeed: 0.15,
  idleResumeDelay: 4,
  dustInner: 8,
  dustOuter: 40,
  groundRadius: 30,
  groundY: -2.2,
  gateCount: 20,
  gateRadius: 27,
  gateHeight: 7.2,
  gateWidth: 3.4,
  gateDepth: 0.45,
  fogDensity: 0.02,
};

export type PerformanceTierId = "high" | "medium" | "low";

export interface PerformanceTier {
  id: PerformanceTierId;
  maxPixelRatio: number;
  dustCount: number;
  bloomEnabled: boolean;
  bloomIntensity: number;
  bloomThreshold: number;
  grainEnabled: boolean;
}

export const PERFORMANCE_TIERS: Record<PerformanceTierId, PerformanceTier> = {
  high: {
    id: "high",
    maxPixelRatio: 2,
    dustCount: 9000,
    bloomEnabled: true,
    bloomIntensity: 1.25,
    bloomThreshold: 0.58,
    grainEnabled: true,
  },
  medium: {
    id: "medium",
    maxPixelRatio: 1.5,
    dustCount: 5500,
    bloomEnabled: true,
    bloomIntensity: 0.95,
    bloomThreshold: 0.64,
    grainEnabled: false,
  },
  low: {
    id: "low",
    maxPixelRatio: 1,
    dustCount: 2600,
    bloomEnabled: false,
    bloomIntensity: 0,
    bloomThreshold: 1,
    grainEnabled: false,
  },
};

/** 场景配色。ColorManagement 已关闭，这里的取值即最终显示值。 */
export const PALETTE = {
  void: "#030408",
  godCore: "#eaf2ff",
  godRim: "#7fb2ff",
  dust: "#cfe0ff",
  /** 广场与石门：深黑石质本色，只负责接收中心光，自身不发光 */
  stone: "#151a22",
  /** 石面极淡的同心刻线 / 门缝轮廓 */
  stoneEdge: "#2b374a",
  /** 主神祭坛：纯黑黑曜石金属，只靠细冷蓝棱线勾形 */
  platform: "#000000",
  /** 石门：吸光的磨砂金属门板与更厚重的门框 */
  gate: "#161c28",
  gateFrame: "#232c3d",
} as const;
