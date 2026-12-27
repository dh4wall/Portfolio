import * as THREE from 'three';
import { scene } from './scene.js';
import { merged, tinted, setAt } from './batch.js';
import { mat } from './materials.js';
import { terrain } from './world.js';
import { smoke } from './ambient.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 12);
export const plane = new THREE.Group();
plane.rotation.order = 'YXZ';
plane.position.set(345, 3, 200);
scene.add(plane);
const skin = mat('skin', { vertexColors: true, metalness: .65, roughness: .3 });
// Airfoil section extruded along the span, then tapered and swept.
function wing(side, span, root, taper, sweep, z) {
  const shape = new THREE.Shape().moveTo(0, 0).quadraticCurveTo(.08, .11, .35, .09).lineTo(1, 0).lineTo(.35, -.035).quadraticCurveTo(.08, -.05, 0, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 6 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const s = p.getZ(i), chord = root * (1 - (1 - taper) * s);
    p.setXYZ(i, side * s * span, p.getY(i) * chord, z + p.getX(i) * chord + sweep * s);
  }
  g.setIndex(Array.from({ length: p.count }, (_, i) => side > 0 && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i));
  g.computeVertexNormals();
  return g;
}
const profile = [[.02, -5.8], [.95, -5.4], [1.35, -3.6], [1.45, -1], [1.1, 2], [.55, 4.8], [.12, 6.4]].map(([r, y]) => new THREE.Vector2(r, y));
const body = merged([
  tinted(new THREE.LatheGeometry(profile, 20), 0xe9ecef, 0, 0, 0, Math.PI / 2),
  ...[-1, 1].flatMap(s => [
    
    tinted(wing(s, 3.25, 1.3, .65, .35, 4.4), 0xc3c9d1, 0, .2),
    tinted(box(.06, .16, 5), 0x9c2f22, s * 1.4, .1, -1.6)
  ]),
  tinted(wing(1, 2.9, 1.8, .55, 1, 3.9), 0x9c2f22, 0, .2, 0, 0, 0, Math.PI / 2),
  ...[[-3.6, 1.355], [-1, 1.452], [2, 1.105]].map(([z, r]) => tinted(new THREE.TorusGeometry(r, .02, 4, 28), 0x6d737c, 0, 0, z)),
  tinted(box(2.94, .25, 3), 0x9c2f22, 0, -.1, -1.3)
], plane, skin);
const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat('glass', { color: 0x1b2c45, metalness: 1, roughness: .03, transparent: true, opacity: .6 }));
canopy.position.set(0, 1.05, -2.4);
canopy.scale.set(.95, .9, 2);
plane.add(canopy);
const dash = merged([
  tinted(box(1.1, .25, .3), 0x14171d, 0, 1.2, -3.1),
  tinted(box(.8, .1, .05), 0x2fd6c0, 0, 1.3, -2.93)
], plane, new THREE.MeshBasicMaterial({ vertexColors: true }));
function hinge(w, h, d, x, y, z, c) {
  const flap = merged([tinted(box(w, h, d), c, 0, 0, d / 2)], plane, skin);
  flap.position.set(x, y, z);
  flap.castShadow = false;
  return flap;
}
let surfaces = {
  aileron_l: hinge(4.5, .18, .8, -6.3, .3, -.2, 0x9c2f22),
  aileron_r: hinge(4.5, .18, .8, 6.3, .3, -.2, 0x9c2f22),
  elevator: hinge(6.5, .15, .8, 0, .2, 5.6, 0x9c2f22),
  rudder: hinge(.2, 2.8, .9, 0, 1.6, 5.55, 0xc3c9d1)
};
export let prop = merged([
  tinted(box(5.6, .35, .15), 0x222222),
  tinted(new THREE.ConeGeometry(.55, 1.2, 16), 0x9c2f22, 0, 0, -.4, -Math.PI / 2)
], plane, skin);
prop.position.z = -5.9;
const disc = new THREE.Mesh(new THREE.CircleGeometry(2.85, 40), new THREE.MeshBasicMaterial({ color: 0x55607a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
disc.position.z = -6;
plane.add(disc);
const lamp = (c, x, y, z) => tinted(new THREE.SphereGeometry(.22, 8, 6), c, x, y, z);
const nav = merged([lamp(0xffffff, 0, .2, 6.5), lamp(0xfff2d0, 0, -.45, -5.55)], plane, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(5, 5, 5) }));
const strobe = merged([lamp(0xffffff, 0, 3.2, 5.7)], plane, nav.material);
strobe.castShadow = nav.castShadow = false;
// Two hinged main legs that fold inward into the belly.
export let wheels = new THREE.Group();
plane.add(wheels);
const legs = [-1, 1].map(side => {
  const leg = new THREE.Group();
  leg.position.set(side * 1.55, -1, -1.1);
  wheels.add(leg);
  merged([
    tinted(new THREE.TorusGeometry(.45, .2, 8, 16), 0x1c1c1c, 0, -1.35, 0, 0, Math.PI / 2),
    tinted(box(.18, 1.35, .18), 0x999999, 0, -.68, 0),
    tinted(box(.4, .14, .14), 0x555b63, 0, -1.35, 0),
    tinted(box(.12, .55, 1.1), 0x9c2f22, side * .27, -1.05, 0)
  ], leg, skin);
  return leg;
});
const builtin = wheels;
merged([tinted(box(2.2, .12, 1.7), 0x20242b, 0, -1.43, -1.1)], plane, skin);

const wings = [-1, 1].map((s, i) => {
  const g = new THREE.Group();
  plane.add(g);
  merged([
    tinted(wing(s, 9, 2.6, .55, .8, -2.6), 0xc3c9d1, 0, .3),
    tinted(box(.18, 4.4, .25), 0x555b63, s * 2.9, -.4, -1.2, 0, 0, s * 1.19)
  ], g, skin);
  merged([lamp(i ? 0x00ff30 : 0xff0000, s * 9.1, .3, -1.3)], g, nav.material);
  merged([lamp(0xffffff, s * 9.05, .3, -1)], g, nav.material).name = 'strobe';
  g.add(i ? surfaces.aileron_r : surfaces.aileron_l);
  return g;
});
let custom = false, loose = [];
export function breakWing(i) {
  (plane.userData.broken ??= [false, false])[i] = true;
  if (custom) return;
  plane.updateMatrixWorld(true);
  const s = i ? 1 : -1, falling = new THREE.Group(), copy = wings[i].clone();
  copy.position.x = -5 * s;
  falling.add(copy);
  falling.position.set(5 * s, 0, 0).applyMatrix4(plane.matrixWorld);
  falling.quaternion.copy(plane.quaternion);
  falling.userData = { v: new THREE.Vector3(s * .25, .1, 0).applyQuaternion(plane.quaternion), s };
  scene.add(falling);
  loose.push(falling);
  wings[i].visible = false;
}
export function repairWings() {
  plane.userData.broken = [false, false];
  loose.forEach(w => scene.remove(w));
  loose = [];
  wings.forEach(w => { w.visible = !custom; });
}

// X-7 Kestrel: its own body and wings, sharing gear, canopy and lights.
const jetProfile = [[.02, -7.6], [.45, -5.8], [1.05, -3.2], [1.25, 0], [1.1, 3], [.8, 5.6], [.7, 6.2]].map(([r, y]) => new THREE.Vector2(r, y));
const jet = merged([
  tinted(new THREE.LatheGeometry(jetProfile, 20), 0x4a5468, 0, 0, 0, Math.PI / 2),
  ...[-1, 1].flatMap(s => [
    tinted(wing(1, 2.9, 2.6, .4, 1.6, 2.8), 0xff8a2a, s * .8, .7, 0, 0, 0, Math.PI / 2 - s * .4),
    tinted(wing(s, 3.4, 2, .35, 1.6, 3.6), 0x39414f, 0, 0),
    tinted(box(.7, .9, 3.2), 0x1a1f29, s * 1.3, -.25, -.8)
  ])
], plane, skin);
const flame = new THREE.Mesh(new THREE.ConeGeometry(.6, 4, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false }));
const core = new THREE.Mesh(new THREE.ConeGeometry(.3, 2.2, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.1), new THREE.MeshBasicMaterial({ color: 0x50a8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
flame.name = 'flame';
flame.add(core);
flame.position.z = 6.2;
plane.add(flame);
const variants = wings.map((g, i) => {
  const s = i ? 1 : -1, sparrow = new THREE.Group(), swept = new THREE.Group();
  sparrow.add(...g.children);
  g.add(sparrow, swept);
  merged([tinted(wing(s, 8.8, 5.4, .22, 4, -2.4), 0x596377, 0, -.1)], swept, skin);
  merged([lamp(i ? 0x00ff30 : 0xff0000, s * 8.9, 0, 2.3)], swept, nav.material);
  merged([lamp(0xffffff, s * 8.8, 0, 2.8)], swept, nav.material).name = 'strobe';
  return [sparrow, swept];
});
export function setAircraft(i) {
  const isJet = plane.userData.jet = i === 1;
  if (custom) return;
  for (const m of [body, prop, disc, surfaces.elevator, surfaces.rudder]) m.visible = !isJet;
  jet.visible = flame.visible = isJet;
  variants.forEach(([a, b]) => { a.visible = !isJet; b.visible = isJet; });
  canopy.position.set(0, isJet ? .85 : 1.05, isJet ? -2.9 : -2.4);
  canopy.scale.set(isJet ? .72 : .95, isJet ? .7 : .9, isJet ? 2.3 : 2);
}

// Fake landing light: an additive cone, so no extra lighting pass.
const cone = new THREE.ConeGeometry(5, 34, 24, 10, true).translate(0, -17, 0);
const along = cone.attributes.position;
cone.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: along.count }, (_, i) => {
  const k = (1 + along.getY(i) / 34) ** 2;
  return [k, k * .93, k * .78];
}).flat()), 3));
const beam = new THREE.Mesh(cone.rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
beam.name = 'beam';
beam.position.set(0, -.3, -5.8);
beam.rotation.x = -.1;
plane.add(beam);

let extend = 1, flip = 1;
const deflect = { aileron_l: 0, aileron_r: 0, elevator: 0, rudder: 0 };
export function animatePlane(keys, speed, engine, gearDown, time, dt, thr) {
  const roll = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
  const pitch = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
  const yaw = (keys.rudl ? 1 : 0) - (keys.rudr ? 1 : 0);
  const want = { aileron_l: roll * .4, aileron_r: -roll * .4, elevator: pitch * .4, rudder: yaw * .45 };
  const ease = 1 - Math.exp(-10 * dt);
  for (const [name, part] of Object.entries(surfaces)) {
    if (!part) continue;
    const axis = name === 'rudder' ? 'y' : 'x';
    deflect[name] += (want[name] - deflect[name]) * ease;
    part.userData.rest ??= part.rotation[axis];
    part.rotation[axis] = part.userData.rest - deflect[name] * (axis === 'x' ? flip : 1);
  }
  disc.material.opacity = engine ? Math.min(.22, .08 + speed * .08) : 0;
  extend += ((gearDown ? 1 : 0) - extend) * (1 - Math.exp(-3 * dt));
  const fold = 1 - extend * extend * (3 - 2 * extend);
  legs.forEach((leg, i) => leg.rotation.z = (i ? -1 : 1) * fold * Math.PI / 2);
  if (wheels !== builtin) wheels.visible = extend > .5;
  beam.material.opacity = engine ? .2 * extend : 0;
  beam.visible = beam.material.opacity > .01;
  for (const w of wings) for (const v of w.children) v.getObjectByName('strobe').visible = time % 1.2 < .06;
  flame.visible = !custom && !!plane.userData.jet && engine;
  flame.scale.set(1, 1, .2 + thr * 1.3 + Math.random() * .1);
  strobe.visible = time % 1.2 < .06 || (time % 1.2 > .14 && time % 1.2 < .2);
}

const count = 90;
const debris = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.4, 0), new THREE.MeshBasicMaterial(), count);
debris.frustumCulled = false;
debris.visible = false;
scene.add(debris);
const flash = new THREE.PointLight(0xff8830, 0, 250);
scene.add(flash);
const tone = new THREE.Color();
let bits = [];

export function explode(at) {
  flash.position.copy(at);
  flash.intensity = 20000;
  bits = Array.from({ length: count }, (_, i) => {
    const smoke = i > 60;
    debris.setColorAt(i, tone.set(smoke ? 0x333333 : [0xffdd44, 0xff7a1a, 0xd9301a][i % 3]));
    const v = new THREE.Vector3(Math.random() - .5, Math.random() - .2, Math.random() - .5).multiplyScalar(smoke ? .5 : 2.2);
    return { p: at.clone(), v, smoke, life: 1 };
  });
  debris.instanceColor.needsUpdate = true;
  debris.visible = true;
}

export function updateBits() {
  flash.intensity *= .93;
  for (const w of loose) {
    const { v, s } = w.userData;
    if (w.position.y <= Math.max(.3, terrain(w.position.x, w.position.z))) continue;
    v.y -= .012;
    v.multiplyScalar(.995);
    w.position.add(v);
    w.rotateZ(.07 * s);
    w.rotateX(.03);
    if (Math.random() < .25) smoke(w.position);
  }
  if (!debris.visible) return;
  bits.forEach((b, i) => {
    b.v.y += b.smoke ? .006 : -.035;
    b.p.add(b.v);
    b.life = Math.max(0, b.life - (b.smoke ? .007 : .014));
    const size = !b.life ? 0 : b.smoke ? Math.min(1, b.life * 3) * (1 + (1 - b.life) * 7) : .3 + b.life * 2;
    setAt(debris, i, b.p.x, b.p.y, b.p.z, size);
  });
  debris.instanceMatrix.needsUpdate = true;
  debris.visible = bits.some(b => b.life > 0);
}

export function useModel(model) {
  const holder = new THREE.Group();
  holder.add(model);
  holder.updateMatrixWorld(true);
  const whole = new THREE.Box3().setFromObject(model);
  const size = whole.getSize(new THREE.Vector3()), centre = whole.getCenter(new THREE.Vector3());
  const spinner = model.getObjectByName('propeller');
  let turn = size.z > size.x * 1.15 ? Math.PI / 2 : 0;
  if (spinner) {
    const nose = new THREE.Box3().setFromObject(spinner).getCenter(new THREE.Vector3()).sub(centre);
    turn = Math.atan2(nose.x, -nose.z);
  }
  model.position.sub(centre);
  holder.rotation.y = turn;
  holder.scale.setScalar(18 / (Math.abs(Math.sin(turn)) > .7 ? size.z : size.x));
  holder.traverse(o => {
    o.layers.set(1);
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  flip = Math.cos(turn) < -.7 ? -1 : 1;
  custom = true;
  jet.visible = flame.visible = false;
  wings.forEach(w => { w.visible = false; });
  for (const mesh of [body, canopy, dash, prop, disc, ...Object.values(surfaces)]) mesh.visible = false;
  holder.updateMatrixWorld(true);
  holder.position.y = -3 - new THREE.Box3().setFromObject(holder).min.y;
  plane.add(holder);
  if (spinner) prop = spinner;
  surfaces = Object.fromEntries(Object.keys(deflect).map(name => [name, model.getObjectByName(name)]));
  const legs = model.getObjectByName('gear');
  if (legs) {
    plane.remove(wheels);
    wheels = legs;
  }
}
