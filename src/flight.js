import * as THREE from 'three';
import { ME, $, clamp, events } from './config.js';
import { plane, explode, breakWing, repairWings } from './plane.js';
import { burst, smoke } from './ambient.js';
import { blocks, terrain } from './world.js';
import { nearestRing } from './rings.js';
import { inLake, inRiver } from './lakes.js';
import { keys, show } from './ui.js';
import { save } from './store.js';

export let engine = false, gear = true, speed = 0, thr = 0, ground = true, yaw = -Math.PI / 2, pitch = 0, bank = 0, windy = true, boom = 0, note = '', noteUntil = 0;
// Speeds are world units per step (HUD knots = speed * 52).
const VR = 1.25, VLO = 1.5, VSTALL = 1.05, THRUST = .0042, TRAVEL = .62;
let pitchVel = 0, rollVel = 0, yawVel = 0, vy = 0;
const ease = (from, to, k) => from + (to - from) * k;
// Left and right.
let broken = [false, false];
// x, y, z, wing side (-1 is the fuselage).
const probes = [[0, 0, -5.6, -1], [0, 0, 0, -1], [0, .5, 5.5, -1], [-5.2, .3, -1.2, 0], [-8.6, .3, -1, 0], [5.2, .3, -1.2, 1], [8.6, .3, -1, 1]];
const probe = new THREE.Vector3();
let spool = 0;
export const isCrippled = () => broken[0] || broken[1];
export const isStalling = () => !ground && speed < (plane.userData.jet ? 1.2 : VSTALL) && plane.position.y > 6;
let approach = false, landed = false, auto = 0, retry = false;
const attitude = new THREE.Euler(0, 0, 0, 'YXZ');
export function startEngine() {
  if (!engine) {
    events.push(plane.userData.jet ? 'spool' : 'start');
    spool = 90;
  }
  engine = true;
  $("engine").classList.add("on");
}
export function toggleGear() {
  if (ground) return;
  gear = !gear;
  events.push('gear');
  $("gear").classList.toggle("on", gear);
}
// Off, chase rings, then return and land.
function setAuto(mode) {
  auto = mode;
  approach = false;
  $('auto').classList.toggle('on', mode > 0);
  $('auto').textContent = 'Autopilot: ' + ['off', 'rings', 'land'][mode];
}
export const toggleAuto = () => setAuto((auto + 1) % 3);
export function toggleWind() {
  windy = !windy;
  $('wind').classList.toggle('on', windy);
}

export function step(t) {
  const dt = 1;
  const p = plane.position;
  const target = auto === 2 ? null : nearestRing(plane.position, true);
  if (boom && t > boom) {
    boom = 0;
    p.set(420, retry ? 70 : 3, retry ? 760 : 220);
    ground = !retry;
    approach = retry;
    speed = retry ? 1.2 : 0;
    thr = retry ? .45 : 0;
    landed = false;
    broken = [false, false];
    repairWings();
    gear = true;
    $("gear").classList.add("on");
    yaw = pitch = bank = pitchVel = rollVel = yawVel = vy = 0;
    events.push('respawn');
  }
  if (!boom) {
    const runway = Math.abs(p.x - 420) < 19 && Math.abs(p.z) < 522;
    let before = p.y;
    const crippled = broken[0] || broken[1];
    if (crippled) {
      const both = broken[0] && broken[1];
      const spin = broken[0] ? 1 : -1;
      thr = Math.random() < .08 ? .35 : 0;
      speed = Math.max(.5, speed * .997);
      bank += spin * (both ? .09 : .045);
      yaw += spin * .012;
      pitch = Math.max(-.9, pitch - (both ? .012 : .004));
      vy = Math.max(both ? -1.1 : -.55, vy - (both ? .014 : .005));
      p.x -= Math.sin(yaw) * Math.cos(pitch) * speed * TRAVEL;
      p.z -= Math.cos(yaw) * Math.cos(pitch) * speed * TRAVEL;
      p.y += vy;
      plane.rotation.set(pitch, yaw, bank);
      smoke(probe.set(spin * -1.6, .3, -1.2).applyQuaternion(plane.quaternion).add(p), Math.random() < .2);
    } else {
    let roll = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    let climb = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    let rudder = (keys.rudl ? 1 : 0) - (keys.rudr ? 1 : 0);
    if (keys.faster) startEngine();
    thr = engine ? clamp(thr + ((keys.faster ? 1 : 0) - (keys.slower ? 1 : 0)) * .0065, 0, 1) : 0;
    let braking = keys.slower;
    const flying = auto && !roll && !climb;
    // Ground effect: full at wheel height, gone by y = 18.
    const cushion = clamp((18 - p.y) / 15, 0, 1);
    let turn = 0;
    if (flying) {
      startEngine();
      if (auto === 2 && Math.hypot(p.x - 420, p.z - 790) < 80) approach = true;
      if (ground) {
        if (auto === 2 && landed) {
          thr = 0;
          braking = true;
        } else if (p.x < 418.5 && p.z > 150) {
          yaw = -Math.PI / 2;
          thr = speed < .5 ? .25 : 0;
        } else if (Math.abs(Math.sin(yaw / 2)) > .02 && p.z > 150) {
          yaw += clamp(-yaw, -.02, .02);
          thr = speed < .3 ? .2 : 0;
        } else {
          thr = 1;
          climb = speed >= (plane.userData.jet ? 1.35 : VR) ? 1 : 0;
        }
      } else {
        const aim = target || (approach ? { x: 420, z: p.z - 120 } : { x: 420, z: 790 });
        const want = Math.atan2(p.x - aim.x, p.z - aim.z);
        const diff = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
        const near = target && Math.hypot(aim.x - p.x, aim.z - p.z) < 240 && Math.abs(diff) > 1;
        const final = approach && auto === 2;
        let wantY = target ? target.y : final ? clamp((p.z - 460) * .2 + 3, 3, 110) : 110;
        if (!final) for (let ahead = 0; ahead <= 280; ahead += 14) {
          const x = p.x - Math.sin(yaw) * ahead, z = p.z - Math.cos(yaw) * ahead;
          for (const b of blocks) if (b.y1 > 80 && Math.abs(x - b.x) < b.hx + 10 && Math.abs(z - b.z) < b.hz + 10) wantY = Math.max(wantY, b.y1 + 18);
        }
        let wantPitch = clamp((wantY - p.y) * .008 - (final ? .08 : 0), -.2, .28);
        if (final && p.y < 16) wantPitch = -.02 - (p.y - 3) * .007;
        thr = final ? clamp(.3 + ((p.y < 16 ? 1.3 : 1.45) - speed) * 1.5, 0, .9) : p.y < 100 ? 1 : .55;
        if (final !== gear) toggleGear();
        const level = near || (!final && p.y < 35);
        const wantBank = level ? 0 : clamp(diff * 2, -1, 1) * (final && p.y < 20 ? .25 : .7);
        rollVel = ease(rollVel, clamp((wantBank - bank) * .04, -.012, .012), .08);
        pitchVel = ease(pitchVel, clamp((wantPitch - pitch) * .06, -.006, .006), .1);
        bank += rollVel;
        pitch += pitchVel;
        yaw += bank * .013;
      }
    }
    if (spool > 0) { spool--; thr = 0; }
    // Soft landing: over the runway and coming down, the plane flares, levels and lowers its gear by itself.
    const flare = save.soft && !flying && !ground && climb <= 0 && vy < 0 && p.y < 30 && Math.abs(p.x - 420) < 30 && Math.abs(p.z) < 522;
    if (flare) {
      if (!gear && p.y < 22) toggleGear();
      if (!roll) bank *= .94;
      if (pitch < -.08) pitch += (-.08 - pitch) * .1;
      if (speed > 1.6) speed -= .002;
    }
    const paved = runway || (p.x > 320 && p.x < 420 && Math.abs(p.z - 200) < 12);
    const drag = THRUST / (gear ? 2.45 : 2.85) ** 2 * speed * speed;
    speed += thr * THRUST * (plane.userData.jet ? 1.35 : 1) - drag - (ground ? (paved ? .00055 : .0013) + (braking ? .0045 : 0) : Math.sin(pitch) * .0035);
    // Ground-only pushback: hold S when stopped.
    const back = ground && !flying && keys.slower && !keys.faster && speed <= .02;
    speed = back ? Math.max(-.42, Math.min(speed, 0) - .006) : ground && speed < 0 ? Math.min(0, speed + .012) : Math.max(0, speed);
    if (save.soft && ground && landed && thr === 0 && speed > 0) speed = Math.max(0, speed - .004);
    before = p.y;
    // Lift as a fraction of weight.
    const lift = (speed / VLO) ** 2 * (.4 + 2.84 * Math.max(0, pitch)) * (1 + .17 * cushion);
    if (ground) {
      bank = rollVel = vy = 0;
      const steer = clamp(rudder + roll, -1, 1) * .014 * Math.min(1, speed * 3) / (1 + speed * 1.2);
      yawVel = ease(yawVel, steer, .12);
      yaw += yawVel;
      const rotating = climb > 0 && speed >= (plane.userData.jet ? 1.35 : VR);
      pitchVel = ease(pitchVel, rotating ? clamp((.16 - pitch) * .05, 0, .0045) : -Math.min(pitch, .0035), .08);
      pitch = clamp(pitch + pitchVel, 0, .18);
      if (rotating && lift > 1) ground = landed = false;
    } else {
      if (!flying) {
        const grip = clamp((speed - .6) / 1.1, .25, 1);
        rollVel = ease(rollVel, roll * (plane.userData.jet ? .025 : .02) * grip, plane.userData.jet ? .16 : .14);
        pitchVel = ease(pitchVel, climb * (plane.userData.jet ? .0135 : .011) * grip, plane.userData.jet ? .16 : .14);
        yawVel = ease(yawVel, rudder * (plane.userData.jet ? .01 : .0085) * grip - rollVel * .12, .12);
        plane.rotation.set(pitch, yaw, bank);
        plane.rotateY(yawVel);
        plane.rotateX(pitchVel);
        plane.rotateZ(rollVel);
        attitude.setFromQuaternion(plane.quaternion);
        pitch = attitude.x;
        yaw = attitude.y;
        bank = attitude.z;
        turn = Math.sin(bank) * .012 / Math.max(1, speed * .8);
        yaw += turn;
        if (!roll && Math.abs(bank) < .5) bank *= .99;
        if (!climb && Math.abs(bank) < 1.5 && pitch > -.1) pitch = Math.max(-.1, pitch - .0011);
        if (speed < (plane.userData.jet ? 1.2 : VSTALL) && p.y > 6 && !flare) {
          const deep = (plane.userData.jet ? 1.2 : VSTALL) - speed;
          pitch = Math.max(-.5, pitch - deep * .012);
          bank += Math.sin(t * 38) * deep * .012;
        }
      }
      const gust = windy ? clamp((p.y - 170) / 60, 0, 1) : 0;
      bank += (Math.sin(t * 1000 / 370) + Math.sin(t * 1000 / 143) * .7) * .003 * gust;
      pitch += (Math.sin(t * 1000 / 290) + Math.sin(t * 1000 / 97) * .5) * .001 * gust;
      p.x += Math.sin(t * 1000 / 2300) * .18 * gust;
      p.y += Math.sin(t * 1000 / 210) * Math.sin(t * 1000 / 830) * .25 * gust;
    }
    p.x -= Math.sin(yaw) * Math.cos(pitch) * speed * TRAVEL;
    p.z -= Math.cos(yaw) * Math.cos(pitch) * speed * TRAVEL;
    if (!ground) {
      const mush = Math.max(0, 1 - (speed / 1.32) ** 2 * (1 + .17 * cushion)) * .9;
      const sink = mush + (flying ? 0 : .12 + (1 - Math.cos(bank)) * .25);
      let climbRate = Math.sin(pitch) * speed - sink;
      if (climbRate < 0) climbRate *= 1 - .3 * cushion;
      vy = ease(vy, climbRate * TRAVEL, .05);
      // The lower the plane, the gentler the sink.
      if (flare) vy = Math.max(vy, -(.045 + Math.max(0, p.y - 3) * .009));
      p.y = Math.min(350, p.y + vy);
    }
    }
    plane.rotation.set(pitch, yaw, bank);
    let hit = false;
    for (const [x, y, z, side] of probes) {
      if (broken[side]) continue;
      const q = probe.set(x, y, side >= 0 && plane.userData.jet ? z + (Math.abs(x) > 7 ? 3.4 : 1.6) : z).applyQuaternion(plane.quaternion).add(p);
      const m = side < 0 ? 1.2 : .4;
      const solid = blocks.some(b => q.y > b.y0 - m && q.y < b.y1 + m && Math.abs(q.x - b.x) < b.hx + m && Math.abs(q.z - b.z) < b.hz + m);
      if (side < 0) hit ||= solid;
      else if (solid || (!ground && terrain(q.x, q.z) > 0 && q.y < terrain(q.x, q.z))) {
        broken[side] = true;
        burst(q);
        breakWing(side);
        // Shove away from the broken side.
        p.addScaledVector(probe.set(side ? -1 : 1, 0, 0).applyQuaternion(plane.quaternion), 3);
        events.push('tear');
        setAuto(0);
        note = 'WING LOST';
        noteUntil = t + 5;
      }
    }
    let crash = hit ? "You hit a building." : p.y < 3.2 && inLake(p.x, p.z, -3) ? "You went into the lake." : p.y < 3.2 && inRiver(p.x, p.z, -3) ? "You went into the river." : p.y < terrain(p.x, p.z) + 3 ? "You flew into the mountains." : "";
    if ((broken[0] || broken[1]) && (ground || p.y <= 3)) crash ||= 'You lost a wing.';
    if (!ground && runway && p.y < 8 && p.y < before) p.y += (before - p.y) * .2 * clamp((8 - p.y) / 5, 0, 1);
    if (!ground && !broken[0] && !broken[1] && p.y <= 3 && vy <= 0) {
      const fall = (before - p.y) / (dt || 1);
      const strip = save.soft ? Math.abs(p.x - 420) < 30 && Math.abs(p.z) < 522 : runway;
      if (save.soft && strip) {
        if (!gear) {
          gear = true;
          $('gear').classList.add('on');
        }
        bank = 0;
        thr = 0;
      }
      crash = save.soft ? (strip ? '' : 'You missed the runway.') : !gear ? 'Gear was up.' : !runway ? 'You missed the runway.' : Math.abs(bank) > .38 ? 'Wing strike. Level the wings.' : pitch < -.26 || pitch > .42 ? 'Bad nose angle.' : fall > .7 ? 'You came down too hard.' : speed > 2.1 ? 'Far too fast.' : '';
      if (!save.soft && !crash && (fall > .3 || speed > 1.9 || Math.abs(bank) > .2)) {
        p.y = 3.8;
        vy = .12;
        pitch = .08;
        bank *= .4;
        speed *= .86;
        events.push('hard');
        note = 'Hard touchdown. Hold it steady.';
        noteUntil = t + 3;
      } else if (!crash) {
        ground = landed = true;
        p.y = 3;
        pitch = clamp(pitch, 0, .12);
        pitchVel = yawVel = 0;
        events.push('touch');
        note = 'Touchdown. Hold S to brake.';
        noteUntil = t + 3;
      }
    }
    if (crash) {
      retry = approach;
      boom = t + 2.8;
      explode(p);
      events.push('boom');
      speed = thr = 0;
      note = crash + " Respawning.";
      noteUntil = boom;
    }
    if (auto === 2 && landed && ground && speed < .1) {
      landed = false;
      setAuto(0);
    }
  }
  plane.rotation.set(pitch, yaw, bank);
}
