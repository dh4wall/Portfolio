import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderer, scene, sun } from './scene.js';
import { composer, bloom } from './graphics.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { roads } from './world.js';
import { glows } from './batch.js';
import { ME, OPTIONAL_ASSETS } from './config.js';

const pmrem = new THREE.PMREMGenerator(renderer);
const sky = new THREE.Scene();
sky.add(new THREE.Mesh(new THREE.SphereGeometry(50), new THREE.ShaderMaterial({
  side: THREE.BackSide,
  vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 p;void main(){float h=normalize(p).y;vec3 c=mix(vec3(.28,.14,.2),vec3(.01,.025,.09),smoothstep(0.,.5,h));gl_FragColor=vec4(h<0.?vec3(.015,.015,.02):c,1.);}'
})));
scene.environment = pmrem.fromScene(sky).texture;
scene.environmentIntensity = .6;
if (OPTIONAL_ASSETS.includes('textures/sky.hdr')) new HDRLoader().load(`${import.meta.env.BASE_URL}textures/sky.hdr`, t => {
  scene.environment = pmrem.fromEquirectangular(t).texture;
  t.dispose();
});

const flats = roads.map(([x, , z, w, , d]) => new THREE.PlaneGeometry(w, d).translate(x, -z, 0));
const wet = new Reflector(mergeGeometries(flats), {
  textureWidth: 768,
  textureHeight: 432,
  multisample: 0,
  shader: {
    name: 'WetRoad',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: 'uniform mat4 textureMatrix;varying vec4 v;varying vec3 w;void main(){v=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;varying vec4 v;varying vec3 w;
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
      #define H(o) fract(sin(dot(i+o,vec2(127.1,311.7)))*43758.5453)
      return mix(mix(H(vec2(0,0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y);}
      void main(){float puddle=smoothstep(.4,.7,n(w.xz*.09));
      vec4 q=v;q.xy+=(vec2(n(w.xz*1.7),n(w.zx*1.9))-.5)*.012*q.w;
      float fresnel=pow(1.-abs(normalize(cameraPosition-w).y),3.);
      gl_FragColor=vec4(texture2DProj(tDiffuse,q).rgb,(.08+.6*puddle)*(.35+.65*fresnel));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  }
});
wet.rotation.x = -Math.PI / 2;
wet.position.y = .305;
wet.material.transparent = true;
wet.material.depthWrite = false;
const mirror = wet.onBeforeRender;
wet.onBeforeRender = (r, s, c) => {
  const render = r.render;
  r.render = (target, view) => {
    view.layers.enableAll();
    render.call(r, target, view);
  };
  mirror.call(wet, r, s, c);
  r.render = render;
};
scene.add(wet);

const beamMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  uniforms: { time: { value: 0 } },
  vertexShader: 'varying vec3 n,e,p;varying float h;void main(){h=uv.y;p=(modelMatrix*vec4(position,1.)).xyz;n=normalize(mat3(modelMatrix)*normal);e=cameraPosition-p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
  fragmentShader: 'uniform float time;varying vec3 n,e,p;varying float h;void main(){float soft=pow(abs(dot(normalize(n),normalize(e))),2.5);float dust=.8+.2*sin(p.y*.35-time*2.+sin(p.x*.2));gl_FragColor=vec4(.45,.62,1.,soft*h*h*dust*.22);}'
});
const cone = new THREE.ConeGeometry(22, 260, 32, 1, true).translate(0, -130, 0).rotateX(Math.PI);
const beams = ME.stages.map(s => {
  const beam = new THREE.Mesh(cone, beamMaterial);
  beam.position.set(s.at[0], 30, s.at[1]);
  scene.add(beam);
  return beam;
});

const part = (w, h, d, hex, x, y, z) => {
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * .35).translate(x, y, z);
  const c = new THREE.Color(hex);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c.toArray()).flat(), 3));
  return g;
};
const lanes = [-180, 120, -300, 180, -420, 240];
const fleet = (geometry, material) => {
  const mesh = new THREE.InstancedMesh(geometry, material, lanes.length);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
};
const body = fleet(mergeGeometries([
  part(2.8, 1, 6.8, 0x10131a, 0, 1.2, 0),
  part(2.85, .9, 2.4, 0xdfe4ee, 0, 1.3, .2),
  part(2.4, .8, 3, 0x1b2735, 0, 2.1, .3),
  part(2.5, .15, 2.3, 0xdfe4ee, 0, 2.55, .4),
  ...[-1.35, 1.35].flatMap(x => [-2.2, 2.2].map(z => part(.35, .9, 1.2, 0x050506, x, .75, z)))
]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, metalness: .6 }));
const lamp = (hex, w, x, z, y) => fleet(new THREE.BoxGeometry(w, .35, .3).translate(x, y, z), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(5) }));
const red = lamp(0xff1020, .9, -.6, .3, 2.85), blue = lamp(0x1040ff, .9, .6, .3, 2.85);
const extras = [-.85, .85].flatMap(x => [lamp(0xfff0d0, .55, x, -3.45, 1.3), lamp(0x801008, .55, x, 3.45, 1.3)]);
const flashes = [0xff1020, 0x1040ff].map(hex => {
  const light = new THREE.PointLight(hex, 0, 60, 1.5);
  scene.add(light);
  return light;
});
const cops = lanes.map((x, i) => ({ x, z: i * 190 - 500, way: i % 2 ? 1 : -1 }));
const dummy = new THREE.Object3D();

const searchlights = cops.map(() => {
  const beam = new THREE.Mesh(cone, beamMaterial);
  beam.scale.set(.25, .3, .25);
  scene.add(beam);
  return beam;
});
const landing = new THREE.Mesh(new THREE.ConeGeometry(14, 90, 32, 1, true).translate(0, -45, 0).rotateX(Math.PI / 2 - .12), beamMaterial);
scene.add(landing);

const dot = document.createElement('canvas');
dot.width = dot.height = 64;
const ink = dot.getContext('2d');
const glow = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
glow.addColorStop(0, '#fff8');
glow.addColorStop(.25, '#fff3');
glow.addColorStop(1, '#fff0');
ink.fillStyle = glow;
ink.fillRect(0, 0, 64, 64);
const halos = new THREE.Points(
  new THREE.BufferGeometry().setFromPoints(glows.filter(g => g[6] === 0xffc878).map(([x, y, z]) => new THREE.Vector3(x, y, z))),
  new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), color: 0xffc878, size: 9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
);
scene.add(halos);

const models = [];
export function useCop(model) {
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  cops.forEach(() => {
    const holder = new THREE.Group(), car = model.clone();
    car.scale.multiplyScalar(6.8 / Math.max(size.x, size.z));
    if (size.x > size.z) car.rotation.y += Math.PI / 2;
    holder.add(car);
    scene.add(holder);
    models.push(holder);
  });
  body.visible = false;
}

const blur = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;uniform float amount;varying vec2 u;void main(){vec2 d=(u-.5)*amount*dot(u-.5,u-.5);vec4 c=vec4(0.);for(int i=0;i<8;i++)c+=texture2D(tDiffuse,u-d*float(i)/8.);gl_FragColor=c/8.;}'
});
composer.insertPass(blur, composer.passes.length - 1);
Object.assign(bloom, { strength: .4, radius: .45, threshold: .86 });

const panel = document.createElement('details');
panel.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:20;background:#000a;color:#fff;padding:6px 10px;border-radius:6px;font:12px system-ui';
panel.innerHTML = '<summary>FPS</summary>';
const on = {};
for (const name of ['Wet reflections', 'Volumetric lights', 'Motion blur', 'Bloom', 'Shadows']) {
  const label = document.createElement('label');
  label.style.display = 'block';
  label.innerHTML = `<input type="checkbox" checked> ${name}`;
  on[name] = label.firstChild;
  panel.append(label);
}
document.body.append(panel);

let frames = 0, since = performance.now();
export function cinematic(craft, speed, time, delta, gear) {
  const plane = craft.position;
  landing.position.copy(plane);
  landing.quaternion.copy(craft.quaternion);
  cops.forEach((c, i) => {
    const chasing = plane.y < 80 && Math.abs(plane.x - c.x) < 150;
    if (chasing && Math.abs(plane.z - c.z) > 20) c.way = Math.sign(plane.z - c.z);
    c.z += c.way * (chasing ? 34 : 14) * delta;
    if (Math.abs(c.z) > 610) c.way = -Math.sign(c.z);
    dummy.position.set(c.x - c.way * 2.4, 0, c.z);
    dummy.rotation.y = c.way > 0 ? Math.PI : 0;
    dummy.updateMatrix();
    models[i]?.position.copy(dummy.position);
    models[i]?.rotation.copy(dummy.rotation);
    searchlights[i].position.set(dummy.position.x, 3, c.z);
    searchlights[i].rotation.set(Math.sin(time * 1.3 + i) * .5, 0, Math.cos(time + i) * .5);
    const flash = Math.floor(time * 6 + i) % 2;
    for (const mesh of [body, ...extras]) mesh.setMatrixAt(i, dummy.matrix);
    (flash ? red : blue).setMatrixAt(i, dummy.matrix);
    dummy.matrix.makeScale(0, 0, 0);
    (flash ? blue : red).setMatrixAt(i, dummy.matrix);
  });
  for (const mesh of [body, red, blue, ...extras]) mesh.instanceMatrix.needsUpdate = true;
  const near = cops.reduce((a, b) => Math.hypot(a.x - plane.x, a.z - plane.z) < Math.hypot(b.x - plane.x, b.z - plane.z) ? a : b);
  flashes.forEach((light, i) => {
    light.position.set(near.x + (i ? 2 : -2), 5, near.z);
    light.intensity = Math.floor(time * 6) % 2 === i ? 90 : 0;
  });
  beams.forEach((b, i) => b.rotation.set(Math.sin(time * .3 + i) * .35, 0, Math.cos(time * .23 + i * 2) * .35));
  beamMaterial.uniforms.time.value = time;
  wet.visible = on['Wet reflections'].checked;
  beams.forEach(b => { b.visible = on['Volumetric lights'].checked; });
  const volumetric = on['Volumetric lights'].checked;
  for (const mesh of [...searchlights, halos]) mesh.visible = volumetric;
  landing.visible = volumetric && gear && craft.visible;
  bloom.enabled = on.Bloom.checked;
  sun.castShadow = on.Shadows.checked;
  blur.enabled = on['Motion blur'].checked;
  blur.uniforms.amount.value = Math.min(.035, Math.max(0, Math.abs(speed) - 3) * .02);
  frames++;
  const now = performance.now();
  if (now - since > 500) {
    panel.firstChild.textContent = `${Math.round(frames * 1000 / (now - since))} FPS`;
    frames = 0;
    since = now;
  }
}
