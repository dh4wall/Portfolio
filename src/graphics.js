import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { $ } from './config.js';
import { renderer, scene, camera, sun } from './scene.js';
import { fogFor, cloudUniforms } from './atmosphere.js';
import { setWater } from './terrain.js';
import { setDensity } from './ambient.js';

export const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: /^((?!chrome|android).)*safari/i.test(navigator.userAgent) ? 0 : 4 }));
composer.addPass(new RenderPass(scene, camera));
export const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .24, .3, .92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const coarse = matchMedia('(pointer: coarse)').matches;
let choice = 'auto', level = coarse ? 'low' : 'high', frames = 0, span = 0, slow = 0;

export function resize() {
  const h = $('world').clientHeight;
  const ratio = Math.min(devicePixelRatio, level === 'high' ? 2 : 1);
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, h, false);
  composer.setPixelRatio(ratio);
  composer.setSize(innerWidth, h);
  camera.aspect = innerWidth / h;
  camera.updateProjectionMatrix();
}

function apply(next) {
  level = next;
  const size = level === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(size, size);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  cloudUniforms.cover.value = level === 'high' ? .5 : .35;
  fogFor(level === 'high');
  setWater(level === 'high');
  setDensity(level === 'high');
  resize();
}

$('quality').onchange = e => {
  choice = e.target.value;
  slow = frames = span = 0;
  apply(choice === 'auto' ? (coarse ? 'low' : 'high') : choice);
  e.target.blur();
};
apply(level);

export function monitor(seconds, playing) {
  if (choice !== 'auto' || level === 'low' || !playing) {
    slow = frames = span = 0;
    return;
  }
  frames++;
  span += seconds;
  if (span < .5) return;
  slow = frames / span < 30 ? slow + span : 0;
  frames = span = 0;
  if (slow >= 2) {
    apply('low');
    $('toast').hidden = false;
    setTimeout(() => { $('toast').hidden = true; }, 3500);
  }
}

export function draw() {
  renderer.info.reset();
  if (level === 'high') composer.render();
  else renderer.render(scene, camera);
}
