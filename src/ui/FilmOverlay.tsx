import type { PerformanceTier } from "@/data/scene";

const GRAIN_TEXTURE = [
  "url(\"data:image/svg+xml,",
  "%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E",
  "%3Cfilter id='n'%3E",
  "%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E",
  "%3CfeColorMatrix type='saturate' values='0'/%3E",
  "%3C/filter%3E",
  "%3Crect width='160' height='160' filter='url(%23n)'/%3E",
  "%3C/svg%3E",
  "\")",
].join("");

/**
 * 叠在最上层的"介质"：径向暗角 + 胶片颗粒。
 * 它把视线压向画面中心的主神，同时让画面带上一点被监控设备拍下来的脏感 ——
 * 这层是纯 CSS，任何性能档位下几乎零成本，所以暗角始终保留。
 */
export function FilmOverlay({ tier }: { tier: PerformanceTier }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 78% 68% at 50% 46%, rgba(5,6,10,0) 38%, rgba(5,6,10,0.42) 72%, rgba(5,6,10,0.86) 100%)",
        }}
      />
      {tier.grainEnabled && (
        <div
          className="anim-grain absolute -inset-[8%] opacity-[0.055]"
          style={{
            backgroundImage: GRAIN_TEXTURE,
            backgroundSize: "160px 160px",
            mixBlendMode: "overlay",
          }}
        />
      )}
    </div>
  );
}
