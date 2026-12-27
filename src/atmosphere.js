import * as THREE from 'three';
import { renderer, scene, dir } from './scene.js';

const HAZE = new THREE.Color('#232539');

// Inverse of three's ACES, so authored night colours survive the tone-mapping toe.
const IN = new THREE.Matrix3().set(.59719, .35458, .04823, .076, .90834, .01566, .0284, .13383, .83777).invert();
const OUT = new THREE.Matrix3().set(1.60475, -.53108, -.07367, -.10208, 1.10813, -.00605, -.00327, -.07276, 1.07602).invert();
function untone(color) {
  const v = new THREE.Vector3(color.r, color.g, color.b).applyMatrix3(OUT);
  const fit = y => {
    const a = 1 - .983729 * y, b = .0245786 - .432951 * y, c = -.000090537 - .238081 * y;
    return (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  };
  v.set(fit(v.x), fit(v.y), fit(v.z)).applyMatrix3(IN).multiplyScalar(.6 / renderer.toneMappingExposure);
  return new THREE.Color(Math.max(0, v.x), Math.max(0, v.y), Math.max(0, v.z));
}

export const cloudUniforms = { time: { value: 0 }, offset: { value: new THREE.Vector2() }, cover: { value: .5 }, sunDir: { value: dir } };

const skyShader = `
  uniform float time, detail, boost, expo;
  uniform vec2 offset;
  uniform vec3 sunDir, zenith, mid, horizon, warm;
  varying vec3 ray;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  vec3 fit(vec3 y) {
    vec3 a = 1.0 - 0.983729 * y, b = 0.0245786 - 0.432951 * y, c = -0.000090537 - 0.238081 * y;
    return (-b + sqrt(max(b * b - 4.0 * a * c, 0.0))) / (2.0 * a);
  }
  vec3 untone(vec3 y) {
    mat3 i = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    mat3 o = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    return max(inverse(i) * fit(inverse(o) * y) * 0.6 / expo, 0.0);
  }
  void main() {
    vec3 r = normalize(ray);
    float h = max(r.y, 0.0);
    vec3 color = mix(horizon, mid, smoothstep(0.0, 0.22, h));
    color = mix(color, zenith, smoothstep(0.2, 0.85, h));
    vec2 cam = offset / 0.0006;
    vec2 city = -cam / (length(cam) + 100.0);
    float toward = 1.0 + 0.6 * dot(r.xz / (length(r.xz) + 0.001), city);
    color = mix(color, warm, clamp(exp(-h * 13.0) * 0.5 * toward, 0.0, 1.0));
    color = untone(color) * boost;
    float ang = acos(clamp(dot(r, sunDir), -1.0, 1.0));
    vec3 moonTint = vec3(0.3, 0.46, 1.0);
    color += moonTint * (exp(-ang * 30.0) * 0.3 + exp(-ang * 6.0) * 0.035);
    float disc = smoothstep(0.0175, 0.0155, ang);
    vec3 cell = floor(r * 220.0);
    float seed = hash(cell);
    float star = step(0.985, seed) * smoothstep(0.45, 0.05, length(fract(r * 220.0) - 0.5));
    float twinkle = 0.7 + 0.3 * sin(time * (1.5 + 3.0 * hash(cell + 3.0)) + seed * 400.0);
    color += vec3(0.75, 0.83, 1.0) * star * twinkle * (0.25 + 1.4 * hash(cell + 7.0)) * smoothstep(0.05, 0.35, r.y) * detail * (1.0 - disc);
    float crater = 0.82 + 0.18 * hash(floor(r * 330.0));
    color = mix(color, vec3(2.1, 2.3, 2.7) * crater, disc * detail);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function makeSky(detail, boost) {
  const tone = hex => ({ value: new THREE.Color(hex) });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    uniforms: {
      time: cloudUniforms.time, offset: cloudUniforms.offset, sunDir: cloudUniforms.sunDir,
      detail: { value: detail }, boost: { value: boost }, expo: { value: renderer.toneMappingExposure },
      zenith: tone('#060a16'), mid: tone('#0d172e'), horizon: tone('#21253a'), warm: tone('#452f40')
    },
    side: THREE.BackSide,
    depthWrite: false,
    // Rotation only, pinned to the far plane: works for every camera, including the water mirror.
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: skyShader
  }));
  sky.frustumCulled = false;
  sky.userData.reflect = true;
  return sky;
}
scene.add(makeSky(1, 1));

// Environment bake: brightened night sky (no disc or stars) over a warm, dark city floor.
const bake = new THREE.Scene();
bake.add(makeSky(0, 2.2));
const bowl = new THREE.SphereGeometry(800, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
const glow = new THREE.Color(.17, .085, .032), dark = new THREE.Color(.025, .017, .012), shade = new THREE.Color();
const spot = bowl.attributes.position;
bowl.setAttribute('color', new THREE.BufferAttribute(new Float32Array(spot.count * 3), 3));
for (let i = 0; i < spot.count; i++) shade.copy(glow).lerp(dark, Math.min(1, -spot.getY(i) / 240)).toArray(bowl.attributes.color.array, i * 3);
bake.add(new THREE.Mesh(bowl, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(bake, 0, .1, 2000).texture;
scene.environmentIntensity = .5;
pmrem.dispose();

const composedHaze = untone(HAZE);
scene.fog = new THREE.FogExp2(HAZE.clone(), .00038);
export function fogFor(composed) {
  // Direct rendering adds fog after tone mapping; the composer tone maps it later.
  scene.fog.color.copy(composed ? composedHaze : HAZE);
}

const clouds = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: cloudUniforms,
  side: THREE.BackSide,
  transparent: true,
  depthWrite: false,
  vertexShader: `
    varying vec3 ray;
    void main() {
      ray = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float time, cover;
    uniform vec2 offset;
    uniform vec3 sunDir;
    varying vec3 ray;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
      return v;
    }
    void main() {
      vec3 r = normalize(ray);
      vec2 p = r.xz / (r.y + 0.12) * 1.4 + offset + vec2(time * 0.006, 0.0);
      float d = fbm(p) + 0.25 * fbm(p * 2.7 - time * 0.004);
      float body = smoothstep(1.05 - cover, 1.35 - cover, d);
      float lit = clamp((d - fbm(p + sunDir.xz * 0.18) - 0.25 * fbm(p * 2.7)) * 2.0 + 0.55, 0.0, 1.0);
      vec2 at = offset / 0.0006 + r.xz / (r.y + 0.12) * 600.0;
      float city = exp(-dot(at, at) / 1000000.0);
      float near = max(dot(r, sunDir), 0.0);
      vec3 under = mix(vec3(0.03, 0.042, 0.075), vec3(0.18, 0.11, 0.08), city * (1.0 - 0.5 * lit));
      float rim = lit * (1.0 - 0.6 * body) * (pow(near, 6.0) + 0.12);
      vec3 color = under + vec3(0.42, 0.56, 0.95) * rim;
      float alpha = body * smoothstep(0.02, 0.2, r.y) * 0.85 * (1.0 - 0.55 * pow(near, 500.0));
      gl_FragColor = vec4(color, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}));
clouds.frustumCulled = false;
clouds.userData.reflect = true;
scene.add(clouds);

export function updateClouds(camera, delta) {
  cloudUniforms.time.value += delta;
  cloudUniforms.offset.value.set(camera.position.x, camera.position.z).multiplyScalar(.0006);
  clouds.position.copy(camera.position);
}
