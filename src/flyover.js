import * as THREE from 'three';
import { scene } from './scene.js';
import { noise } from './materials.js';
import { instances, solid } from './batch.js';
import { route, samples, nearStreet } from './route.js';
import { keepOff } from './lakes.js';

// Horizontal side vector at each sample.
const sides = samples.map((_, i) => {
  const t = route.getTangentAt(i / 300);
  return new THREE.Vector2(-t.z, t.x).normalize();
});
function ribbon(left, right, lift, raise, material) {
  const at = [], uv = [], index = [];
  samples.forEach((p, i) => {
    const n = sides[i];
    for (const [side, y] of [[left, lift], [right, raise]]) {
      at.push(p.x + n.x * side, p.y + y, p.z + n.y * side);
      uv.push(side / 12, i / 3);
    }
    if (i < 300) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  material.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}
const paintwork = color => new THREE.MeshStandardMaterial({ color, roughness: .8 });
ribbon(-8, 8, .35, .35, new THREE.MeshStandardMaterial({ ...noise('asphalt'), roughness: .5 }));
ribbon(-8, 8, -.9, -.9, paintwork(0x6f737b)); // underside
for (const s of [-8, 8]) {
  ribbon(s, s, -.9, .35, paintwork(0x8a8e96)); // deck edge
  ribbon(s, s, 1.25, 1.55, paintwork(0xb8bec8)); // guardrail
}
for (const s of [-7.2, 0, 7.2]) ribbon(s - .15, s + .15, .41, .41, paintwork(s ? 0xe8e8e0 : 0xf2b430));

const posts = [], piers = [], lamps = [];
samples.forEach((p, i) => {
  const n = sides[i];
  if (i % 2 === 0) for (const s of [-8, 8]) posts.push([p.x + n.x * s, p.y + .85, p.z + n.y * s, .22, 1.2, .22]);
  if (i % 9 === 0 && p.y > 4) lamps.push([p.x + n.x * 8, p.y + 3, p.z + n.y * 8, .5, .5, .5]);
  // Piers about every 30 m, never on a road, river or lake.
  if (i % 9 === 4 && p.y > 4 && !keepOff(p.x, p.z) && !nearStreet(p.x, p.z, 4)) {
    const h = p.y - .9;
    piers.push([p.x, h / 2, p.z, 2.6, h, 2.6]);
    solid(p.x, p.z, 1.3, 1.3, h);
  }
  if (i % 2 === 0) solid(p.x, p.z, 7, 7, p.y + 1.5, Math.max(0, p.y - 1));
});
const unit = new THREE.BoxGeometry();
instances(unit, paintwork(0x8a8e96), posts);
instances(unit, paintwork(0x6f737b), piers);
instances(unit, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.2) }), lamps, false, false);
