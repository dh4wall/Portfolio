import * as THREE from 'three';
import { $, clamp } from './config.js';
import { camera, scene } from './scene.js';
import { merged, tinted } from './batch.js';
import { plane } from './plane.js';
import { terrain } from './world.js';

const views = ['chase', 'cockpit', 'tower'];
export let view = 0;
let camYaw = 0, camPitch = 0, zoom = 34, drag = null;
export function nextView() {
  view = (view + 1) % views.length;
  camYaw = camPitch = 0;
  $("cam").textContent = "Camera: " + views[view];
}
const screen3d = $("world");
screen3d.style.touchAction = "none";
screen3d.oncontextmenu = e => e.preventDefault();
screen3d.onpointerdown = e => {
  if (e.button === 2) return nextView();
  screen3d.setPointerCapture(e.pointerId);
  drag = [e.clientX, e.clientY];
};
screen3d.onpointermove = e => {
  if (!drag) return;
  camYaw -= (e.clientX - drag[0]) * .006;
  camPitch = Math.max(-.2, Math.min(1.2, camPitch + (e.clientY - drag[1]) * .005));
  drag = [e.clientX, e.clientY];
};
screen3d.onpointerup = screen3d.onpointercancel = () => drag = null;
screen3d.ondblclick = () => { camYaw = camPitch = 0; zoom = 34; };
screen3d.addEventListener("wheel", e => { e.preventDefault(); zoom = Math.max(16, Math.min(110, zoom + e.deltaY * .05)); }, { passive: false });

const camQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2), spin = new THREE.Quaternion(), q = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const offset = new THREE.Vector3(-33, 9, 0), velocity = new THREE.Vector3(), goal = new THREE.Vector3(), pull = new THREE.Vector3();
let lastSpeed = 0, surge = 0, rumble = 0, clock = 0;
const stiffness = 55, damping = 2 * Math.sqrt(stiffness);

const level = new THREE.Quaternion(), tilt = new THREE.Euler(0, 0, 0, 'YXZ'), top = new THREE.Vector3();
// Cockpit frame, drawn around the pilot's eye and shown only in first person.
const EYE = new THREE.Vector3(0, 1.08, -1.65);
const cockpit = new THREE.Group();
scene.add(cockpit);
const slab = (w, h, d, c, x, y, z, rz = 0) => tinted(new THREE.BoxGeometry(w, h, d), c, x, y, z, 0, 0, rz);
merged([
  slab(3.4, .5, .4, 0x0b0d12, 0, -.95, -1.5),
  slab(3.4, .025, .42, 0x2a3242, 0, -.69, -1.5),
  slab(1.3, .12, 1.7, 0x1c222e, 0, -1.5, -2.6),
  slab(2.1, .07, .08, 0x10131a, 0, .97, -1.7),
  ...[-1, 1].map(s => slab(.07, 1.75, .08, 0x10131a, s * 1.15, .13, -1.6, s * .24)),
  ...[-.45, 0, .45].map(x => tinted(new THREE.TorusGeometry(.095, .008, 4, 20, Math.PI), 0x2f9fb0, x, -.86, -1.29)),
  ...[-.45, 0, .45].map((x, i) => slab(.012, .075, .01, 0xc9a23a, x, -.83, -1.29, i - 1))
], cockpit, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })).castShadow = false;
const blur = new THREE.Mesh(new THREE.RingGeometry(.15, 1.15, 32), new THREE.MeshBasicMaterial({ color: 0x8894b0, transparent: true, opacity: .07, depthWrite: false, side: THREE.DoubleSide }));
const blade = new THREE.Mesh(new THREE.PlaneGeometry(2.3, .09), blur.material);
blur.position.set(0, -.95, -3.8);
blur.add(blade);
cockpit.add(blur);

export function follow(p, attitude, delta, speed, rolling, engine) {
  if (delta > 0) {
    const accel = clamp((speed - lastSpeed) / delta, -.4, .4);
    surge += (accel * 14 - surge) * (1 - Math.exp(-2.5 * delta));
    rumble += ((rolling ? Math.min(1, speed / 1.5) : 0) - rumble) * (1 - Math.exp(-(rolling ? 4 : 14) * delta));
    clock += delta;
  }
  lastSpeed = speed;
  level.copy(attitude);
  if (top.set(0, 1, 0).applyQuaternion(attitude).y > .5) {
    tilt.setFromQuaternion(attitude);
    tilt.z *= .2;
    level.setFromEuler(tilt);
  }
  camQ.slerp(level, 1 - Math.exp(-4.3 * delta));
  if (view === 0) {
    q.copy(camQ).multiply(spin.setFromEuler(euler.set(-.22 - camPitch, camYaw, 0)));
    goal.set(0, 0, zoom + surge).applyQuaternion(q);
    const n = Math.ceil(delta * 120), h = delta / n;
    for (let i = 0; i < n; i++) {
      pull.copy(goal).sub(offset).multiplyScalar(stiffness).addScaledVector(velocity, -damping);
      velocity.addScaledVector(pull, h);
      offset.addScaledVector(velocity, h);
    }
    camera.position.copy(p).add(offset);
    camera.position.y = Math.max(2, camera.position.y, terrain(camera.position.x, camera.position.z) + 4);
    camera.up.set(0, 1, 0).applyQuaternion(q);
    camera.lookAt(p.x, p.y + 2, p.z);
  } else if (view === 1) {
    camera.quaternion.copy(attitude).multiply(spin.setFromEuler(euler.set(-camPitch * .6, camYaw, 0)));
    camera.position.set(0, plane.userData.jet ? .95 : 1.08, plane.userData.jet ? -2 : -1.65).applyQuaternion(attitude).add(p);
    cockpit.position.copy(camera.position);
    cockpit.quaternion.copy(attitude);
    blur.visible = engine && !plane.userData.jet;
    blade.rotation.z = clock * 47;
  } else {
    camera.position.set(70, 45, 0);
    camera.up.set(0, 1, 0);
    camera.lookAt(p);
  }
  cockpit.visible = view === 1;
  if (view !== 2) camera.position.y += (Math.sin(clock * 71) + Math.sin(clock * 43) * .6) * (view ? .015 : .05) * rumble;
  // The frame sits close to the eye, so first person needs a nearer clip plane.
  camera.userData.near ??= camera.near;
  const near = view === 1 ? Math.min(.5, camera.userData.near) : camera.userData.near;
  if (camera.near !== near) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  const fov = view === 2 ? clamp(zoom * 1.2, 18, 90) : 65 + clamp((speed - 1.4) * 8, 0, 9);
  if (Math.abs(camera.fov - fov) > .01) {
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * delta));
    camera.updateProjectionMatrix();
  }
}
