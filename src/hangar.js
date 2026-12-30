import * as THREE from 'three';
import { $, clamp } from './config.js';
import { save, persist } from './store.js';
import { hold } from './ui.js';
import { renderer, scene } from './scene.js';
import { plane, setAircraft } from './plane.js';
import { sfx } from './audio.js';
import { fit } from './fit.js';
import * as flight from './flight.js';

const fleet = [
  ['V-1 Sparrow', 'Propeller utility plane. Forgiving to land.', [3, 3, 3, 5]],
  ['X-7 Kestrel', 'Swept-wing stunt jet. Fast and agile.', [5, 5, 4, 3]]
];
const stats = ['Top Speed', 'Agility', 'Climb', 'Landing'];
const SPOT = [-15, 15];
setAircraft(save.aircraft || 0);

const bay = new THREE.Scene();
bay.background = new THREE.Color(0x05070d);
const eye = new THREE.PerspectiveCamera(40, 1, 1, 600);
eye.layers.enable(1);
const rigs = [];
let built = false, open = false, choice = 0, clock = 0, glide = 0, cancellable = false;
// Inspection view: zoom 0 shows both planes, 1 is a close-up of the selected one.
let zoom = 0, tilt = 0, shownZoom = 0, shownDist = 0, spinning = true;
const yawOf = i => Math.PI + (i ? -.45 : .45);
export const hangarOpen = () => open;

function add(geometry, material, x = 0, y = 0, z = 0, parent = bay) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
const solid = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .8, metalness: .15, ...extra });
const unlit = (r, g, b, extra) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), ...extra });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

const shell = new THREE.Group();
bay.add(shell);
let bayModel = null;
export function useBayHangar(model) {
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
  model.rotation.y = -Math.PI / 2;
  bayModel = fit(model, 48, 125);
  bayModel.position.set(0, 0, -5);
  bay.add(bayModel);
  shell.visible = false;
}

function room() {
  const floor = add(new THREE.PlaneGeometry(120, 160), solid(0x262b34, { roughness: .55, metalness: .3 }), 0, 0, 40);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const wall = solid(0x222a3a), steel = solid(0x4a5468, { metalness: .6, roughness: .45 });
  add(box(112, 40, 1), wall, 0, 20, -36, shell);
  for (const s of [-1, 1]) {
    add(box(1, 22, 78), wall, s * 56, 11, 3, shell);
    for (let z = -35; z <= 40; z += 15) add(box(1.6, 22, 1.6), steel, s * 55, 11, z, shell);
    add(box(.4, .5, 76), unlit(.3, 1.6, 2), s * 54.8, 6, 3, shell);
  }
  for (let z = -35; z <= 40; z += 15) {
    add(new THREE.TorusGeometry(55, .7, 6, 48, Math.PI), steel, 0, 8, z, shell).scale.y = .55;
    for (const x of [-24, 0, 24]) add(box(9, .3, 1.2), unlit(2, 1.9, 1.6), x, 35, z, shell);
  }
  // Painted taxi lines.
  for (const x of [-30, 0, 30]) add(box(.5, .05, 70), unlit(.55, .4, .05), x, .03, 2);
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const g = c.getContext('2d');
  g.font = '900 96px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = '#40e8ff';
  g.shadowBlur = 28;
  g.fillStyle = '#eafcff';
  g.fillText("DHAWAL'S HANGAR", 512, 82, 980);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.PlaneGeometry(64, 10), new THREE.MeshBasicMaterial({ map, transparent: true }), 0, 22, -35.4);
  bay.add(new THREE.HemisphereLight(0x6f86b8, 0x1a1c22, .7));
  const fill = new THREE.DirectionalLight(0xbfd0ff, .5);
  fill.position.set(0, 20, 60);
  bay.add(fill);
}

// A copy of the flying plane in each of its two shapes, parked with the engine off.
function parked(i) {
  setAircraft(i);
  const copy = plane.clone(true);
  copy.position.set(SPOT[i], 3, 0);
  copy.rotation.set(0, yawOf(i), 0);
  copy.visible = true;
  for (const name of ['flame', 'beam']) {
    const part = copy.getObjectByName(name);
    if (part) part.visible = false;
  }
  copy.traverse(o => { o.userData.slot = i; });
  bay.add(copy);
  return copy;
}

// Volumetric-looking shaft: additive cone that fades out toward the floor.
function shaft(x) {
  const g = new THREE.CylinderGeometry(2, 12.5, 32, 40, 8, true);
  const at = g.attributes.position;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: at.count }, (_, i) => {
    const k = ((at.getY(i) + 16) / 32) ** 1.4;
    return [k, k * .92, k * .7];
  }).flat()), 3));
  return add(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), x, 16, 0);
}

export function prepareHangar() {
  if (built) return;
  built = true;
  bay.environment = scene.environment;
  bay.environmentIntensity = .6;
  room();
  SPOT.forEach((x, i) => {
    const light = new THREE.SpotLight(0xfff0cf, 0, 90, .46, .55, 2);
    light.position.set(x, 33, 7);
    light.target.position.set(x, 0, 0);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    bay.add(light, light.target);
    const ring = add(new THREE.TorusGeometry(12.5, .22, 8, 80), unlit(1, 1, 1), x, .15, 0);
    ring.rotation.x = -Math.PI / 2;
    rigs.push({ light, ring, beam: shaft(x), model: parked(i), yaw: yawOf(i) });
  });
  setAircraft(save.aircraft || 0);
  renderer.compile(bay, eye);
}

const ui = document.createElement('div');
ui.id = 'bay';
ui.hidden = true;
ui.setAttribute('role', 'dialog');
ui.setAttribute('aria-label', 'Choose your aircraft');
document.body.append(ui);

function pick(i) {
  choice = i;
  ui.querySelectorAll('[data-plane]').forEach(b => {
    const on = +b.dataset.plane === i;
    b.classList.toggle('picked', on);
    b.setAttribute('aria-pressed', on);
  });
  const go = $('bayGo');
  go.disabled = !flight.ground;
  go.textContent = flight.ground ? `Fly the ${fleet[i][0]}` : 'Land to switch planes';
}

function shut(confirmed) {
  if (confirmed) {
    if (!flight.ground) return;
    save.aircraft = choice;
    persist();
    setAircraft(choice);
    sfx('buy');
  }
  open = false;
  ui.hidden = true;
  document.body.classList.remove('baying');
  const card = $('card');
  card.hidden = card.dataset.wasHidden === 'true';
  hold(!card.hidden);
}

export function hangar() {
  if (open) return;
  prepareHangar();
  const card = $('card');
  cancellable = !card.classList.contains('first');
  card.dataset.wasHidden = card.hidden;
  card.hidden = true;
  card.classList.remove('first');
  hold(true);
  open = true;
  document.body.classList.add('baying');
  const cards = fleet.map(([name, about, values], i) =>
    `<button data-plane="${i}"><b>${name}</b><span class="about">${about}</span><span class="keys">${stats.map((s, k) => `<span>${s}</span><span class="pips" role="img" aria-label="${values[k]} out of 5">${[1, 2, 3, 4, 5].map(n => `<i${n <= values[k] ? ' class="full"' : ''}></i>`).join('')}</span>`).join('')}</span></button>`).join('');
  ui.innerHTML = `<p class="bay-eyebrow">HANGAR</p><h2>Choose your aircraft</h2><div class="bay-cards">${cards}</div><p class="bay-hint">Drag to turn the plane. Scroll or pinch to zoom. Double-click to see both.</p><div class="bay-actions"><button id="bayGo" class="on"></button>${cancellable ? '<button id="bayBack">Back</button>' : '<a href="./pages/all.html">Skip to Standard Mode</a>'}</div>`;
  ui.hidden = false;
  ui.querySelectorAll('[data-plane]').forEach(b => { b.onclick = b.onfocus = () => pick(+b.dataset.plane); });
  $('bayGo').onclick = () => shut(true);
  if (cancellable) $('bayBack').onclick = () => shut(false);
  pick(save.aircraft || 0);
  glide = $('world').clientWidth < $('world').clientHeight ? SPOT[choice] : 0;
  zoom = tilt = shownZoom = shownDist = 0;
  spinning = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  rigs.forEach((rig, i) => { rig.yaw = yawOf(i); });
}

addEventListener('keydown', e => {
  if (!open) return;
  const to = { ArrowLeft: 0, ArrowRight: 1, Digit1: 0, Digit2: 1 }[e.code];
  if (to !== undefined) pick(to);
  else if (e.code === 'Enter' && !['A', 'BUTTON'].includes(e.target.tagName)) shut(true);
  else if ((e.code === 'Escape' || e.code === 'KeyL') && cancellable) shut(false);
  else return;
  e.preventDefault();
  e.stopPropagation();
}, true);

// Mouse and touch: click a plane to select it, drag to turn it, scroll or pinch to zoom.
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
ray.layers.enable(1);
const view = $('world'), fingers = new Map();
// Capture phase, so the flight camera never sees these while the hangar is open.
const listen = (type, handle) => view.addEventListener(type, e => {
  if (!open) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  handle(e);
}, { capture: true, passive: false });
const zoomBy = amount => { zoom = clamp(zoom + amount, 0, 1); };
const spread = () => {
  const [a, b] = [...fingers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
listen('pointerdown', e => {
  view.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const r = view.getBoundingClientRect();
  pointer.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
  ray.setFromCamera(pointer, eye);
  const hit = ray.intersectObjects(rigs.map(rig => rig.model), true)[0];
  if (hit) pick(hit.object.userData.slot);
});
listen('pointermove', e => {
  const last = fingers.get(e.pointerId);
  if (!last) return;
  const dx = e.clientX - last.x, dy = e.clientY - last.y;
  const before = fingers.size === 2 ? spread() : 0;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 2) return zoomBy((spread() - before) * .005);
  if (!dx && !dy) return;
  spinning = false;
  zoom = Math.max(zoom, .7);
  rigs[choice].yaw += dx * .01;
  tilt = clamp(tilt + dy * .005, -.3, 1.1);
});
for (const type of ['pointerup', 'pointercancel']) view.addEventListener(type, e => fingers.delete(e.pointerId));
listen('wheel', e => zoomBy(-e.deltaY * .0015));
listen('dblclick', () => { zoom = tilt = 0; });

export function renderHangar(delta) {
  clock += delta;
  const w = $('world').clientWidth, h = $('world').clientHeight, aspect = w / h;
  const ease = 1 - Math.exp(-6 * delta);
  const narrow = aspect < 1;
  shownZoom += (zoom - shownZoom) * ease;
  glide += (THREE.MathUtils.lerp(narrow ? SPOT[choice] : 0, SPOT[choice], zoom) - glide) * ease;
  const wide = clamp((narrow ? 14 : 30) / (.364 * aspect), 50, 110);
  const close = clamp(13 / (.364 * aspect), 30, 75);
  const goal = THREE.MathUtils.lerp(wide, close, zoom);
  shownDist = shownDist ? shownDist + (goal - shownDist) * ease : goal;
  // Stay above the floor and below the roof lights.
  const height = Math.min(Math.asin(Math.min(.95, 27 / shownDist)), Math.max(.04, Math.atan2(3 + shownDist * .22, shownDist) + tilt * shownZoom));
  eye.aspect = aspect;
  eye.position.set(glide, 4 + Math.sin(height) * shownDist, Math.cos(height) * shownDist);
  eye.lookAt(glide, 4, 0);
  // Lift the picture so the planes sit above the selection panel.
  eye.setViewOffset(w, h, 0, Math.min(h * .25, ui.offsetHeight * .5), w, h);
  rigs.forEach((rig, i) => {
    const on = i === choice, pulse = 1 + Math.sin(clock * 3) * .06;
    rig.light.intensity += ((on ? 6000 * pulse : 350) - rig.light.intensity) * ease;
    rig.beam.material.opacity += ((on ? .2 * pulse : 0) - rig.beam.material.opacity) * ease;
    if (on) rig.ring.material.color.setRGB(2.4 * pulse, 1.7 * pulse, .25);
    else rig.ring.material.color.setRGB(.1, .16, .24);
    if (on && spinning) rig.yaw += delta * .35;
    else if (!on) rig.yaw += (yawOf(i) - rig.yaw) * ease;
    rig.model.rotation.y = rig.yaw;
    rig.model.position.y = 3 + (on ? Math.max(0, Math.sin(clock * 2)) * .15 : 0);
  });
  renderer.info.reset();
  renderer.render(bay, eye);
}
$('loadout').onclick = () => { $('menu').hidden = true; hangar(); };
