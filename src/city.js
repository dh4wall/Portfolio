import * as THREE from 'three';
import { ME } from './config.js';
import { lakes, shore, inLake, inRiver, keepOff } from './lakes.js';
import { scene } from './scene.js';
import { paint, mat, noise } from './materials.js';
import { instances, merged, tinted, tiled, block, lit, solid, flat, glows, beacons, parts } from './batch.js';

const pick = list => list[Math.floor(Math.random() * list.length)];
const warm = ['#ffb255', '#ffc47a', '#ffe6c4', '#f0a070'], cool = ['#a9e4ff', '#d4ecff', '#ffe6c4'];

// 8 x 8 bays per 32 m tile.
function facade({ wall, glass = '#16233a', mx, my, odds, colors, blinds, brick, accent }) {
  const rooms = Array.from({ length: 64 }, (_, i) => ({ x: (i % 8) * 64 + mx, y: (i >> 3) * 64 + my, on: Math.random() < odds, c: pick(colors), dim: .45 + Math.random() * .55, drop: Math.random() * .6 }));
  const w = 64 - mx * 2, h = 64 - my * 2;
  const layer = (base, draw) => paint(512, g => {
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    draw(g);
  });
  const map = layer(wall, g => {
    g.fillStyle = '#00000030';
    for (let y = 0; y < 512; y += brick ? 8 : 64) g.fillRect(0, y, 512, brick ? 1 : 5);
    for (const r of rooms) {
      g.fillStyle = glass;
      g.fillRect(r.x, r.y, w, h);
      g.fillStyle = '#8d939c';
      g.fillRect(r.x + w / 2 - 1, r.y, 2, h);
    }
  });
  const glow = layer('#000', g => {
    for (const r of rooms) if (r.on) {
      g.globalAlpha = r.dim;
      g.fillStyle = r.c;
      g.fillRect(r.x, r.y, w, h);
      g.fillStyle = '#000';
      g.globalAlpha = .55;
      if (blinds) g.fillRect(r.x, r.y, w, h * r.drop);
      else g.fillRect(r.x + w * r.drop, r.y + h * .65, 9, h * .35);
      g.fillRect(r.x + w / 2 - 1, r.y, 2, h);
      g.globalAlpha = 1;
    }
    if (accent) {
      g.fillStyle = accent;
      g.fillRect(0, 0, 5, 512);
      g.fillRect(256, 0, 3, 512);
    }
  });
  const orm = layer('rgb(0,217,0)', g => {
    g.fillStyle = 'rgb(0,30,170)';
    for (const r of rooms) g.fillRect(r.x, r.y, w, h);
  });
  orm.colorSpace = THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: .75 });
}

export const styles = [
  facade({ wall: '#8a97a8', glass: '#1d3454', mx: 3, my: 7, odds: .2, colors: cool }),
  facade({ wall: '#7a4536', mx: 17, my: 14, odds: .22, colors: warm, blinds: true, brick: true }),
  facade({ wall: '#77767a', mx: 9, my: 18, odds: .18, colors: [...warm, ...cool] }),
  facade({ wall: '#171a2b', glass: '#0e1830', mx: 5, my: 10, odds: .15, colors: cool, accent: '#ff3fb4' })
];
const walls = styles.map(() => []);

export function tower(style, x, z, w, d, h, y, round) {
  const g = round ? new THREE.CylinderGeometry(w / 2, w / 2, h, 32) : new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const du = Math.floor(Math.random() * 8) / 8, dv = Math.floor(Math.random() * 8) / 8;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getY(i)) > .5) uv.setXY(i, .001, .001);
    else {
      const u = round ? uv.getX(i) * Math.max(1, Math.round(Math.PI * w / 32)) : (Math.abs(n.getX(i)) > .5 ? p.getZ(i) + d / 2 : p.getX(i) + w / 2) / 32;
      uv.setXY(i, u + du, (p.getY(i) + h / 2) / 32 + dv);
    }
  }
  walls[style].push(g.translate(x, y + h / 2, z));
}
export const flushWalls = () => walls.forEach((list, i) => merged(list, scene, styles[i]));

export function banner(width, height, row) {
  const g = new THREE.PlaneGeometry(width, height), uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (row * 341 + (1 - uv.getY(k)) * 341) / 1024);
  return g;
}
export const hoardings = [];
const walled = [];
function hoarding({ x, z, w, d, top }) {
  const width = 36, height = 12, y = top - 4 - height / 2;
  block(.6, height + 1, width + 1, 0x1a1f29, x + w / 2 + .3, y, z);
  block(width + 1, height + 1, .6, 0x1a1f29, x, y, z + d / 2 + .3);
  hoardings.push(banner(width, height, 0).rotateY(Math.PI / 2).translate(x + w / 2 + .65, y, z), banner(width, height, 0).translate(x, y, z + d / 2 + .65));
  solid(x + w / 2 + .35, z, .35, width / 2, y + height / 2, y - height / 2);
  solid(x, z + d / 2 + .35, width / 2, .35, y + height / 2, y - height / 2);
}

const neonColors = [0xff3fb4, 0x27e0ff, 0xffa526, 0x8d6bff];
function band(x, y, z, w, d, t, c) {
  for (const s of [-1, 1]) {
    lit(w + .6, t, .4, c, x, y, z + s * (d / 2 + .2));
    lit(.4, t, d + .6, c, x + s * (w / 2 + .2), y, z);
  }
}
function helipad(x, y, z, size) {
  block(size, .6, size, 0x2b2f36, x, y + .3, z);
  const u = size / 10;
  for (const s of [-1, 1]) lit(u, .15, u * 5, 0x52ff8a, x + s * u * 1.6, y + .7, z);
  lit(u * 3, .15, u, 0x52ff8a, x, y + .7, z);
  for (const a of [-1, 1]) for (const b of [-1, 1]) lit(.7, .7, .7, 0xffb020, x + a * size * .45, y + .9, z + b * size * .45);
}
// The jib can point any of four ways. Tops stay below the autopilot rings.
function crane(x, y, z) {
  const [ux, uz] = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  const bar = (from, to, h, t, c) => block(ux ? to - from : t, t, uz ? to - from : t, c, x + ux * (from + to) / 2, h, z + uz * (from + to) / 2);
  block(1.2, 26, 1.2, 0xc9951c, x, y + 13, z);
  bar(-7, 28, y + 26, 1, 0xc9951c);
  bar(-7, -2, y + 25, 2.4, 0x55585e);
  lit(2, 1.4, 2, 0xffe2a8, x + ux * 1.6, y + 24.4, z + uz * 1.6);
  block(.15, 12, .15, 0x222222, x + ux * 22, y + 20, z + uz * 22);
  for (const d of [0, 14, 28]) beacons.push([x + ux * d, y + 27.4, z + uz * d, .8, .8, .8, 0xff2010]);
  solid(x, z, 1, 1, y + 27, y);
  solid(x + ux * 10, z + uz * 10, ux ? 18 : 1, uz ? 18 : 1, y + 27, y + 25);
}
const garages = [[-240, 240], [-540, -60], [-240, -60]];
function garage(x, z) {
  for (let k = 0; k < 5; k++) {
    const y = 1 + k * 4.5;
    block(40, .8, 34, 0x777b83, x, y, z);
    if (k < 4) for (const s of [-1, 1]) lit(38, .25, .3, 0xffd9a0, x, y + 3.6, z + s * 16.6);
  }
  for (const a of [-18, 0, 18]) for (const b of [-15, 15]) block(1.2, 19, 1.2, 0x5d626c, x + a, 9.5, z + b);
  solid(x, z, 20, 17, 20);
}
function waterTower(x, y, z) {
  for (const a of [-1.4, 1.4]) for (const b of [-1.4, 1.4]) block(.3, 3, .3, 0x33363d, x + a, y + 1.5, z + b);
  parts.push(tinted(new THREE.CylinderGeometry(2.3, 2.3, 3.4, 10), 0x7a5a44, x, y + 4.7, z), tinted(new THREE.ConeGeometry(2.6, 1.6, 10), 0x4a3a30, x, y + 7.2, z));
}

const trees = [[], []];
const tints = [0xffffff, 0xb4d4cc, 0xdbe4ae, 0x9fbdd0];
const plant = (kind, x, z, s = .7 + Math.random() * .6) => trees[kind].push([x, .4, z, s, s * (.85 + Math.random() * .3), s, pick(tints)]);
const sidewalks = [];
let cranes = 0;
for (let x = -600; x <= 600; x += 60) for (let z = -600; z <= 600; z += 60) {
  if (inLake(x, z, 32) || inRiver(x, z, 32) || (x > 270 && x < 520 && Math.abs(z) < 580) || ME.stages.some(s => Math.hypot(x - s.at[0], z - s.at[1]) < 90)) continue;
  sidewalks.push([x, .25, z, 48, .4, 48]);
  for (const s of [-24.2, 24.2]) { block(48.8, .55, .5, 0x3c4048, x, .28, z + s); block(.5, .55, 48.8, 0x3c4048, x + s, .28, z); }
  if (garages.some(([a, b]) => a === x && b === z)) { garage(x, z); continue; }
  if (Math.random() < (x > 0 ? .7 : .25)) {
    for (let i = 0; i < 9; i++) plant(i % 2, x + Math.random() * 38 - 19, z + Math.random() * 38 - 19);
    continue;
  }
  const h = 18 + Math.random() ** 2 * 85, w = 18 + Math.random() * 18, d = 18 + Math.random() * 18;
  const style = h > 55 ? pick([0, 0, 2, 3]) : pick([1, 1, 2]);
  const round = h > 55 && style === 0 && Math.random() < .5;
  const deco = !round && h > 45 && Math.random() < .5;
  const podium = Math.random() < .5 ? 1 : 2;
  tower(podium, x, z, w + 6, d + 6, 7, 0);
  band(x, 2.4, z, w + 6, d + 6, 2.6, 0x8a5a2a);
  if (!deco && Math.random() < .35) tower(podium, x + w * .35, z + d * .35, w * .5, d * .5, 16, 0);
  solid(x, z, w / 2 + 3, d / 2 + 3, 7);
  let top = 0, a = round ? Math.min(w, d) : w, b = round ? a : d;
  const tiers = deco ? [.45, .25, .18, .12] : [1];
  tiers.forEach((share, i) => {
    if (i) { a *= .78; b *= .78; }
    tower(style, x, z, a, b, h * share, top, round);
    top += h * share;
    if (!round) block(a + 1, .8, b + 1, 0x77746e, x, top, z);
    if (deco) band(x, top - .8, z, a, b, .3, 0xffc36b);
  });
  solid(x, z, w / 2, d / 2, top);
  if (!round && !deco && top >= 36) walled.push({ x, z, w, d, top });
  const roll = Math.random();
  if (!deco && top > 30 && top < 50 && cranes < 7) { cranes++; crane(x, top, z); }
  else if (!deco && roll < .25) helipad(x, top, z, Math.min(a, b) * (round ? .68 : .9));
  else if (!round && roll < .5) band(x, top - 2.5, z, a, b, 1.4, pick(neonColors));
  else if (roll < .65) {
    block(.5, 5, .5, 0x333333, x, top + 2.5, z);
    lit(Math.min(a, 12), 4, .5, pick(neonColors), x, top + 6, z);
  } else for (let i = 0; i < 3; i++) block(3 + Math.random() * 3, 2, 3, 0x8b9096, x + (Math.random() - .5) * a * .5, top + 1.5, z + (Math.random() - .5) * b * .5);
  if (!deco && !round && top >= 50 && Math.random() < .35) waterTower(x - a * .25, top, z - b * .25);
  if (!deco && Math.random() < .25) parts.push(tinted(new THREE.SphereGeometry(2, 10, 5, 0, Math.PI * 2, 0, 1), 0xd8dce2, x + a * .25, top + 2.6, z - b * .2, 2.4));
  if (h > 65) {
    block(.5, 14, .5, 0x444444, x + a * .3, top + 7, z);
    beacons.push([x + a * .3, top + 14.5, z, 1, 1, 1, 0xff2010]);
  }
}

const chosen = [];
for (const site of walled.sort((a, b) => b.x - a.x)) {
  if (chosen.length < 12 && chosen.every(other => Math.hypot(site.x - other.x, site.z - other.z) > 150)) chosen.push(site);
}
chosen.forEach(hoarding);

// Landmark plazas and parking aprons.
for (const s of ME.stages) {
  const [x, z] = s.at;
  sidewalks.push([x, .3, z, 76, .4, 76]);
  block(44, .1, 14, 0x23262d, x, .65, z + 47);
  for (let k = -20; k <= 20; k += 5) flat(x + k, .72, z + 47, .3, 9);
  for (const side of [-1, 1]) for (let k = -30; k <= 30; k += 12) {
    plant(1, x + side * 33, z + k, .75);
    plant(0, x + k, z - 33, .7);
    block(3, .5, 1, 0x6b4a2e, x + side * 28, 1, z + k + 5);
    lit(.6, .3, .6, s.color, x + side * 24, .7, z + k);
  }
}

// Far suburbs: emissive dots on the valley floor, outside the core.
for (let i = 0; i < 260; i++) {
  const cx = Math.random() * 1700 - 850, cz = Math.random() * 1700 - 850;
  if (Math.max(Math.abs(cx), Math.abs(cz)) < 650) continue;
  const c = pick([0x946030, 0x946030, 0x946030, 0x8a734f, 0x526c80]);
  for (let k = 0; k < 12; k++) lit(1.3, .7, 1.3, c, cx + (k % 4) * 9, .6, cz + Math.floor(k / 4) * 11);
}

// Lake park planting, leaving the pier approach open.
for (const l of lakes) for (let i = 0; i < 70; i++) {
  const a = i / 70 * Math.PI * 2;
  if (Math.abs(a - 1.8) < .25) continue;
  const [x, z] = shore(l, a, 1.11 + Math.random() * .08);
  plant(i % 3 ? 1 : 0, x, z, .35 + Math.random() * .3);
}
const bark = 0x4f3824;
const trunk = () => tinted(new THREE.CylinderGeometry(.5, .8, 5, 6).toNonIndexed(), bark, 0, 2.5, 0);
const conifer = [trunk(), ...[[5, 6, 5.5, 0x21462f], [4.3, 5.5, 8, 0x275236], [3.4, 5, 10.5, 0x2e5f3d], [2.3, 4.5, 13, 0x376c46]].map(([r, h, y, c]) => tinted(new THREE.ConeGeometry(r, h, 12).toNonIndexed(), c, 0, y, 0))];
function leaves([r, x, y, z, c]) {
  const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + .16 * Math.sin(p.getX(i) * 2.3) * Math.sin(p.getY(i) * 2.9 + 1) * Math.cos(p.getZ(i) * 2.6);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return tinted(g, c, x, y, z);
}
const broad = [trunk(), ...[[3.6, 0, 7, 0, 0x3f6030], [2.8, 2.6, 8.2, 1, 0x4c702f], [2.8, -2.2, 8.6, -1.5, 0x5a7c38], [2.4, .3, 10.2, .6, 0x55753a]].map(leaves)];
[conifer, broad].forEach((shape, i) => {
  const mesh = merged(shape);
  scene.remove(mesh);
  instances(mesh.geometry, mesh.material, trees[i]);
});

export const sidewalk = mat('sidewalk', { ...noise('concrete'), metalness: 0 });
tiled(sidewalks, sidewalk, 8);

const mark = (x, y, z, w, d) => { if (!keepOff(x, z)) flat(x, y, z, w, d); };
for (let road = -570; road <= 630; road += 60) {
  for (let t = -620; t <= 620; t += 12) {
    const gap = (((t - 30) % 60) + 60) % 60;
    if (gap < 9 || gap > 51) continue;
    mark(road, .33, t, .6, 5);
    mark(t, .34, road, 5, .6);
  }
  for (let other = -570; other <= 570; other += 60) {
    for (let k = -3; k <= 3; k += 1.5) {
      mark(road + k, .36, other + 8, .7, 4);
      mark(other + 8, .36, road + k, 4, .7);
    }
    if (!keepOff(road, other + 14)) {
      block(.4, 9, .4, 0x3a3d42, road + 6.5, 4.5, other + 14);
      block(2, .3, .4, 0x3a3d42, road + 5.7, 9, other + 14);
      glows.push([road + 4.8, 8.7, other + 14, .5, .3, .5, 0xffc878]);
    }
  }
}
