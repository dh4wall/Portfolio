import * as THREE from 'three';
import { $ } from './config.js';
import { scene } from './scene.js';
import { instances } from './batch.js';
import { spots } from './ringdata.js';
import { save, persist } from './store.js';
import { burst } from './ambient.js';

export const rings = spots.map(([x, y, z, points]) => ({ x, y, z, points, until: 0 }));
const mesh = instances(new THREE.TorusGeometry(14, 1.1, 8, 32), new THREE.MeshBasicMaterial(), rings.map(r => [r.x, r.y, r.z, 1, 1, 1, r.points > 100 ? 0x40e0ff : 0xffcf33]), false, false);
mesh.material.color.setScalar(1.7);
mesh.frustumCulled = false;
mesh.userData.reflect = true;
const face = new THREE.Object3D();
let clock = 0, hide = 0;
export const nearestRing = (p, safe) => rings.filter(r => r.until <= clock && (!safe || r.y >= 80)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];

export function updateRings(p, t, live) {
  clock = t;
  rings.forEach((r, i) => {
    if (live && r.until <= t && Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z) < 16) {
      r.until = t + 35;
      save.points += r.points;
      persist();
      burst(p);
      $('pts').textContent = `+${r.points} pts`;
      $('pts').hidden = false;
      clearTimeout(hide);
      hide = setTimeout(() => { $('pts').hidden = true; }, 1600);
      live(r);
    }
    face.position.set(r.x, r.y, r.z);
    face.lookAt(p.x, r.y, p.z);
    face.scale.setScalar(r.until <= t ? 1 : 0);
    face.updateMatrix();
    mesh.setMatrixAt(i, face.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}
