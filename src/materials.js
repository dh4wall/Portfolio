import * as THREE from 'three';
export function paint(size, draw, repeat = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const S = 512;
function lattice(n) {
  const v = Float32Array.from({ length: n * n }, Math.random);
  return (x, y) => {
    const fx = x * n / S, fy = y * n / S, i = fx | 0, j = fy | 0;
    const u = (fx - i) ** 2 * (3 - 2 * (fx - i)), w = (fy - j) ** 2 * (3 - 2 * (fy - j));
    const at = (a, b) => v[(b % n) * n + (a % n)];
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * u, low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
    return top + (low - top) * w;
  };
}
// Seamless layered maps: "asphalt", "grass", "concrete" or "grain".
export function noise(kind) {
  const base = { asphalt: [82, 90, 108], runway: [118, 124, 134], rock: [232, 232, 232], grass: [58, 92, 52], concrete: [148, 152, 160], grain: [220, 220, 220] }[kind];
  const [big, mid, fine] = [4, 24, 192].map(lattice);
  const marks = Array.from({ length: kind === 'asphalt' || kind === 'runway' ? 34 : 0 }, (_, i) => ({ x: Math.random() * S, y: Math.random() * S, r: 8 + Math.random() * 30, i, walk: Array.from({ length: 9 }, () => [Math.random() * 30 - 12, Math.random() * 30 - 15]) }));
  const layer = height => paint(S, g => {
    const image = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let shade = (fine(x, y) - .5) * .35 + (mid(x, y) - .5) * .18;
      if (!height) shade += (big(x, y) - .5) * (kind === 'grass' ? .5 : .2);
      if (!height && kind === 'grass') shade += (x >> 6) % 2 ? .08 : -.07;
      if (kind === 'concrete') shade += x % 128 < 3 || y % 128 < 3 ? -.35 : (((x >> 7) * 7 + (y >> 7) * 13) % 5 - 2) * .025;
      if (kind === 'rock') shade += Math.sin(y * Math.PI / 32 + mid(x, y) * 7) * .12 + (fine(x, y) - .5) * .3;
      const at = (y * S + x) * 4;
      for (let c = 0; c < 3; c++) image.data[at + c] = (height ? 215 : base[c]) * (1 + shade);
      image.data[at + 3] = 255;
    }
    g.putImageData(image, 0, 0);
    for (const m of marks) for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      let x = m.x + dx, y = m.y + dy;
      if (m.i < 8) {
        g.fillStyle = height ? '#ffffff30' : '#05060a30';
        g.beginPath(); g.ellipse(x, y, m.r, m.r * .6, m.i, 0, 7); g.fill();
      } else if (m.i < 12) {
        g.fillStyle = height ? '#00000018' : '#00000038';
        g.fillRect(x, y, m.r * 3, m.r * 2);
      } else {
        g.strokeStyle = height ? '#000000aa' : '#0d0e1299';
        g.beginPath(); g.moveTo(x, y);
        for (const [a, b] of m.walk) g.lineTo(x += a, y += b);
        g.stroke();
      }
    }
  });
  const map = layer(false), rough = layer(true);
  rough.colorSpace = THREE.NoColorSpace;
  return { map, roughnessMap: rough, bumpMap: rough, bumpScale: .6, roughness: 1 };
}
const cache = new Map();
export function mat(key, options = {}, Type = THREE.MeshStandardMaterial) {
  if (!cache.has(key)) cache.set(key, new Type({ roughness: .75, metalness: .15, ...options }));
  return cache.get(key);
}
