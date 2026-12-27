import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ASSET_VERSION, OPTIONAL_ASSETS } from './config.js';
import { renderer } from './scene.js';
import { surfaces } from './world.js';
import { useModel } from './plane.js';

export const manager = new THREE.LoadingManager();
const base = import.meta.env.BASE_URL;

async function optional(path, use) {
  const url = `${base}${path}?v=${ASSET_VERSION}`;
  manager.itemStart(url);
  try {
    if (!OPTIONAL_ASSETS.includes(path)) return;
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    const type = response.headers.get('content-type') || '';
    if (response.ok && !type.includes('text/html')) await use(await response.blob());
  } catch (error) {
    console.warn('Using fallback for', path, error);
  } finally {
    manager.itemEnd(url);
  }
}

export function loadAssets() {
  const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const jobs = [];
  jobs.push(optional('models/plane.glb', async blob => {
    const model = await gltf.parseAsync(await blob.arrayBuffer(), `${base}models/`);
    useModel(model.scene);
  }));
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const slots = { albedo: 'map', roughness: 'roughnessMap', normal: 'normalMap' };
  for (const [name, materials] of Object.entries(surfaces)) {
    for (const [kind, slot] of Object.entries(slots)) {
      jobs.push(optional(`textures/${name}_${kind}.webp`, async blob => {
        const image = new Image();
        image.src = URL.createObjectURL(blob);
        await image.decode();
        URL.revokeObjectURL(image.src);
        const texture = new THREE.Texture(image);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = anisotropy;
        if (kind === 'albedo') texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        materials.forEach(m => {
          m[slot] = texture;
          if (kind === 'albedo') m.color.set(0xffffff);
          if (kind === 'roughness') m.roughness = 1;
          m.needsUpdate = true;
        });
      }));
    }
  }
  return Promise.all(jobs);
}
