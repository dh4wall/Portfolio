import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene } from './scene.js';
import { mat } from './materials.js';

const dummy = new THREE.Object3D();
const color = new THREE.Color();

export function setAt(mesh, i, x, y, z, sx = 1, sy = sx, sz = sx, yaw = 0) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, yaw, 0);
  dummy.scale.set(sx, sy, sz);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

export function instances(geometry, material, items, cast = true, receive = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  items.forEach(([x, y, z, sx, sy, sz, c], i) => {
    setAt(mesh, i, x, y, z, sx, sy, sz, items[i].yaw);
    if (c !== undefined) mesh.setColorAt(i, color.set(c));
  });
  mesh.userData.items = items;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

export function tinted(geometry, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
  color.set(c);
  const data = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < data.length; i += 3) color.toArray(data, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geometry;
}

export function merged(parts, parent = scene, material = mat('tinted', { vertexColors: true })) {
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export const boxes = [], blocks = [], parts = [], glows = [], beacons = [];
export const neons = [];
export const lit = (w, h, d, c, x, y, z) => neons.push([x, y, z, w, h, d, c]);
export const block = (w, h, d, c, x, y, z) => boxes.push([x, y, z, w, h, d, c]);
export const solid = (x, z, hx, hz, y1, y0 = 0) => blocks.push({ x, z, hx, hz, y0, y1 });
export const flats = [];
export const flat = (x, y, z, w, d) => flats.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z));

export function tiled(list, material, scale) {
  const mesh = merged(list.map(([x, y, z, sx, sy, sz]) => {
    const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / scale, p.getZ(i) / scale);
    return g;
  }), scene, material);
  mesh.castShadow = false;
  return mesh;
}
