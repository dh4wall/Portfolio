import * as THREE from 'three';
import { ME } from './config.js';
import { scene } from './scene.js';
import { paint, noise, mat } from './materials.js';
import { instances, merged, tinted, tiled, setAt, block, solid, boxes, parts, flats, flat, glows, beacons, lit as strip, neons } from './batch.js';
import { sidewalk, tower, flushWalls } from './city.js';
import { papi, floods, beaconHead } from './airfield.js';
import { lakes, shore, keepOff, riverSpan, bridges, deckY } from './lakes.js';
import { animateWater, groundGeometry } from './terrain.js';
export { blocks } from './batch.js';
export { terrain } from './terrain.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const part = (g, c, x, y, z, rx, ry, rz) => parts.push(tinted(g, c, x, y, z, rx, ry, rz));

ME.stages.forEach((s, i) => {
  const [x, z] = s.at, c = s.color;
  if (i === 0) {
    tower(1, x, z, 40, 34, 24, 0);
    part(cyl(0, 34, 20, 4), c, x, 34, z, 0, Math.PI / 4);
    block(5, 16, 5, 0x8e5542, x + 11, 34, z);
    block(8, 12, 1, 0x5a3420, x, 6, z + 17.4);
    for (const k of [-13, 13]) for (const y of [7, 17]) block(7, 6, 1, 0x2e4664, x + k, y, z + 17.4);
    for (let k = -30; k <= 30; k += 4) block(.6, 3, .6, 0xffffff, x + k, 1.5, z + 30);
  } else if (i === 1) {
    tower(2, x, z, 80, 36, 26, 0);
    for (let k = 0; k < 3; k++) block(70 - k * 6, 1.5, 10 - k * 3, 0xbdb4a2, x, .75 + k * 1.5, z + 24 - k * 1.5);
    for (let k = -32; k <= 32; k += 8) part(cyl(1.3, 1.6, 22), 0xf6f1e6, x + k, 15, z + 21);
    part(cyl(10, 10, 36, 3), 0xd9c8a4, x, 31, z + 2, -Math.PI / 2);
    block(14, 30, 14, 0xe8d8b6, x, 40, z - 6);
    part(new THREE.SphereGeometry(10, 20, 10, 0, 7, 0, Math.PI / 2), c, x, 55, z - 6);
    part(cyl(4, 4, 1, 20), 0xfffbe8, x, 47, z + 1.5, Math.PI / 2);
  } else if (i === 2) {
    for (const [dx, h] of [[-24, 45], [0, 70], [24, 55]]) {
      tower(0, x + dx, z, 17, 17, h, 0, dx === 0);
      for (let y = 6; y < h; y += 7) block(18, 1.2, 18, c, x + dx, y, z);
      for (let k = -5; k <= 5; k += 5) part(box(3.5, .3, 12), 0x14213d, x + dx + k, h + 2, z, .3);
    }
    block(30, 4, 5, 0xcfe8ea, x, 30, z);
  } else if (i === 3) {
    tower(3, x, z, 36, 36, 50, 0);
    tower(0, x, z, 28, 28, 28, 50);
    block(18, 14, 18, c, x, 85, z);
    for (let k = -17; k <= 17; k += 8.5) for (const side of [-18.4, 18.4]) block(1.2, 50, 1.2, c, x + k, 25, z + side);
    part(cyl(0, 2, 26), 0xd9d3ee, x, 105, z);
  } else {
    for (const a of [0, 1, 2, 3]) {
      const dx = a % 2 ? 1 : -1, dz = a < 2 ? 1 : -1;
      part(cyl(.6, .9, 92), c, x + dx * 6, 45, z + dz * 6, -dz * .11, 0, dx * .11);
    }
    for (let y = 10; y < 85; y += 14) block(14 - y / 8, .7, 14 - y / 8, 0xffffff, x, y, z);
    for (const k of [-4, 4]) part(cyl(4, 1, 2), 0xeeeeee, x + k, 66, z, 0, 0, k > 0 ? -1.57 : 1.57);
    part(cyl(.5, .5, 18), 0xffffff, x, 96, z);
    beacons.push([x, 106, z, 2, 2, 2, 0xff2010]);
  }
  // LED trim and facade uplights.
  const half = [20, 40, 33, 18, 8][i], depth = [17, 18, 9, 18, 8][i];
  for (const sz of [-1, 1]) {
    strip(half * 2, .4, .4, c, x, [24, 26, 8, 50, 10][i], z + sz * (depth + .4));
    for (let k = -half; k <= half; k += 8) strip(.8, 3, .3, 0xffc98a, x + k, 2, z + sz * (depth + 1.2));
  }
  const r = i === 1 ? 40 : 22;
  solid(x, z, r, r, 92);
});

flushWalls();

// Bridges run east to west: humped decks, piers, and cable pylons on the centre one.
for (const [z, h] of bridges) {
  const [a, b] = riverSpan(z), from = a - 30, step = (b - a + 60) / 16, mid = (a + b) / 2;
  for (let k = 0; k < 16; k++) {
    const x = from + k * step, y = deckY(x, z), to = deckY(x + step - .01, z);
    part(box(Math.hypot(step, to - y) + .3, .8, 14), 0x3a404c, x + step / 2, (y + to) / 2, z, 0, 0, Math.atan2(to - y, step));
    for (const s of [-7, 7]) glows.push([x, y + 1.2, z + s, .45, .45, .45, 0x35b8ff]);
  }
  for (const x of h > 12 ? [mid - 35, mid + 35] : [mid - 6, mid + 6]) {
    const tall = h > 12 ? 70 : h;
    for (const s of h > 12 ? [-15, 15] : [0]) {
      block(2.4, tall, 2.4, 0xb9c4d6, x, tall / 2 - 1, z + s);
      solid(x, z + s, 1.2, 1.2, tall);
      if (s) for (const reach of [-30, -16, 16, 30]) for (let k = 1; k < 9; k++) {
        const t = k / 9, at = x + reach * t;
        glows.push([at, 68 + (deckY(at, z) - 68) * t, z + s - Math.sign(s) * 8 * t, .28, .28, .28, 0xffd9a0]);
      }
    }
    if (h > 12) block(1.6, 1.6, 30, 0xb9c4d6, x, 68, z);
  }
}
// Stone quays and lamps along both banks.
for (let z = -900; z < 900; z += 20) for (const side of [0, 1]) {
  const x = riverSpan(z)[side], dx = riverSpan(z + 20)[side] - x;
  part(box(1.6, 1.8, Math.hypot(20, dx) + .4), 0x8e8678, x + dx / 2, -.6, z + 10, 0, Math.atan2(dx, 20));
}
// Anchored barges.
for (const z of [-250, 170, 480]) {
  const x = riverSpan(z)[0] + 20;
  block(10, 2.4, 34, 0x2a2f3a, x, -.2, z);
  block(7, 4, 9, 0xd8d2c4, x, 3, z + 9);
  for (const s of [-1, 1]) strip(.2, 1, 7, 0xffc878, x + s * 3.6, 3.4, z + 9);
  for (let k = -12; k <= 2; k += 7) block(7, 2.2, 5.5, 0x8e4a35, x, 2.1, z + k);
  solid(x, z, 5, 17, 5);
}
// Hot air balloons with glowing banners: one mesh for the balloons, one for the banners.
const sign = paint(1024, g => {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  [['HIRE ME', '#ffcf33', 210], ['OPEN TO WORK', '#40e8ff', 128], ['DHAWAL SHINDE', '#ff5fa2', 116]].forEach(([text, c, size], i) => {
    const y = i * 341;
    g.shadowBlur = 0;
    g.fillStyle = '#070b1c';
    g.fillRect(0, y, 1024, 341);
    g.shadowColor = g.strokeStyle = c;
    g.shadowBlur = 36;
    g.lineWidth = 12;
    g.strokeRect(30, y + 30, 964, 281);
    g.font = `900 ${size}px system-ui, sans-serif`;
    g.lineWidth = 14;
    for (let k = 0; k < 2; k++) g.strokeText(text, 512, y + 174, 900);
    g.shadowBlur = 14;
    g.fillStyle = '#fffdf2';
    g.fillText(text, 512, y + 174, 900);
  });
});
const hot = [], banners = [];
[[-250, 200, -150, 0xe8452c], [190, 190, -300, 0x2fb8a0], [-120, 190, 300, 0x8a63d2]].forEach(([x, y, z, c], i) => {
  for (let k = 0; k < 8; k++) hot.push(tinted(new THREE.SphereGeometry(24, 6, 16, k * Math.PI / 4, Math.PI / 4), k % 2 ? 0xf6f1e6 : c, x, y, z));
  hot.push(tinted(box(7, 5, 7), 0x6b4a2e, x, y - 31, z));
  for (const s of [-3, 3]) for (const t of [-3, 3]) hot.push(tinted(box(.3, 9, .3), 0x3a2c20, x + s, y - 25, z + t));
  for (const face of [0, Math.PI]) {
    const g = new THREE.PlaneGeometry(72, 24), uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i * 341 + (1 - uv.getY(k)) * 341) / 1024);
    banners.push(g.rotateY(face).translate(x, y - 46, z + (face ? -.2 : .2)));
  }
  solid(x, z, 24, 24, y + 24, y - 34);
  solid(x, z, 36, 1, y - 34, y - 58);
});
merged(hot, scene, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x443322 }));
const signGlow = new THREE.MeshBasicMaterial({ map: sign, fog: false });
merged(banners, scene, signGlow).castShadow = false;

const lamps2 = [], rocks = [];
for (let z = -600; z <= 600; z += 50) for (const x of riverSpan(z)) lamps2.push([x, 1.4, z, .5, .5, .5, 0xffc070]);
for (const l of lakes) for (let i = 0; i < 10; i++) { const [x, z] = shore(l, i * .628, .72); lamps2.push([x, -.7, z, .4, .4, .4, 0x40d8ff]); }
for (const l of lakes) for (let i = 0; i < 48; i++) {
  const a = i / 48 * Math.PI * 2;
  const [x, z] = shore(l, a, 1.07);
  if (i % 3 === 0) {
    block(.2, 2, .2, 0x2c2a28, x, 1, z);
    lamps2.push([x, 2.2, z, .5, .5, .5, 0xffc070]);
  }
  const [rx, rz] = shore(l, a + .05, .99 + Math.random() * .04), s = .5 + Math.random() * 1.3;
  rocks.push([rx, .1, rz, s, s * .7, s]);
  const [gx, gz] = shore(l, a + .02, .93);
  if (i % 2) for (let k = 0; k < 5; k++) part(new THREE.ConeGeometry(.18, 2 + Math.random(), 4), 0x47603a, gx + Math.random() * 3, -.3, gz + Math.random() * 3);
}
instances(new THREE.DodecahedronGeometry(1), mat('boulder', { color: 0x77736a, flatShading: true }), rocks);

const unit = box(1, 1, 1);
const grass = mat('grass', { map: noise('grass').map, roughness: .96, metalness: 0 });
const road = mat('road', { ...noise('asphalt'), roughness: .69, metalness: 0 });
const runway = mat('runway', { ...noise('runway'), roughness: .95, metalness: 0 });
const lawn = new THREE.Mesh(groundGeometry, grass);
lawn.receiveShadow = true;
scene.add(lawn);
const roads = [[366, .35, 200, 80, .3, 16]];
// Roads stop at the lake shores and the airfield fence.
function open(blocked) {
  const runs = [];
  let from = null;
  for (let t = -630; t <= 632; t += 2) {
    const clear = t <= 630 && !blocked(t);
    if (clear) from ??= t;
    else if (from !== null) {
      runs.push([(from + t - 2) / 2, t - 2 - from]);
      from = null;
    }
  }
  return runs;
}
for (let i = -630; i <= 630; i += 60) {
  for (const [mid, len] of open(t => keepOff(i, t))) { roads.push([i, .1, mid, 10, .2, len]); for (const s of [-4.4, 4.4]) flat(i + s, .31, mid, .18, len); }
  for (const [mid, len] of open(t => keepOff(t, i))) { roads.push([mid, .2, i, len, .2, 10]); for (const s of [-4.4, 4.4]) flat(mid, .32, i + s, len, .18); }
}
tiled(roads, road, 12);
tiled([[420, .3, 0, 36, .5, 1040]], runway, 14);
merged(flats, scene, mat('paint', { color: 0xe8e8e0, metalness: 0 })).castShadow = false;
const grain = noise('grain').roughnessMap;
instances(unit, mat('plain', { roughnessMap: grain, bumpMap: grain, bumpScale: .4, roughness: .9 }), boxes);
instances(unit, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.15, 1.15) }), neons, false, false).userData.reflect = true;
merged(parts);
export const surfaces = { grass: [grass], asphalt: [road, runway], concrete: [sidewalk] };

const bright = new THREE.Color();
function lamps(list, power) {
  const mesh = instances(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial(), list, false, false);
  list.forEach((item, i) => mesh.setColorAt(i, bright.set(item[6]).multiplyScalar(power)));
  return mesh;
}
const lit = lamps(glows, 1.8), blink = lamps(beacons, 3.5);
blink.userData.reflect = true;
lamps(lamps2, 1.8).userData.reflect = true;

// Warm pools under the street lamps keep roads readable without real lights.
const pool = paint(64, g => {
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(1, '#000');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
});
const pools = glows.filter(g => g[6] === 0xffc878).map(([x, , z]) => [x - 2.3, .45, z, 1, 1, 1]);
floods.forEach(([x, z]) => pools.push([x, .66, z, 2.4, 1, 2.4]));
lamps2.forEach(([x, , z]) => pools.push([x, .5, z, .5, 1, .5]));
for (let x = -570; x <= 630; x += 60) for (let z = -570; z <= 630; z += 60) if (!keepOff(x, z)) pools.push([x, .46, z, 1, 1, .7]);
instances(new THREE.PlaneGeometry(9, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pool, color: 0xffa850, transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, fog: true, onBeforeCompile: s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);'); } }), pools, false, false);

// Each beacon blinks on its own phase.
const beat = { value: 0 };
blink.material.onBeforeCompile = shader => {
  shader.uniforms.beat = beat;
  shader.vertexShader = 'uniform float beat;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= step(fract(beat / 1.4 + float(gl_InstanceID) * 0.618), 0.45);');
};

const sock = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.5, 8, 10, 4, true).rotateZ(-Math.PI / 2).translate(4, 0, 0), mat('sock', { vertexColors: true, side: THREE.DoubleSide }));
scene.add(sock);
sock.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from(sock.geometry.attributes.position.array).flatMap((v, i, a) => i % 3 ? [] : Math.floor(a[i] / 2.01) % 2 ? [1, 1, 1] : [1, .15, .01])), 3));
sock.position.set(380, 13.5, 165);

export const marks = ME.stages.map(s => ({ x: s.at[0], z: s.at[1], color: s.color }));

export function animateWorld(p, time, windy) {
  animateWater(time);
  signGlow.color.setScalar(1.5 + Math.sin(time * 2.5) * .25);
  beat.value = time;
  papi.forEach((n, i) => lit.setColorAt(n, bright.set(p.y - 3 > (p.z - 150) * (.14 + i * .03) ? 0xffffff : 0xff1500).multiplyScalar(3)));
  beaconHead.rotation.y = time * 2.2;
  lit.instanceColor.needsUpdate = true;
  sock.rotation.set(0, .6 + Math.sin(time) * .15, windy ? -.15 + Math.sin(time * 3) * .08 : -1.2);
}
