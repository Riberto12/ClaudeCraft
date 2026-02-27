uniform sampler2D tDiffuse;
uniform float uZoom;
varying vec2 vUv;

void main() {
  vec2 center = vec2(0.5, 0.5);
  vec2 uv = (vUv - center) / max(uZoom, 0.0001) + center;

  vec3 color = texture2D(tDiffuse, uv).rgb;

  float r = length(vUv - center);
  float vignette = smoothstep(0.48, 0.35, r);
  color *= mix(0.18, 1.0, vignette);

  float cross = step(abs(vUv.x - 0.5), 0.0015) + step(abs(vUv.y - 0.5), 0.0015);
  color = mix(color, vec3(0.02), clamp(cross, 0.0, 1.0));

  gl_FragColor = vec4(color, 1.0);
}