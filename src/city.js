import * as THREE from 'three';
import { ME } from './config.js';
import { lakes, shore, inLake, inRiver, deckY, overpass } from './lakes.js';
import { scene } from './scene.js';
import { paint, mat, noise } from './materials.js';
import { instances, merged, tinted, tiled, block, lit, solid, flat, glows, beacons, parts, boxes, neons, blocks } from './batch.js';
import { fit } from './fit.js';

const pick = list => list[Math.floor(Math.random() * list.length)];
const warm = ['#ffb255', '#ffc47a', '#ffe6c4', '#f0a070'], cool = ['#a9e4ff', '#d4ecff', '#ffe6c4'];

function normalFrom(canvas) {
  const source = canvas.getContext('2d').getImageData(0, 0, 512, 512).data;
  const t = paint(512, g => {
    const out = g.createImageData(512, 512);
    const at = (x, y) => source[(((y + 512) % 512) * 512 + ((x + 512) % 512)) * 4] / 255;
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 2, dy = (at(x, y + 1) - at(x, y - 1)) * 2;
      const k = 127.5 / Math.hypot(dx, dy, 1);
      out.data.set([127.5 + dx * k, 127.5 + dy * k, 127.5 + k, 255], (y * 512 + x) * 4);
    }
    g.putImageData(out, 0, 0);
  });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// 8 x 8 bays per 32 m tile.
function facade({ wall, glass = '#16233a', mx, my, odds, colors, blinds, brick, accent }) {
  const busy = Array.from({ length: 8 }, () => Math.random() < .2);
  const rooms = Array.from({ length: 64 }, (_, i) => ({ x: (i % 8) * 64 + mx, y: (i >> 3) * 64 + my, on: Math.random() < (busy[i >> 3] ? .75 : odds * .6), c: pick(colors), dim: .45 + Math.random() * .55, drop: Math.random() * .6 }));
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
      g.fillStyle = '#ffffff12';
      g.fillRect(r.x, r.y, w, h * .4);
      g.fillStyle = '#8d939c';
      g.fillRect(r.x + w / 2 - 1, r.y, 2, h);
    }
  });
  map.image.getContext('2d').globalCompositeOperation = 'overlay';
  const grit = map.image.getContext('2d');
  for (let i = 0; i < 9000; i++) {
    grit.fillStyle = i % 2 ? '#ffffff30' : '#00000040';
    grit.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  for (let i = 0; i < 70; i++) {
    grit.fillStyle = '#00000018';
    grit.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 4, 30 + Math.random() * 120);
  }
  const height = layer('#999', g => {
    if (brick) {
      g.fillStyle = '#444';
      for (let y = 0; y < 512; y += 8) {
        g.fillRect(0, y, 512, 2);
        for (let x = (y % 16); x < 512; x += 16) g.fillRect(x, y, 2, 8);
      }
    }
    for (const r of rooms) {
      g.fillStyle = '#eee';
      g.fillRect(r.x - 3, r.y - 3, w + 6, h + 6);
      g.fillStyle = '#333';
      g.fillRect(r.x, r.y, w, h);
      g.fillStyle = '#bbb';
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
    for (let y = 0; y < 512; y += 64) {
      const fade = g.createLinearGradient(0, y + my, 0, y + 64 - my);
      fade.addColorStop(0, '#0000');
      fade.addColorStop(1, '#000c');
      g.fillStyle = fade;
      g.fillRect(0, y + my, 512, h);
    }
    if (accent) {
      g.fillStyle = accent;
      g.fillRect(0, 0, 5, 512);
      g.fillRect(256, 0, 3, 512);
    }
  });
  const orm = layer('rgb(0,228,0)', g => {
    g.fillStyle = 'rgb(0,22,200)';
    for (const r of rooms) g.fillRect(r.x, r.y, w, h);
  });
  orm.colorSpace = THREE.NoColorSpace;
  return interiors(new THREE.MeshStandardMaterial({ normalMap: normalFrom(height.image), envMapIntensity: 1.6, map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: .6, vertexColors: true }));
}

function interiors(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vAt;varying vec3 vFace;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=position;vFace=normal;');
    shader.fragmentShader = 'varying vec3 vAt;varying vec3 vFace;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 ray=normalize(vAt-cameraPosition);
      vec3 room=vec3(dot(ray,vec3(vFace.z,0.,-vFace.x)),ray.y,min(dot(ray,vFace),-.001));
      vec3 start=vec3(fract(vMapUv*8.)*2.-1.,1.);
      vec3 reach=abs(1./room)-start/room;
      vec3 hit=start+room*min(min(reach.x,reach.y),reach.z);
      float shade=hit.y>.99?1.1+step(abs(hit.x),.45)*.9:hit.y<-.99?.3:abs(hit.x)>.99?.5:.75;
      if(hit.z<-.99&&hit.y<-.3&&abs(hit.x-.2)<.55)shade*=.35;
      totalEmissiveRadiance*=shade;`);
  };
  return material;
}

export const styles = [
  facade({ wall: '#8a97a8', glass: '#1d3454', mx: 3, my: 7, odds: .2, colors: cool }),
  facade({ wall: '#5c4038', mx: 17, my: 14, odds: .22, colors: warm, blinds: true, brick: true }),
  facade({ wall: '#77767a', mx: 9, my: 18, odds: .18, colors: [...warm, ...cool] }),
  facade({ wall: '#171a2b', glass: '#0e1830', mx: 5, my: 10, odds: .15, colors: cool, accent: '#7a2a60' })
];
const walls = styles.map(() => []);

import { streets, samples, nearStreet } from './route.js';
import './flyover.js';
import { spots } from './ringdata.js';
export const lots = new Map();
export { streets };
export function tower(style, x, z, w, d, h, y, round) {
  const from = boxes.length, fromNeon = neons.length, key = `${x},${z}`;
  if (!y) lots.set(key, { x, z, w, d, h });
  else if (lots.has(key)) lots.get(key).h = Math.max(lots.get(key).h, y + h);
  const g = round ? new THREE.CylinderGeometry(w / 2, w / 2, h, 32) : new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const du = Math.floor(Math.random() * 8) / 8, dv = Math.floor(Math.random() * 8) / 8;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getY(i)) > .5) uv.setXY(i, .001, .001);
    else {
      const u = round ? uv.getX(i) * Math.max(1, Math.round(Math.PI * w / 32)) : (Math.abs(n.getX(i)) > .5 ? p.getZ(i) + d / 2 : p.getX(i) + w / 2) / 24;
      uv.setXY(i, u + du, (p.getY(i) + h / 2) / 25.6 + dv);
    }
  }
  const tone = .7 + Math.random() * .4, warmth = (Math.random() - .5) * .12;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => {
    const k = tone * Math.min(1, .45 + (y + h / 2 + p.getY(i)) / 45);
    return [k + warmth, k, k - warmth];
  }).flat(), 3));
  walls[style].push(g.translate(x, y + h / 2, z));
  const top = y + h, span = round ? .6 : 1;
  if (!round) for (const side of [-1, 1]) {
    block(w + .8, .7, .8, 0x6a6e76, x, top, z + side * d / 2);
    block(.8, .7, d + .8, 0x6a6e76, x + side * w / 2, top, z);
  }
  if (!round) {
    const trim = [0x8b94a3, 0x9a8272, 0x97948f, 0x39405c][style];
    for (let level = y + 3.2; level < top - 1; level += 3.2) block(w + .4, .28, d + .4, trim, x, level, z);
    const gap = style === 1 ? 9 : 3;
    for (let i = gap; i < w - 1; i += gap) for (const a of [-1, 1]) block(.22, h, .4, trim, x - w / 2 + i, y + h / 2, z + a * d / 2);
    for (let i = gap; i < d - 1; i += gap) for (const a of [-1, 1]) block(.4, h, .22, trim, x + a * w / 2, y + h / 2, z - d / 2 + i);
    for (const a of [-1, 1]) for (const b of [-1, 1]) block(1, h + 1.2, 1, trim, x + a * w / 2, y + h / 2 + .6, z + b * d / 2);
    block(w * .3, 3, d * .25, 0x6b6f78, x - w * .15, top + 1.5, z + d * .12);
    for (let i = 0; i < 4; i++) block(w * .7, .35, .35, 0x9aa0a8, x, top + .5, z - d * .35 + i * .9);
    if (!y) {
      block(w + 1.4, 4, d + 1.4, 0x2a2d35, x, 2, z);
      lit(w + 1.5, 1.6, d + 1.5, 0x8a6a40, x, 1.7, z);
    }
  }
  for (let i = 0; i < 3; i++) block(w * .14, 1.4, d * .12, 0x565b63, x + (Math.random() - .5) * w * .6 * span, top + .7, z + (Math.random() - .5) * d * .6 * span);
  if (h > 70) block(.35, 12, .35, 0x3a3d44, x + w * .2, top + 6, z - d * .2);
  for (const item of [...boxes.slice(from), ...neons.slice(fromNeon)]) item.tower = true;
}
export const flushWalls = () => walls.forEach((list, i) => { merged(list, scene, styles[i]).userData.procedural = true; });

export function banner(width, height, row) {
  const g = new THREE.PlaneGeometry(width, height), uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (row * 341 + (1 - uv.getY(k)) * 341) / 1024);
  return g;
}
export const hoardings = [];
const walled = [];
let buildingYaw = 0;
function hoarding({ x, z, w, d, top, yaw = 0 }) {
  const width = 36, height = 12, y = top - 4 - height / 2;
  turned(x, z, yaw, () => {
    block(.6, height + 1, width + 1, 0x1a1f29, x + w / 2 + .3, y, z);
    block(width + 1, height + 1, .6, 0x1a1f29, x, y, z + d / 2 + .3);
    solid(x + w / 2 + .35, z, .35, width / 2, y + height / 2, y - height / 2);
    solid(x, z + d / 2 + .35, width / 2, .35, y + height / 2, y - height / 2);
  });
  for (const g of [
    banner(width, height, 0).rotateY(Math.PI / 2).translate(x + w / 2 + .65, y, z),
    banner(width, height, 0).translate(x, y, z + d / 2 + .65)
  ]) {
    hoardings.push(yaw ? g.translate(-x, 0, -z).rotateY(yaw).translate(x, 0, z) : g);
  }
}

const neonColors = [0xff3fb4, 0x27e0ff, 0xffa526, 0x8d6bff];
function band(x, y, z, w, d, t, c) {
  for (const s of [-1, 1]) {
    lit(w + .6, t * .4, .4, c, x, y, z + s * (d / 2 + .2));
    lit(.4, t * .4, d + .6, c, x + s * (w / 2 + .2), y, z);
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
// Blocks reserved for the GLB landmarks; all sit between streets, clear of the runway and flyover.
const plots = [[-180, -120, 60], [-120, -180, 45], [-120, -120, 70], [-180, -60, 55], [-120, -60, 65], [-120, 0, 40], [-120, 60, 50]];
const WHEEL = [145, 50]; // park block on the east bank
let cranes = 0;
// Rotates everything that build() adds around (x, z).
function turned(x, z, yaw, build) {
  const lists = [boxes, neons, glows, beacons], from = lists.map(l => l.length);
  const meshes = [parts, ...walls], start = meshes.map(l => l.length), hit = blocks.length, lot = lots.size;
  buildingYaw = yaw;
  build();
  buildingYaw = 0;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const spin = (px, pz) => [x + (px - x) * c + (pz - z) * s, z - (px - x) * s + (pz - z) * c];
  lists.forEach((list, k) => list.slice(from[k]).forEach(item => {
    [item[0], item[2]] = spin(item[0], item[2]);
    item.yaw = yaw;
  }));
  meshes.forEach((list, k) => list.slice(start[k]).forEach(g => g.translate(-x, 0, -z).rotateY(yaw).translate(x, 0, z)));
  for (const b of blocks.slice(hit)) {
    [b.x, b.z] = spin(b.x, b.z);
    [b.hx, b.hz] = [Math.abs(c) * b.hx + Math.abs(s) * b.hz, Math.abs(s) * b.hx + Math.abs(c) * b.hz];
  }
  for (const l of [...lots.values()].slice(lot)) {
    [l.x, l.z] = spin(l.x, l.z);
    l.yaw = yaw;
  }
}

const placed = [...plots.map(([x, z]) => [x, z, 26]), ...garages.map(([x, z]) => [x, z, 26]), [...WHEEL, 28], ...ME.stages.map(s => [...s.at, 68])];
const free = (x, z, r) => Math.abs(x) < 620 && Math.abs(z) < 620
  && !(x > 305 - r && x < 520 && Math.abs(z) < 580)
  && !(x > 480 && Math.abs(z) < 400) && !(x > 190 && Math.abs(z - overpass.z) < r + 14)
  && !inLake(x, z, r + 6) && !inRiver(x, z, r + 6) && !nearStreet(x, z, r + 1)
  && !samples.some(p => Math.hypot(p.x - x, p.z - z) < r + 10)
  && !placed.some(([a, b, q]) => Math.hypot(x - a, z - b) < r + q);

for (const [x, z] of garages) garage(x, z);

function building(x, z, w, d) {
  block(w + 10, .24, d + 10, 0x55585f, x, .12, z);
  if (Math.random() < (x > 0 ? .3 : .12)) {
    for (let i = 0; i < 7; i++) plant(i % 2, x + Math.random() * w - w / 2, z + Math.random() * d - d / 2);
    return;
  }
  const tall = Math.random() < .3 && !spots.some(([a, , b]) => Math.hypot(x - a, z - b) < 60);
  const h = tall ? 115 + Math.random() * 55 : 18 + Math.random() ** 2 * 85;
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
  if (!round && !deco && top >= 36) walled.push({ x, z, w, d, top, yaw: buildingYaw });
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

// Frontage blocks: three rows deep on each side, aligned to the road normal.
for (const row of [0, 1, 2]) for (const { curve, width } of streets.slice(0, 3)) {
  const count = Math.floor(curve.getLength() / 44);
  for (let i = 0; i < count; i++) {
    if (i % 5 === 4) continue; // gap between blocks
    const u = (i + .5) / count, p = curve.getPointAt(u), t = curve.getTangentAt(u);
    for (const side of [-1, 1]) {
      const w = 18 + Math.random() * 14, d = 16 + Math.random() * 12, r = Math.max(w, d) / 2 + 3;
      const off = width / 2 + 20 + row * 44 + Math.random() * 7;
      const nx = -t.z * side, nz = t.x * side, x = p.x + nx * off, z = p.z + nz * off;
      if (!free(x, z, r)) continue;
      placed.push([x, z, r]);
      turned(x, z, Math.atan2(-nx, -nz) + (Math.random() - .5) * .16, () => building(x, z, w, d));
    }
  }
}

const chosen = [];
for (const site of walled.sort((a, b) => b.x - a.x)) {
  if (chosen.length < 12 && chosen.every(other => Math.hypot(site.x - other.x, site.z - other.z) > 150)) chosen.push(site);
}
chosen.forEach(hoarding);

// Fallback towers and wheel, swapped out when the models load.
const standIns = plots.map(([x, z, h]) => {
  const g = tinted(new THREE.BoxGeometry(30, h, 30), 0xffffff, x, h / 2, z), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.25, uv.getY(i) * h / 25.6);
  return { mesh: merged([g], scene, styles[0]), hit: blocks[solid(x, z, 15, 15, h) - 1] };
});
const wheelAt = (g, c, y, z = 0, rx = 0) => tinted(g, c, WHEEL[0], y, WHEEL[1] + z, rx);
const wheel = merged([
  wheelAt(new THREE.TorusGeometry(22, .6, 8, 48).rotateY(Math.PI / 2), 0xd8dce2, 26),
  ...[0, 1, 2, 3].map(i => wheelAt(new THREE.BoxGeometry(.4, 44, .4), 0x9aa0a8, 26, 0, i * Math.PI / 4)),
  ...[-1, 1].map(s => wheelAt(new THREE.BoxGeometry(1.2, 28, 1.2), 0x6a6e76, 13, s * 6, -s * .42))
]);
solid(...WHEEL, 7, 23, 50);

export function useLandmark(city) {
  const nodes = city.children.filter(node => node.name.startsWith('building'));
  nodes.slice(0, plots.length).forEach((node, i) => {
    const copy = node.clone();
    // Own materials: useCity patches the originals for instancing only.
    copy.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
    const [x, z, h] = plots[i], landmark = fit(copy, h, 44);
    landmark.position.set(x, 0, z);
    scene.add(landmark);
    standIns[i].mesh.visible = false;
    const size = landmark.userData.size;
    Object.assign(standIns[i].hit, { hx: size.x / 2, hz: size.z / 2, y1: size.y });
  });
}
export function useFerrisWheel(model) {
  const landmark = fit(model, 50, 46);
  landmark.position.set(WHEEL[0], 0, WHEEL[1]);
  scene.add(landmark);
  wheel.visible = false;
}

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
const piece = (w, h, d, c, x, y, z, ry = 0, rz = 0) => parts.push(tinted(new THREE.BoxGeometry(w, h, d).rotateZ(rz), c, x, y, z, 0, ry));
function house(x, z, yaw) {
  turned(x, z, yaw, () => {
    block(14, 7, 11, pick([0xe8d8b6, 0xc9d6df, 0xd9a58c, 0xb8cfa8]), x, 3.5, z);
    parts.push(tinted(new THREE.ConeGeometry(1, 5, 4).rotateY(Math.PI / 4).scale(11, 1, 9), pick([0x9a4034, 0x4a5468, 0x6b4a2e]), x, 9.5, z));
    block(1.6, 4, 1.6, 0x8e5542, x + 3.5, 10, z);
    block(2.4, 4.2, .3, 0x5a3420, x, 2.1, z + 5.6);
    for (const k of [-4.5, 4.5]) lit(2.6, 2.2, .3, 0xffc98a, x + k, 3.8, z + 5.6);
    for (let k = -9; k <= 9; k += 3) if (Math.abs(k) > 2) block(.3, 1.4, .3, 0xf6f1e6, x + k, .7, z + 10);
    for (const s of [-1, 1]) block(7, .2, .2, 0xf6f1e6, x + s * 5.5, 1.1, z + 10);
    solid(x, z, 7, 5.5, 11);
  });
  plant(1, x, z + (Math.cos(yaw) > .5 ? -14 : 14), .7);
}
for (let z = -200; z <= 280; z += 40) house(502, z, Math.PI / 2);
for (let z = -120; z <= 200; z += 40) house(755, z, -Math.PI / 2);
for (let x = 560; x <= 680; x += 40) house(x, -285, 0);

const pond = lakes[lakes.length - 1];
for (let i = 0; i < 96; i++) {
  const a = i / 96 * Math.PI * 2;
  if (Math.abs(a - Math.PI) < .12) continue;
  const [x1, z1] = shore(pond, a, 1.16), [x2, z2] = shore(pond, a + Math.PI / 48, 1.16);
  const long = Math.hypot(x2 - x1, z2 - z1), ry = Math.atan2(x2 - x1, z2 - z1);
  piece(.4, 2, .4, 0xc8b48c, x1, 1, z1);
  for (const y of [.9, 1.7]) piece(.2, .25, long, 0xc8b48c, (x1 + x2) / 2, y, (z1 + z2) / 2, ry);
  if (i % 3 === 0) plant(i % 2, ...shore(pond, a, 1.25), .8);
}
const [edge] = shore(pond, Math.PI);
piece(26, .4, 6, 0x6b4a2e, edge + 8, .2, pond.z);
for (const [dx, dz, yaw, c] of [[-20, -80, .4, 0xe8452c], [15, -45, 2.1, 0x2fb8a0], [-5, 25, 1.2, 0xf2a93b], [20, 70, -.6, 0x8a63d2], [-25, 55, 2.7, 0xf6f1e6], [-28, 9, 1.57, 0x3f7fd0]]) {
  const x = pond.x + dx, z = pond.z + dz;
  piece(3.4, 1.2, 8, c, x, -.6, z, yaw);
  parts.push(tinted(new THREE.ConeGeometry(1.7, 3, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1.4, .5, 1), c, x + Math.sin(yaw) * 5.4, -.6, z + Math.cos(yaw) * 5.4, 0, yaw));
  piece(.25, 6, .25, 0xdddddd, x, 3, z);
  piece(.15, 3.5, 2.8, 0xfffdf2, x - Math.sin(yaw) * 1.5, 3.8, z - Math.cos(yaw) * 1.5, yaw);
}

{
  const { z, from, to } = overpass, step = 10;
  for (let x = from; x < to; x += step) {
    const a = deckY(x, z), b = deckY(x + step, z), y = (a + b) / 2, tilt = Math.atan2(b - a, step), long = Math.hypot(step, b - a) + .2;
    piece(long, .8, 14, 0x3a404c, x + step / 2, y, z, 0, tilt);
    for (const s of [-7, 7]) piece(long, 1.2, .4, 0xb8bec8, x + step / 2, y + 1, z + s, 0, tilt);
    piece(4, .1, .35, 0xf2b430, x + step / 2, y + .46, z, 0, tilt);
    solid(x + step / 2, z, step / 2, 7, y + 1.5, Math.max(0, y - 1));
    if ((x - from) % 40 === 0) {
      for (const s of [-7, 7]) glows.push([x, a + 2.2, z + s, .5, .5, .5, 0xffc878]);
      if (a > 5 && Math.abs(x - 420) > 35) {
        block(3, a, 8, 0x6f737b, x, a / 2, z);
        solid(x, z, 1.5, 4, a);
      }
    }
  }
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

// Road ribbons and markings, generated from the curves.
const blocked = (x, z) => deckY(x, z) > .5 || inRiver(x, z) || inLake(x, z, 8) || (x > 328 && x < 480 && Math.abs(z) < 540);
function strip(curve, offset, width, y, material, dash) {
  const length = curve.getLength(), n = Math.ceil(length / 3), at = [], uv = [], index = [];
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
    for (const side of [offset - width / 2, offset + width / 2]) {
      const x = p.x - t.z * side, z = p.z + t.x * side;
      at.push(x, y, z);
      uv.push(x / 12, z / 12);
    }
    if (i === n || (dash && i % 4 > 1) || blocked(p.x, p.z)) continue;
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
}
const tarmac = mat('street', { ...noise('asphalt'), roughness: .69, metalness: 0, side: THREE.DoubleSide });
const white = mat('lane', { color: 0xe8e8e0, metalness: 0, side: THREE.DoubleSide });
const yellow = mat('median', { color: 0xf2b430, metalness: 0, side: THREE.DoubleSide });
streets.forEach(({ curve, width }, k) => {
  const y = .3 + k * .012;
  strip(curve, 0, width, y, tarmac);
  for (const s of [-1, 1]) strip(curve, s * (width / 2 - .6), .2, y + .08, white);
  strip(curve, 0, .35, y + .08, yellow, true);
  const count = Math.floor(curve.getLength() / 40);
  for (let i = 0; i < count; i++) {
    const u = (i + .5) / count, p = curve.getPointAt(u), t = curve.getTangentAt(u), side = i % 2 ? 1 : -1;
    const at = off => [p.x - t.z * side * off, p.z + t.x * side * off];
    const [x, z] = at(width / 2 + 1), [gx, gz] = at(width / 2 - 1);
    if (blocked(x, z) || inRiver(x, z, 9) || samples.some(q => Math.hypot(q.x - x, q.z - z) < 10)) continue;
    block(.4, 9, .4, 0x3a3d42, x, 4.5, z);
    glows.push([gx, 8.7, gz, .5, .3, .5, 0xffc878]);
  }
});
