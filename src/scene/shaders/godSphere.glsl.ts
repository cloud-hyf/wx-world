import { SIMPLEX_NOISE_3D, WORLD_POS_VARYINGS } from "./noise.glsl";

/**
 * 主神光球材质。
 * 目标质感：一个整体过曝的白色球体，但边缘更亮、内部有极其缓慢的流体在动，
 * 让人产生「球体里困着某种东西」的错觉 —— 这是主神最核心的视觉签名。
 */
export const GOD_SPHERE_VERTEX = /* glsl */ `
${WORLD_POS_VARYINGS}

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const GOD_SPHERE_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uPulse;
uniform float uHover;
uniform float uIntensity;
uniform vec3 uCore;
uniform vec3 uRim;

${WORLD_POS_VARYINGS}
${SIMPLEX_NOISE_3D}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDirW);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.4);

  // 三倍频噪声叠加，时间只推 y 轴，形成「向上翻涌」的流动
  float t = uTime * 0.09;
  float flow = 0.0;
  flow += snoise(vWorldPos * 1.35 + vec3(0.0, t * 1.7, 0.0)) * 0.55;
  flow += snoise(vWorldPos * 3.10 + vec3(t * 2.4, 0.0, t * 1.1)) * 0.30;
  flow += snoise(vWorldPos * 6.70 - vec3(0.0, t * 3.1, 0.0)) * 0.15;
  flow = clamp(flow * 0.5 + 0.5, 0.0, 1.0);
  flow = smoothstep(0.16, 0.94, flow);

  // 中心略暗、正对视线处最亮：让球体看起来是实心的球而不是贴纸。
  // 整体压在 1.0 附近而不到处爆白，流动的明暗差别才留得下来。
  float body = mix(0.3, 1.0, pow(ndv, 0.7));
  body *= mix(0.78, 1.14, flow);

  vec3 col = mix(uCore, uRim, fres * 0.62 + flow * 0.34);
  col *= body * uIntensity;

  // 流动最稠密的地方再叠一层幽蓝，让球体内部看起来是「涌动的高密度能量」而非实心灯泡
  col += uRim * pow(flow, 2.0) * 0.22 * uIntensity;

  // 边缘只留一层克制的冷蓝，略暗于中心，交给 Bloom 轻轻溢出
  col += uRim * fres * (0.7 + uHover * 0.6) * uIntensity;

  // 点击冲击：整球瞬间过曝，随后回落
  col += vec3(1.0, 0.99, 0.96) * uPulse * 1.25;

  gl_FragColor = vec4(col, 1.0);
}
`;

/** 点击时向外扩散的光壳：球体本身在「喊」 */
export const SHELL_VERTEX = /* glsl */ `
${WORLD_POS_VARYINGS}

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const SHELL_FRAGMENT = /* glsl */ `
uniform float uOpacity;
uniform vec3 uColor;

${WORLD_POS_VARYINGS}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDirW);
  float fres = pow(1.0 - abs(dot(N, V)), 3.0);
  gl_FragColor = vec4(uColor * fres * 2.4, fres * uOpacity);
}
`;
