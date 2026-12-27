import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { scene, dir } from './scene.js';
import { mat, noise as noise_ } from './materials.js';
import { lakes, shore, riverSpan } from './lakes.js';

const hash = (x, z) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z);
  const u = (x - i) * (x - i) * (3 - 2 * (x - i)), v = (z - j) * (z - j) * (3 - 2 * (z - j));
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * u;
  const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * u;
  return a + (b - a) * v;
}
// Ridged multifractal with a little domain warping: sharp crests, carved valleys.
function ridged(x, z) {
  x += noise(x * .7, z * .7) * .9;
  z += noise(x * .7 + 5, z * .7 + 9) * .9;
  let sum = 0, size = .52;
  for (let o = 0; o < 5; o++) {
    sum += size * (1 - Math.abs(noise(x, z) * 2 - 1)) ** 2;
    x = x * 2.07 + 17;
    z = z * 2.07 + 9;
    size *= .5;
  }
  return sum;
}
export const terrain = (x, z) => {
  const k = THREE.MathUtils.smoothstep(Math.hypot(x, z), 860, 1180);
  return k && k * (210 + ridged(x / 250, z / 250) * 440);
};

const land = new THREE.PlaneGeometry(3200, 3200, 256, 256).rotateX(-Math.PI / 2);
const pos = land.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i);
  pos.setY(i, terrain(x, z) - 2);
}
land.computeVertexNormals();
const normal = land.attributes.normal, colors = new Float32Array(pos.count * 3);
const grass = new THREE.Color(0x3a5c34).multiplyScalar(1.2), pine = new THREE.Color(0x233628), rock = new THREE.Color(0x444c5e), ice = new THREE.Color(0x8296b4), c = new THREE.Color();
const { smoothstep } = THREE.MathUtils, uvs = land.attributes.uv;
for (let i = 0; i < pos.count; i++) {
  const y = pos.getY(i), steep = 1 - normal.getY(i);
  uvs.setXY(i, (pos.getX(i) + pos.getZ(i)) / 110, (y + pos.getZ(i) * .25) / 80);
  c.copy(grass).lerp(pine, smoothstep(y, 5, 60)).lerp(rock, Math.max(smoothstep(y, 110, 230), smoothstep(steep, .2, .5))).lerp(ice, smoothstep(y, 430, 520) * (1 - smoothstep(steep, .55, .8))).toArray(colors, i * 3);
}
land.setAttribute('color', new THREE.BufferAttribute(colors, 3));
const stone = noise_('rock');
const mountains = new THREE.Mesh(land, mat('range', { vertexColors: true, map: stone.map, bumpMap: stone.bumpMap, bumpScale: 4, roughness: .92, metalness: 0, flatShading: true }));
mountains.receiveShadow = true;
mountains.userData.reflect = true;
scene.add(mountains);

const size = 256, data = new Uint8Array(size * size * 4);
for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
  const a = x / size * Math.PI * 2, b = y / size * Math.PI * 2;
  const nx = Math.cos(3 * a + 2 * b) * .25 + Math.cos(7 * a - 5 * b) * .15;
  const ny = Math.cos(2 * a - 4 * b) * .25 + Math.cos(6 * a + 9 * b) * .12;
  data.set([128 + nx * 127, 128 + ny * 127, 240, 255], (y * size + x) * 4);
}
const ripples = new THREE.DataTexture(data, size, size);
ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
ripples.magFilter = THREE.LinearFilter;
ripples.needsUpdate = true;

export function setWater(high) {
  lake.visible = high;
  lakeLow.visible = !high;
}
export function animateWater(time) {
  lake.material.uniforms.time.value = time * .25;
}

// Lakes: one water mesh (so one reflection pass) sitting in holes cut from the grass.
const outline = l => Array.from({ length: 72 }, (_, i) => shore(l, i / 72 * Math.PI * 2));
const flatShape = pts => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
const ground = flatShape([[-1300, -1300], [1300, -1300], [1300, 1300], [-1300, 1300]]);
const bank = Array.from({ length: 91 }, (_, i) => -900 + i * 20);
const river = [...bank.map(z => [riverSpan(z)[0], z]), ...[...bank].reverse().map(z => [riverSpan(z)[1], z])];
const waters = [...lakes.map(outline), river];
ground.holes = waters.map(flatShape);
export const groundGeometry = new THREE.ShapeGeometry(ground).rotateX(-Math.PI / 2);
const gp = groundGeometry.attributes.position;
for (let i = 0; i < gp.count; i++) groundGeometry.attributes.uv.setXY(i, gp.getX(i) / 29, gp.getZ(i) / 29);

const pools = new THREE.ShapeGeometry(waters.map(flatShape));
const calm = ripples.clone();
calm.repeat.set(.03, .03);
calm.needsUpdate = true;
const lake = new Water(pools, { textureWidth: 512, textureHeight: 512, waterNormals: ripples, sunDirection: dir, sunColor: 0xb8d4ff, waterColor: 0x0d3152, distortionScale: 2.2, fog: true });
lake.material.uniforms.size.value = 4;
const lakeLow = new THREE.Mesh(pools, mat('lake', { color: 0x123b60, roughness: .1, metalness: .7, normalMap: calm }));
for (const m of [lake, lakeLow]) {
  m.rotation.x = -Math.PI / 2;
  m.position.y = -1.2;
  scene.add(m);
}

// Stone berm ring around each shore.
for (const l of lakes) {
  const pos = [], index = [], n = 72, rings = [[.86, -1.45], [.93, -1.05], [1, .45], [1.06, .03]];
  for (let i = 0; i < n; i++) rings.forEach(([k, y], j) => {
    const [x, z] = shore(l, i / n * Math.PI * 2, k);
    pos.push(x, y, z);
    if (j < 3) {
      const a = i * 4 + j, b = (i + 1) % n * 4 + j;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const berm = new THREE.Mesh(g, mat('berm', { color: 0x8e8678, roughness: 1, metalness: 0, side: THREE.DoubleSide, flatShading: true }));
  berm.receiveShadow = true;
  scene.add(berm);
}
