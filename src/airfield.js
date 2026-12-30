import * as THREE from 'three';
import { block as B, solid as S, flat as F, glows as G, beacons as C, lit as T, parts, merged, tinted as N } from './batch.js';
// The airport sits on the east side. Everything below is laid out around its runway.
const X = 420, L = 520;
const block = (w, h, d, c, x, y, z) => B(w, h, d, c, x + X, y, z);
const lit = (w, h, d, c, x, y, z) => T(w, h, d, c, x + X, y, z);
const solid = (x, ...r) => S(x + X, ...r);
const flat = (x, ...r) => F(x + X, ...r);
const tinted = (g, c, x = 0, ...r) => N(g, c, x + X, ...r);
const shift = list => ({ push: ([x, ...r]) => list.push([x + X, ...r]) });
const glows = shift(G), beacons = shift(C);
import { paint, mat } from './materials.js';
import { scene } from './scene.js';
import { fit } from './fit.js';

export const papi = [0, 1, 2, 3].map(i => glows.push([-23 - i * 3, 1.2, 150, 1, 1, 1, 0xffffff]) - 1);
for (let z = -L; z <= L; z += 20) for (const x of [-19, 19]) glows.push([x, .9, z, .4, .4, .4, Math.abs(z) === L ? 0x30ff60 : 0xfff0c0]);
for (const x of [-16.5, 16.5]) flat(x, .57, 0, .7, 2 * L - 4);
for (let z = -L + 56; z <= L - 40; z += 24) flat(0, .58, z, .9, 13);
for (const end of [-1, 1]) {
  for (let x = 3; x <= 14; x += 3) for (const side of [-1, 1]) flat(x * side, .59, end * (L - 13), 1.6, 20);
  for (const [z, w] of [[L - 70, 2], [L - 100, 4.5], [L - 130, 1.2]]) for (const side of [-1, 1]) flat(side * 7, .6, end * z, w, 14);
}

// Hangar: kept as the fallback until airport_building.glb loads.
const piece = (w, h, d, c, x, y, z) => tinted(new THREE.BoxGeometry(w, h, d), c, x, y, z);
const shell = [piece(46, 1.5, 46, 0x9a4034, -75, 20.5, 200)];
for (const z of [178, 222]) {
  shell.push(piece(44, 20, 1.5, 0x8d96a3, -75, 10, z));
  for (let x = -96; x <= -54; x += 3) shell.push(piece(.6, 20, 2.2, 0x6f7885, x, 10, z));
  solid(-75, z, 22, .75, 20);
}
for (let x = -96; x <= -54; x += 10.5) {
  for (const z of [179.6, 220.4]) shell.push(piece(.8, 20, .8, 0x4a4f57, x, 10, z));
  shell.push(piece(.8, .8, 42, 0x4a4f57, x, 19.3, 200));
}
const hangar = merged(shell);
solid(-75, 200, 23, 23, 21.25, 17);
solid(-97, 200, .75, 22, 20);
export function useHangar(model) {
  model.traverse(o => {
    if (/collider/i.test(o.name)) o.visible = false;
    else if (o.isMesh) {
      o.material.transparent = false;
      o.material.depthWrite = true;
      o.material.alphaTest = .5;
      o.material.side = THREE.DoubleSide;
      o.material.needsUpdate = true;
    }
  });
  const fitted = fit(model, 24, 52);
  fitted.position.set(X - 70, 0, 200);
  scene.add(fitted);
  hangar.visible = false;
}
export function useTerminal(model) {
  const house = fit(model, 20, 40);
  house.position.set(590, 0, 262);
  scene.add(house);
  const { x, y, z } = house.userData.size;
  solid(170, 262, x / 2, z / 2, y);
}
block(.4, 14, .4, 0xdddddd, -40, 7, 165);

// Perimeter fence: [x1, z1, x2, z2] runs, open at the runway ends and the west gate.
const runs = [[-108, -L - 16, -108, 188], [-108, 212, -108, L + 16], [56, -L - 16, 56, L + 16], ...[-L - 16, L + 16].flatMap(z => [[-108, z, -24, z], [24, z, 56, z]])];
const panels = runs.map(([x1, z1, x2, z2]) => {
  const along = x1 === x2, len = along ? z2 - z1 : x2 - x1, x = (x1 + x2) / 2, z = (z1 + z2) / 2;
  const run = (h, t, y, c) => block(along ? t : len, h, along ? len : t, c, x, y, z);
  run(.5, .7, .25, 0x8b8d90);
  run(.12, .12, 3.9, 0x9aa4b0);
  run(.12, .12, 7, 0x9aa4b0);
  const out = along ? Math.sign(x1 - 0) : Math.sign(z1);
  for (let s = 0; s <= len; s += 6) {
    const px = along ? x1 : x1 + s, pz = along ? z1 + s : z1;
    block(.25, 8, .25, 0x9aa4b0, px, 4, pz);
    parts.push(tinted(new THREE.BoxGeometry(.12, 1, .12), 0x9aa4b0, px + (along ? out * .3 : 0), 8.3, pz + (along ? 0 : out * .3), along ? 0 : out * .65, 0, along ? -out * .65 : 0));
  }
  const g = new THREE.PlaneGeometry(len, 6.6);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 1.5, uv.getY(i) * 4.4);
  return g.rotateY(along ? Math.PI / 2 : 0).translate(x + X, 3.9, z);
});
const wire = paint(64, g => {
  g.strokeStyle = '#c3ccd8';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(64, 64);
  g.moveTo(64, 0); g.lineTo(0, 64);
  g.stroke();
});
merged(panels, undefined, mat('chainlink', { map: wire, alphaTest: .4, side: THREE.DoubleSide, roughness: .5, metalness: .6 })).castShadow = false;
for (const x of [-108, 56]) for (const z of [-L - 16, L + 16]) beacons.push([x, 4.4, z, .6, .6, .6, 0xff2010]);

// Low blast barriers and approach lights keep the runway ends clear.
for (const end of [-1, 1]) {
  for (let x = -22; x <= 22; x += 4) block(3.6, .6, .8, x % 8 ? 0x17181a : 0xe0b020, x, .3, end * (L + 16));
  for (let z = L + 26; z <= L + 41; z += 5) for (const x of [-5, 0, 5]) glows.push([x, .8, end * z, .35, .35, .35, 0xfff0c0]);
}
for (let x = -75; x <= -20; x += 5) for (const z of [191.5, 208.5]) glows.push([x, .8, z, .3, .3, .3, 0x2288ff]);

// Control tower.
block(7, 28, 7, 0xaab2bd, -82, 14, 140);
block(12, 1, 12, 0x4a5260, -82, 28.5, 140);
lit(10, 3, 10, 0x2c6f86, -82, 30.5, 140);
block(12, .8, 12, 0x4a5260, -82, 32.4, 140);
for (const dx of [-5, 0, 5]) for (const dz of [-5, 5]) block(.3, 3, .3, 0x222831, -82 + dx, 30.5, 140 + dz);
solid(-82, 140, 6, 6, 33);
export const beaconHead = merged([[1.3, 0x30ff70], [-1.3, 0xffffff]].map(([x, c]) => N(new THREE.BoxGeometry(1.2, .9, .9), c, x)), undefined, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3, 3, 3) }));
beaconHead.position.set(X - 82, 33.8, 140);

// Apron floodlights, fuel truck and service van.
export const floods = [[-92, 160], [-45, 176], [-45, 228]].map(([x, z]) => [x + X, z]);
for (const [x, z] of floods.map(([x, z]) => [x - X, z])) {
  block(.5, 16, .5, 0x565c66, x, 8, z);
  lit(2.4, .6, 1, 0xfff1d0, x, 16.2, z);
}
for (const [x, c, long] of [[-93, 0xd8a020, 8], [-60, 0xdfe4ea, 4.5]]) {
  block(2.8, 2.4, 2.4, c, x, 1.9, 174);
  block(2.6, .5, long, 0x30343b, x, .9, 174 - long / 2);
  if (long > 5) parts.push(tinted(new THREE.CylinderGeometry(1.4, 1.4, 5.5, 14), 0xc9ced6, x, 2.4, 169, Math.PI / 2));
  else block(2.8, 2.2, 3, c, x, 2.1, 171);
  for (const dx of [-1.3, 1.3]) for (const z of [174, 175 - long]) block(.5, 1, 1, 0x111214, x + dx, .6, z);
  for (const dx of [-.8, .8]) lit(.4, .3, .1, 0xfff2c8, x + dx, 1.5, 175.3);
}
