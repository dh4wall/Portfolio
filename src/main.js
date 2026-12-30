import * as THREE from 'three';
import './style.css';
import { ME, $ } from './config.js';
import { renderer, scene, camera, followSun } from './scene.js';
import { marks, animateWorld } from './world.js';
import { rings, nearestRing, updateRings } from './rings.js';
import { save } from './store.js';
import { plane, prop, updateBits, animatePlane } from './plane.js';
import * as flight from './flight.js';
import { follow, view } from './camera.js';
import { keys, show, paused, debugStats } from './ui.js';
import './input.js';
import { hangar, hangarOpen, renderHangar, prepareHangar } from './hangar.js';
import { events } from './config.js';
import { sfx, updateAudio } from './audio.js';
import { stepAmbient, touchdown } from './ambient.js';
import { drawHud, drawRadar } from './hud.js';
import { updateClouds } from './atmosphere.js';
import { draw, monitor, resize } from './graphics.js';
import { loadAssets } from './assets.js';
import { cinematic } from './cinematic.js';

scene.traverse(o => { if (o.isMesh && !o.userData.reflect) o.layers.set(1); });
camera.layers.enable(1);
const STEP = 1 / 60;
const timer = new THREE.Timer();
timer.connect(document);
let accumulator = 0, time = 0, greeted = false;
const before = plane.position.clone(), beforeQ = plane.quaternion.clone();
const now = new THREE.Vector3(), nowQ = new THREE.Quaternion();

renderer.setAnimationLoop(stamp => {
  timer.update(stamp);
  const raw = timer.getDelta();
  const delta = Math.min(raw, .1);
  if (hangarOpen()) {
    updateAudio({ running: false, thr: 0, speed: 0, turbulence: 0, paused: true, jet: plane.userData.jet });
    renderHangar(delta);
    return;
  }
  monitor(raw, !paused);
  if (!paused && !greeted) {
    greeted = true;
    sfx('intro');
  }
  if (!paused) accumulator += delta;
  while (accumulator >= STEP && !paused) {
    before.copy(plane.position);
    beforeQ.copy(plane.quaternion);
    time += STEP;
    flight.step(time);
    updateBits();
    updateRings(plane.position, time, !flight.boom && (() => events.push('chime')));
    const banking = !flight.ground && !flight.boom && flight.speed > 1.2 ? Math.min(.55, Math.max(0, Math.abs(Math.sin(flight.bank)) - .4) * 1.5) : 0;
    stepAmbient(time, plane, banking);
    for (const name of events.splice(0)) {
      sfx(name);
      if (name === 'touch' || name === 'hard') touchdown(plane.position, name === 'hard');
    }
    if (flight.engine) prop.rotation.z += .4 + flight.speed;
    if (before.distanceToSquared(plane.position) > 400) {
      before.copy(plane.position);
      beforeQ.copy(plane.quaternion);
    }
    accumulator -= STEP;
  }
  const alpha = paused ? 1 : accumulator / STEP;
  now.copy(plane.position);
  nowQ.copy(plane.quaternion);
  plane.position.lerpVectors(before, now, alpha);
  plane.quaternion.slerpQuaternions(beforeQ, nowQ, alpha);
  const p = plane.position;
  const target = nearestRing(p);
  plane.visible = !flight.boom && view !== 1;
  animatePlane(keys, flight.speed, flight.engine, flight.gear, time, delta, flight.thr);
  follow(p, plane.quaternion, delta, flight.speed, flight.ground && !flight.boom, flight.engine);
  if (flight.windy && !flight.ground && !flight.boom && !paused) {
    const gust = Math.min(1, Math.max(0, (p.y - 170) / 60)) * .25;
    camera.position.x += (Math.sin(time * 17) + Math.sin(time * 29.3)) * gust;
    camera.position.y += (Math.sin(time * 23) + Math.sin(time * 13.7)) * gust;
  }
  followSun(p);
  animateWorld(p, time, flight.windy);
  updateClouds(camera, paused ? 0 : delta);
  const tip = time < flight.noteUntil ? flight.note : Math.hypot(p.x, p.z) > 750 ? 'Mountains ahead. Turn back.' : target ? `Ring ${Math.round(Math.hypot(target.x - p.x, target.z - p.z))} m` : 'Rings recharging';
  const text = `${save.points} pts · ${tip} · Gear ${flight.gear ? 'down' : 'up'}${flight.speed < -.01 ? ' · REV' : ''}`;
  if ($('goal').textContent !== text) $('goal').textContent = text;
  const badge = `${save.points} pts`;
  if ($('score').textContent !== badge) $('score').textContent = badge;
  drawHud({ speed: Math.abs(flight.speed) * 52, altitude: Math.max(0, p.y - 3), yaw: flight.yaw, pitch: flight.pitch, bank: flight.bank, cockpit: view === 1, fov: camera.fov });
  drawRadar(p, flight.yaw, marks, rings, target, time);
  const turbulence = flight.windy && !flight.ground && !flight.boom ? Math.min(1, Math.max(0, (p.y - 170) / 60)) : 0;
  updateAudio({ running: flight.engine && !flight.boom, thr: flight.thr, speed: flight.speed, turbulence, paused, jet: plane.userData.jet, stall: flight.isStalling(), crippled: flight.isCrippled() });
  cinematic(plane, flight.speed, time, paused ? 0 : delta, flight.gear);
  draw();
  debugStats(renderer, delta);
  plane.position.copy(now);
  plane.quaternion.copy(nowQ);
});

addEventListener('resize', resize);
resize();
show(ME.name, '<p>Pune, India<br><b>Software Developer · Competitive Programmer · Math Enthusiast</b></p><p class="stats"><span>9.85 CGPA</span><span>1860 LeetCode</span><span>10+ Projects</span></p><p>B.E. Computer Engineering at PICT. I build scalable backend pipelines, AI systems, and fast interactive web apps.</p><p>Take the cockpit. Clear night rings, earn credits, unlock intel.</p><p class="stats"><a class="btn" href="./pages/all.html">Standard Mode</a><a class="btn" href="./docs/C2K231271_DhawalShinde_Resume.pdf" download>Download Resume</a></p><p>Standard Mode: skip the grind and open the full dossier right away.</p><button id="hangarbtn">Hangar / Loadout</button> <button id="autostart">Take off on Autopilot</button> ', 'Campaign Mode');
$('card').className = 'landing first';

$('hangarbtn').onclick = hangar;
const start = document.querySelector('#card button.on');
$('autostart').onclick = () => { start.click(); flight.toggleAuto(); };

// The loading screen stays up until assets, shaders and the first frames are all done.
const frames = async n => { while (n--) await new Promise(done => { requestAnimationFrame(done); setTimeout(done, 100); }); };
const limit = ms => new Promise(done => setTimeout(done, ms));
window.boot.step(55, 'Building the runway');
try {
  await Promise.race([loadAssets(), limit(25000)]);
  window.boot.step(75, 'Warming up the engines');
  await Promise.race([renderer.compileAsync(scene, camera), limit(15000)]);
  await frames(3);
  window.boot.step(90, 'Rolling out the planes');
  prepareHangar();
} catch (error) {
  console.warn('Warm-up failed', error);
}
hangar();
await frames(3);
window.boot.done();
