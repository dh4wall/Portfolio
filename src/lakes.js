export const lakes = [{ x: -300, z: 60, rx: 45, rz: 32 }, { x: -180, z: -240, rx: 38, rz: 30 }, { x: 180, z: 150, rx: 40, rz: 55 }, { x: 628, z: 30, rx: 55, rz: 140 }];
const wobble = a => 1 + .09 * Math.sin(3 * a + 1) + .05 * Math.sin(5 * a);
export const shore = (l, a, k = 1) => [l.x + Math.cos(a) * l.rx * wobble(a) * k, l.z + Math.sin(a) * l.rz * wobble(a) * k];
export const inLake = (x, z, pad = 0) => lakes.some(l => {
  const u = (x - l.x) / l.rx, v = (z - l.z) / l.rz, r = Math.hypot(u, v);
  return r < wobble(Math.atan2(v, u)) + pad / Math.min(l.rx, l.rz);
});
// The river runs north to south, so riverSpan(z) gives its west and east banks.
export const riverSpan = z => { const mid = 14 * Math.sin(z / 150); return [mid - 55, mid + 55]; };
export const inRiver = (x, z, pad = 0) => { const [a, b] = riverSpan(z); return Math.abs(z) < 900 && x > a - pad && x < b + pad; };
// z and deck height. All three sit on streets.
export const bridges = [[-390, 12], [-30, 24], [390, 12]];
export const overpass = { z: -600, from: 230, to: 610, height: 16 };
const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const deckY = (x, z) => {
  const { from, to, height } = overpass;
  if (Math.abs(z - overpass.z) < 8) return height * ease(from, from + 110, x) * (1 - ease(to - 110, to, x));
  const bridge = bridges.find(b => Math.abs(z - b[0]) < 8);
  if (!bridge) return 0;
  const [a, b] = riverSpan(bridge[0]), t = (x - a + 30) / (b - a + 60);
  return t > 0 && t < 1 ? bridge[1] * Math.sin(Math.PI * t) : 0;
};
export const keepOff = (x, z) => inRiver(x, z, 9) || inLake(x, z, 9) || (x > 308 && x < 480 && Math.abs(z) < 540);
