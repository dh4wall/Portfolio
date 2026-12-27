import * as THREE from 'three';
import { $ } from './config.js';
export const renderer = new THREE.WebGLRenderer({ canvas: $('world'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.info.autoReset = false;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(65, 1, 1, 4500);
scene.add(new THREE.HemisphereLight(0x4d6fae, 0x30352c, .62));
export const sun = new THREE.DirectionalLight(0xa6c2ff, 1.65);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -250, right: 250, top: 250, bottom: -250, near: 1, far: 1200 });
sun.shadow.bias = -.0005;
sun.shadow.normalBias = .05;
scene.add(sun, sun.target);

const elevation = 28, azimuth = 135;
export const dir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth));
const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
const up = dir.clone().cross(right);
const flat = new THREE.Vector3();
const snap = v => Math.round(v * sun.shadow.mapSize.x / 500) * 500 / sun.shadow.mapSize.x;
export function followSun(p) {
  flat.set(p.x, 0, p.z);
  sun.target.position.copy(right).multiplyScalar(snap(flat.dot(right)))
    .addScaledVector(up, snap(flat.dot(up)))
    .addScaledVector(dir, flat.dot(dir));
  sun.position.copy(sun.target.position).addScaledVector(dir, 500);
}

