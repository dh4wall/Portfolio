import * as THREE from 'three';
import { scene } from './scene.js';
import { lots } from './city.js';

function nightWindows(material) {
  material.envMapIntensity = 1.4;
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vAt;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 vAt;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 face=normalize(cross(dFdx(vAt),dFdy(vAt)));
      vec3 cell=floor(vec3(vAt.x/3.,vAt.y/3.2,vAt.z/3.));
      float pick=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
      float pane=1.-smoothstep(.04,.16,dot(diffuseColor.rgb,vec3(.299,.587,.114)));
      totalEmissiveRadiance+=mix(vec3(1.,.66,.34),vec3(.62,.8,1.),step(.9,pick))*pane*step(.72,pick)*(1.-step(.5,abs(face.y)))*.9;`);
  };
}

export function useCity(city) {
  city.updateMatrixWorld(true);
  const models = city.children.filter(node => node.name.startsWith('building')).map(node => {
    const box = new THREE.Box3().setFromObject(node);
    const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
    const fit = new THREE.Matrix4().makeScale(1 / size.x, 1 / size.y, 1 / size.z)
      .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z));
    const parts = [];
    node.traverse(o => {
      if (o.isMesh) parts.push([o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(fit), o.material]);
    });
    return { parts, tall: size.y / Math.max(size.x, size.z), list: [] };
  });
  if (!models.length) return;
  [...lots.values()].forEach((lot, i) => {
    const tall = lot.h / Math.max(lot.w, lot.d);
    const close = [...models].sort((a, b) => Math.abs(a.tall - tall) - Math.abs(b.tall - tall));
    const model = close[i % Math.min(3, close.length)];
    const floors = Math.max(1, Math.round(tall / model.tall));
    for (let k = 0; k < floors; k++) {
      const slim = 1 - k * .12;
      model.list.push([{ x: lot.x, z: lot.z, yaw: lot.yaw, w: lot.w * slim, d: lot.d * slim, h: lot.h / floors, y: lot.h / floors * k }, i % 4]);
    }
  });
  const dummy = new THREE.Object3D();
  new Set(models.flatMap(m => m.parts.map(p => p[1]))).forEach(nightWindows);
  for (const { parts, list } of models) for (const [geometry, material] of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(([{ x, z, w, d, h, y, yaw = 0 }, turn], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.y = turn * Math.PI / 2 + yaw;
      dummy.scale.set(turn % 2 ? d : w, h, turn % 2 ? w : d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
  const gone = new THREE.Matrix4().makeScale(0, 0, 0);
  scene.traverse(o => {
    if (o.userData.procedural) o.visible = false;
    if (!o.userData.items) return;
    o.userData.items.forEach((item, i) => { if (item.tower) o.setMatrixAt(i, gone); });
    o.instanceMatrix.needsUpdate = true;
  });
}
