import { Bloom, EffectComposer } from "@react-three/postprocessing";
import type { PerformanceTier } from "@/data/scene";

/**
 * GPU 后处理链：只保留 Bloom，让主神「溢出来」。
 *
 * 色差（ChromaticAberration）已移除 —— 它会在光球与高台边缘留下红蓝描边，
 * 暗场里看久了非常刺眼。
 *
 * 暗角与胶片颗粒由 DOM 层（FilmOverlay）承担 —— 那部分在所有档位下都可用，
 * 且几乎不占 GPU，因此不在这里重复做一遍。
 */
export function PostFX({ tier }: { tier: PerformanceTier }) {
  return (
    <EffectComposer multisampling={0}>
      <Bloom
        intensity={tier.bloomIntensity}
        luminanceThreshold={tier.bloomThreshold}
        luminanceSmoothing={0.24}
        mipmapBlur
        radius={0.72}
      />
    </EffectComposer>
  );
}
