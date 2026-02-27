uniform sampler2D tDiffuse;
uniform float uDamage;
varying vec2 vUv;

void main() {
  vec4 base = texture2D(tDiffuse, vUv);

  vec2 centered = vUv - vec2(0.5);
  float edge = smoothstep(0.18, 0.72, length(centered));
  float pulse = sin(uDamage * 18.0) * 0.08 + 0.12;

  vec3 damageTint = vec3(0.72, 0.05, 0.05) * edge * pulse * clamp(uDamage, 0.0, 1.0);
  vec3 outColor = base.rgb + damageTint;

  gl_FragColor = vec4(outColor, base.a);
}