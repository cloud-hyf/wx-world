/**
 * 光尘材质。同一个 shader 服务两种用途：
 *   1. 入场汇聚流 —— uConverge 由 0 推到 1，粒子从球壳向核心收束并淡出；
 *   2. 主场景环境浮尘 —— uConverge 恒为 0，粒子缓慢闪烁漂移。
 */
export const DUST_VERTEX = /* glsl */ `
attribute float aSeed;

uniform float uTime;
uniform float uSize;
uniform float uPixelScale;
uniform float uConverge;
uniform float uInner;
uniform float uOuter;

varying float vTwinkle;
varying float vFade;

void main() {
  vec3 p = position;
  float len = length(p);
  float k = clamp(uConverge, 0.0, 1.0);

  // 越靠外的粒子越晚起跑，整体形成向内收束的层次而不是齐步走
  float delay = (1.0 - clamp(len / uOuter, 0.0, 1.0)) * 0.35;
  float local = clamp((k - delay) / 0.65, 0.0, 1.0);
  local = local * local * (3.0 - 2.0 * local);

  vec3 dir = normalize(p);
  p = dir * mix(len, uInner, local * 0.94);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float twinkle = 0.55 + 0.45 * sin(uTime * 1.9 + aSeed * 43.7);
  vTwinkle = twinkle;
  vFade = mix(1.0, 0.0, smoothstep(0.55, 1.0, k));

  float size = uSize * uPixelScale * (1.0 + twinkle * 0.6) / max(-mv.z, 0.001);
  gl_PointSize = clamp(size, 0.6, 9.0);
}
`;

export const DUST_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;

varying float vTwinkle;
varying float vFade;

void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  if (r > 0.5) discard;

  float alpha = pow(smoothstep(0.5, 0.0, r), 2.2);
  gl_FragColor = vec4(uColor * (0.65 + vTwinkle * 0.85), alpha * uOpacity * vFade);
}
`;
