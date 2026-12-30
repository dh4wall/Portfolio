import * as THREE from 'three';
import { ME } from './config.js';
import { inRiver, deckY } from './lakes.js';
import { scene } from './scene.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { route } from './route.js';
import { streets } from './city.js';
import { tinted, merged, setAt } from './batch.js';
import { fit } from './fit.js';

const hdr = (r, g, b) => new THREE.Color(r, g, b);
const glowing = new THREE.MeshBasicMaterial({ vertexColors: true });
const box = (w, h, d, c, x, y, z) => tinted(new THREE.BoxGeometry(w, h, d), c, x, y, z);
function fleet(parts, count, material = glowing) {
  const source = merged(parts);
  scene.remove(source);
  const mesh = new THREE.InstancedMesh(source.geometry, material, count);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

// Premultiplied blending: alpha 1 is solid paint, alpha 0 adds light (headlight throw), in one batch.
const carMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
carMaterial.onBeforeCompile = s => {
  s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth));');
};
function rgba(g, alpha, fade) {
  const c = g.attributes.color, data = new Float32Array(c.count * 4);
  for (let i = 0; i < c.count; i++) {
    const k = fade ? fade(g.attributes.position.getZ(i)) : 1;
    data.set([c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k, alpha], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(data, 4));
  return g;
}
function profile(points, width, hex) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelSize: .15, bevelThickness: .18, bevelSegments: 2 });
  return tinted(mergeVertices(g.translate(0, 0, -width / 2)), hex, 0, 0, 0, 0, -Math.PI / 2);
}
function shaded(g) {
  const c = g.attributes.color, n = g.attributes.normal;
  for (let i = 0; i < c.count; i++) {
    const k = .45 + .55 * Math.max(0, n.getY(i)) + .2 * Math.abs(n.getX(i));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}
function vehicle(width, long, parts) {
  const nose = -long / 2;
  const beam = new THREE.PlaneGeometry(1, 8, 1, 4).rotateX(-Math.PI / 2).translate(0, .38, nose - 4);
  const p = beam.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (p.getZ(i) < nose - 4 ? 3.4 : 2.2));
  const solid = parts.map(shaded);
  for (const s of [-1, 1]) {
    for (const z of [-long * .32, long * .32]) solid.push(box(.3, .9, 1.2, 0x0b0c10, s * (width / 2 - .1), .75, z));
    solid.push(box(.6, .4, .15, hdr(4, 3.6, 2.6), s * width * .3, 1.3, nose), box(.6, .35, .15, hdr(2.6, .12, .08), s * width * .3, 1.3, -nose));
  }
  return [...solid.map(g => rgba(g, 1)), rgba(tinted(beam, hdr(.2, .17, .11)), 0, z => Math.max(0, 1 - (nose - z) / 8))];
}
const sedan = c => vehicle(2.7, 6.7, [profile([[-3.2, .8], [-3.2, 1.45], [-1.7, 1.7], [-.7, 2.5], [1.2, 2.5], [2.3, 1.85], [3.2, 1.7], [3.2, .8]], 2.35, c), profile([[-1.25, 1.8], [-.6, 2.35], [1.15, 2.35], [1.85, 1.8]], 2.65, 0x101820)]);
const kinds = [sedan(0xaab2bd), sedan(0x9a4a45), sedan(0xc9bc98), vehicle(2.9, 9.2, [box(2.9, 2.5, 6.4, 0x8892a0, 0, 2, 1.4), box(2.9, 2, 2.6, 0x46607c, 0, 1.75, -3.3)])];
const kindOf = i => i % 6 === 5 ? 3 : i % 3;
const slots = [0, 0, 0, 0];
const slot = Array.from({ length: 120 }, (_, i) => slots[kindOf(i)]++);
const fleets = kinds.map((parts, k) => fleet(parts, slots[k], carMaterial));
// Every fourth car uses the flyover; the rest are spread over the streets by length.
const lengths = streets.map(r => r.curve.getLength()), sum = lengths.reduce((a, b) => a + b);
function pickStreet(k) {
  let at = (k * .618) % 1 * sum;
  return streets[lengths.findIndex(l => (at -= l) < 0)];
}
const flyover = { curve: route, closed: false };
const traffic = Array.from({ length: 120 }, (_, i) => {
  const road = i % 4 === 1 ? flyover : pickStreet(i);
  return { road, length: road.curve.getLength(), lane: road === flyover ? 4 : 2.8, u: Math.random(), way: i % 2 ? 1 : -1, speed: .2 + Math.random() * .2 };
});

// Two airliners crossing high and far away.
const liners = fleet([box(5, 5, 46, 0x6d778a, 0, 0, 0), box(48, .8, 8, 0x555e70, 0, 0, 2), box(18, .6, 4, 0x555e70, 0, 1, 20), box(.6, 9, 6, 0x555e70, 0, 5, 20)], 2);
const flashers = fleet([box(2, 2, 2, hdr(5, 5, 5), 0, -3, 0), box(2, 2, 2, hdr(5, .2, .1), -24, 0, 2), box(2, 2, 2, hdr(.2, 5, .5), 24, 0, 2)], 2);
function cruise(time, dummy) {
  [1, -1].forEach((way, i) => {
    const x = way * (((time * 22 + i * 1300) % 3600) - 1800);
    dummy.position.set(x, 520 + i * 60, i ? 900 : -900);
    dummy.rotation.set(0, -way * Math.PI / 2, 0);
    dummy.updateMatrix();
    liners.setMatrixAt(i, dummy.matrix);
    dummy.scale.setScalar((time + i * .4) % 1.3 < .12 ? 1 : 0);
    if (dummy.scale.x) dummy.updateMatrix();
    else dummy.matrix.makeScale(0, 0, 0);
    flashers.setMatrixAt(i, dummy.matrix);
    dummy.scale.setScalar(1);
  });
  liners.instanceMatrix.needsUpdate = flashers.instanceMatrix.needsUpdate = true;
}

// GLB traffic, one InstancedMesh per template mesh. Empty until a model loads.
const models = kinds.map(() => []);
export const setDensity = high => fleets.forEach((mesh, k) => {
  mesh.count = slot.filter((_, i) => i < (high ? 120 : 50) && kindOf(i) === k).length;
  models[k].forEach(m => { m.count = mesh.count; });
});
// Both GLBs already face +Z. kindList: 0-2 are sedans, 3 is the truck.
export function useVehicle(model, kindList, height) {
  const template = fit(model, height), meshes = [];
  template.updateMatrixWorld(true);
  template.traverse(o => { if (o.isMesh) meshes.push(o); });
  const shapes = meshes.map(o => [o.geometry.clone().applyMatrix4(o.matrixWorld), o.material]);
  for (const k of kindList) {
    models[k] = shapes.map(([geometry, material]) => {
      const mesh = new THREE.InstancedMesh(geometry, material, slots[k]);
      mesh.count = fleets[k].count;
      mesh.frustumCulled = false;
      mesh.layers.set(1);
      scene.add(mesh);
      return mesh;
    });
    fleets[k].visible = false;
  }
}

const rotorSpots = [[11, 44, 0], [0, 67, -6], [0, 73, 0], [0, 120, 0], [0, 107, 0]];
const rotors = fleet([box(9, .5, .5, 0x9aa0a8, 0, 0, 0), box(1, 1, 1, hdr(4, 2, .3), 4.8, 0, 0), box(1, 1, 1, hdr(.3, 2, 4), -4.8, 0, 0)], ME.stages.length);

const puffs = fleet([tinted(new THREE.IcosahedronGeometry(1, 0), 0xffffff)], 80, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .55, depthWrite: false }));
const bits = Array.from({ length: 80 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, spark: false }));
const color = new THREE.Color();
let next = 0;
export function touchdown(at, hard) {
  for (let i = 0; i < (hard ? 50 : 24); i++) {
    const b = bits[next], spark = hard && i % 2 === 0;
    b.p.set(at.x + (i % 4 < 2 ? -2.5 : 2.5), .9, at.z);
    b.v.set(Math.random() - .5, Math.random() * (spark ? .6 : .15), Math.random() - .5).multiplyScalar(spark ? 1 : .5);
    b.life = 1;
    b.spark = spark;
    puffs.setColorAt(next, color.set(spark ? 0xffa020 : 0x4a4f60).multiplyScalar(spark ? 4 : 1));
    next = (next + 1) % bits.length;
  }
  puffs.instanceColor.needsUpdate = true;
}

export function smoke(at, ember) {
  const b = bits[next];
  b.p.copy(at);
  b.v.set(Math.random() - .5, Math.random() * .3, Math.random() - .5).multiplyScalar(.2);
  b.life = 1;
  b.spark = false;
  puffs.setColorAt(next, color.set(ember ? 0xff7a1a : 0x16181f));
  puffs.instanceColor.needsUpdate = true;
  next = (next + 1) % bits.length;
}

export function burst(at) {
  for (let i = 0; i < 24; i++) {
    const b = bits[next];
    b.p.copy(at);
    b.v.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(1.6);
    b.life = .7;
    b.spark = true;
    puffs.setColorAt(next, color.set(i % 2 ? 0xffcf33 : 0x40e0ff).multiplyScalar(3));
    next = (next + 1) % bits.length;
  }
  puffs.instanceColor.needsUpdate = true;
}

const length = 30;
const trail = new THREE.BufferGeometry();
const points = new Float32Array(length * 12), shades = new Float32Array(length * 16), index = [];
for (let side = 0; side < 2; side++) for (let i = 0; i < length - 1; i++) {
  const a = side * length * 2 + i * 2;
  index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
}
trail.setIndex(index);
trail.setAttribute('position', new THREE.BufferAttribute(points, 3));
trail.setAttribute('color', new THREE.BufferAttribute(shades, 4));
const ribbons = new THREE.Mesh(trail, new THREE.MeshBasicMaterial({ color: 0x7890c0, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
ribbons.frustumCulled = false;
scene.add(ribbons);
const tips = [-9, 9].map(x => ({ offset: new THREE.Vector3(x, .3, -1.3), history: [] }));
const tip = new THREE.Vector3(), up = new THREE.Vector3();

function updateTrails(plane, strength) {
  up.set(0, .2, 0).applyQuaternion(plane.quaternion);
  tips.forEach(({ offset, history }, side) => {
    tip.copy(offset).setZ(plane.userData.jet ? 2.6 : -1.3).applyQuaternion(plane.quaternion).add(plane.position);
    if (history[0] && history[0].p.distanceToSquared(tip) > 400) history.length = 0;
    history.unshift({ p: tip.clone(), a: strength });
    history.length = Math.min(history.length, length);
    if (plane.userData.broken?.[side]) history.forEach(h => { h.a = 0; });
    for (let i = 0; i < length; i++) {
      const h = history[Math.min(i, history.length - 1)], at = side * length * 2 + i * 2;
      const alpha = h.a * (1 - i / length);
      points.set([h.p.x + up.x, h.p.y + up.y, h.p.z + up.z, h.p.x - up.x, h.p.y - up.y, h.p.z - up.z], at * 3);
      shades.set([1, 1, 1, alpha, 1, 1, 1, alpha], at * 4);
    }
  });
  trail.attributes.position.needsUpdate = trail.attributes.color.needsUpdate = true;
}

const dummy = new THREE.Object3D();
export function stepAmbient(time, plane, banking) {
  traffic.forEach((car, i) => {
    const { curve, closed } = car.road;
    car.u += car.speed * car.way / car.length;
    if (closed) car.u = (car.u + 1) % 1;
    else if (car.u < 0 || car.u > 1) { // U-turn at the end of an open road
      car.u = THREE.MathUtils.clamp(car.u, 0, 1);
      car.way = -car.way;
    }
    const at = curve.getPointAt(car.u), ahead = curve.getTangentAt(car.u);
    const x = at.x - ahead.z * car.way * car.lane, z = at.z + ahead.x * car.way * car.lane;
    dummy.position.set(x, car.road === flyover ? at.y + .2 : deckY(x, z), z);
    dummy.rotation.set(Math.asin(ahead.y * car.way), Math.atan2(-ahead.x * car.way, -ahead.z * car.way), 0, 'YXZ');
    dummy.updateMatrix();
    fleets[kindOf(i)].setMatrixAt(slot[i], dummy.matrix);
    // The procedural cars face -Z and the GLBs face +Z.
    dummy.rotation.y += Math.PI;
    dummy.rotation.x *= -1;
    dummy.updateMatrix();
    for (const mesh of models[kindOf(i)]) mesh.setMatrixAt(slot[i], dummy.matrix);
  });
  ME.stages.forEach((s, i) => {
    const [x, y, z] = rotorSpots[i];
    dummy.position.set(s.at[0] + x, y, s.at[1] + z);
    dummy.rotation.set(0, time * (1 + i * .3), 0);
    dummy.updateMatrix();
    rotors.setMatrixAt(i, dummy.matrix);
  });
  bits.forEach((b, i) => {
    if (b.life > 0) {
      b.life -= b.spark ? .03 : .015;
      b.v.y += b.spark ? -.03 : .002;
      b.p.addScaledVector(b.v, 1);
    }
    setAt(puffs, i, b.p.x, b.p.y, b.p.z, b.life <= 0 ? 0 : b.spark ? .25 : .6 + (1 - b.life) * 2.5);
  });
  [...fleets, ...models.flat()].forEach(mesh => { mesh.instanceMatrix.needsUpdate = true; });
  rotors.instanceMatrix.needsUpdate = puffs.instanceMatrix.needsUpdate = true;
  cruise(time, dummy);
  updateTrails(plane, banking);
}
