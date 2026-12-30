import * as THREE from 'three';
// Scales to `height` (capped by `footprint`), centres on x/z and seats the bottom at y = 0.
export function fit(model, height, footprint = Infinity) {
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const scale = Math.min(height / size.y, footprint / Math.max(size.x, size.z));
  const inner = new THREE.Group().add(model), holder = new THREE.Group().add(inner);
  inner.scale.setScalar(scale);
  inner.position.set(-mid.x, -box.min.y, -mid.z).multiplyScalar(scale);
  holder.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.layers.set(1); } });
  holder.userData.size = size.multiplyScalar(scale);
  return holder;
}
