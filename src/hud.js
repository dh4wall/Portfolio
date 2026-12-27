import { save } from './store.js';
import { $, clamp } from './config.js';

const canvas = $('hud'), g = canvas.getContext('2d');
const radar = $('map').getContext('2d');
let shown = true;

export function toggleHud() {
  shown = !shown;
  canvas.hidden = $('map').hidden = $('goal').hidden = !shown;
  $('hudbtn').classList.toggle('on', shown);
}

function line(x1, y1, x2, y2) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}
function panel(x, y, w, h) {
  g.fillStyle = '#08142066';
  g.beginPath();
  g.roundRect(x, y, w, h, 8);
  g.fill();
  g.fillStyle = '#e8f6ff';
}
function tape(x, value, label, step, height, middle, mirror) {
  const w = 58, top = middle - height / 2;
  panel(x, top, w, height);
  g.save();
  g.beginPath();
  g.rect(x, top, w, height);
  g.clip();
  const spacing = 24, edge = mirror ? x : x + w;
  for (let v = Math.floor(value / step - 6) * step; v < value + step * 6; v += step) {
    if (v < 0) continue;
    const y = middle + (value - v) / step * spacing;
    line(edge, y, edge + (mirror ? 8 : -8), y);
    g.fillText(v, x + w / 2, y);
  }
  g.restore();
  g.fillStyle = '#081420ee';
  g.fillRect(x - 2, middle - 12, w + 4, 24);
  g.strokeRect(x - 2, middle - 12, w + 4, 24);
  g.fillStyle = '#7ee8ff';
  g.fillText(Math.round(value), x + w / 2, middle);
  g.fillText(label, x + w / 2, top - 10);
}

export function drawHud({ speed, altitude, yaw, pitch, bank, cockpit, fov }) {
  if (!shown) return;
  const ratio = Math.min(devicePixelRatio, 2), w = innerWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const s = clamp(Math.min(w, h) / 650, .7, 1.15);
  g.setTransform(ratio * s, 0, 0, ratio * s, 0, 0);
  const W = w / s, H = h / s;
  g.clearRect(0, 0, W, H);
  g.font = '600 12px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = '#bfe9ff';
  g.lineWidth = 1.2;

  const middle = H * .5, height = Math.min(230, H * .38);
  tape(10, speed, 'KT', 10, height, middle, false);
  tape(W - 68, altitude, 'ALT', 10, height, middle, true);

  const heading = ((-yaw * 180 / Math.PI) % 360 + 360) % 360;
  const width = Math.min(340, W * .6), x = W / 2 - width / 2, y = 112 / s;
  panel(x, y, width, 30);
  g.save();
  g.beginPath();
  g.rect(x, y, width, 30);
  g.clip();
  for (let d = Math.floor(heading / 15) * 15 - 120; d <= heading + 120; d += 15) {
    const at = W / 2 + (d - heading) * 2.4, deg = (d + 360) % 360;
    line(at, y, at, y + 6);
    g.fillText(deg % 90 ? deg : 'NESW'[deg / 90], at, y + 18);
  }
  g.restore();
  g.strokeStyle = '#ffcf33';
  line(W / 2, y - 4, W / 2, y + 8);
}

export function drawRadar(p, yaw, marks, rings, target, time) {
  const m = radar;
  m.clearRect(0, 0, 260, 260);
  m.save();
  m.translate(130, 130);
  m.strokeStyle = '#7ee8ff55';
  m.lineWidth = 2;
  for (const r of [42, 84, 122]) {
    m.beginPath();
    m.arc(0, 0, r, 0, 7);
    m.stroke();
  }
  m.rotate(yaw);
  m.fillStyle = '#fff';
  m.font = 'bold 22px system-ui';
  m.textAlign = 'center';
  m.fillText('N', 0, -102);
  m.fillStyle = '#ffffff44';
  m.fillRect((420 - p.x) * .2 - 4, (-520 - p.z) * .2, 8, 208);
  const dot = (at, r, fill, ring) => {
    const x = (at.x - p.x) * .2, y = (at.z - p.z) * .2, k = Math.min(1, 112 / (Math.hypot(x, y) || 1));
    m.beginPath();
    m.arc(x * k, y * k, r, 0, 7);
    m.fillStyle = m.strokeStyle = fill;
    if (ring) m.stroke(); else m.fill();
  };
  marks.forEach((mark, i) => dot(mark, 7, '#' + mark.color.toString(16).padStart(6, '0'), !save.unlocked.includes(i)));
  for (const r of rings) if (r !== target && r.until <= time) dot(r, 4, '#ffcf33');
  if (target) dot(target, 9, '#ffe680');
  m.restore();
  m.fillStyle = '#ffcf33';
  m.beginPath();
  m.moveTo(130, 114);
  m.lineTo(141, 144);
  m.lineTo(130, 137);
  m.lineTo(119, 144);
  m.fill();
}
