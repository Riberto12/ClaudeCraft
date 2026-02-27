uniform float uTime;
uniform vec3 uColor;
varying vec2 vUv;

float hash(vec2 p){
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec2 uv = vUv * 2.0 - 1.0;
  float d = length(uv);

  float ring = smoothstep(0.55 + uTime * 0.12, 0.15 + uTime * 0.35, d);
  float noise = hash(floor(uv * 24.0 + uTime * 12.0));
  float sparks = step(0.92, noise) * (1.0 - d);

  vec3 col = mix(uColor, vec3(1.0, 0.9, 0.6), 0.55) * ring;
  col += sparks * vec3(1.0, 0.8, 0.3);

  float alpha = clamp(ring + sparks * 0.8, 0.0, 1.0) * (1.0 - uTime * 0.6);
  gl_FragColor = vec4(col, alpha);
}