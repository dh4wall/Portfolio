import { ME, $ } from './config.js';
import { save, persist } from './store.js';
import { sfx } from './audio.js';

export const keys = {};
export let paused = false;
const card = $('card');
export function show(title, html, label = "Keep flying") {
  paused = true;
  for (const k in keys) keys[k] = false;
  card.innerHTML = `<h2 tabindex="-1">${title}</h2>${html}<button class="on">${label}</button>`;
  card.hidden = false;
  card.className = '';
  card.dataset.view = title;
  card.querySelector('button.on').onclick = () => { card.hidden = true; paused = false; };
  card.querySelector("h2").focus();
}
export function hold(v) {
  paused = v;
  for (const k in keys) keys[k] = false;
}
export function close() { card.hidden = true; paused = false; }
export function shop() {
  const rows = ME.stages.map((s, i) => {
    const open = save.unlocked.includes(i), short = s.cost - save.points;
    const action = open ? `<small>UNLOCKED</small><a class="btn" href="${s.url}" target="_blank" rel="noopener noreferrer">View ↗&#xFE0E;</a>`
      : short > 0 ? `<button disabled>Need ${short} more</button>`
      : `<button class="on" data-i="${i}">Unlock · ${s.cost} pts</button>`;
    return `<div class="row" style="--c:#${s.color.toString(16).padStart(6, '0')}"><div><b>${s.title}</b><br>${s.summary}</div>${action}</div>`;
  }).join('');
  show('Portfolio shop', `<p><b>${save.points} PTS</b>, ${save.unlocked.length} / ${ME.stages.length} unlocked</p>${rows}<p class="foot"><a class="btn" href="./pages/all.html" target="_blank" rel="noopener noreferrer">Read all in new tab ↗&#xFE0E;</a> <a href="#" data-reset>Reset progress</a></p>`);
  card.querySelector('[data-reset]').onclick = e => {
    e.preventDefault();
    if (!confirm('Reset your points and unlocked sections?')) return;
    save.points = 0;
    save.unlocked = [];
    persist();
    shop();
  };
  for (const b of card.querySelectorAll('[data-i]')) b.onclick = () => {
    const i = +b.dataset.i;
    save.points -= ME.stages[i].cost;
    save.unlocked.push(i);
    sfx('buy');
    persist();
    shop();
  };
}
$('shop').onclick = e => { e.target.blur(); if (!paused) shop(); };
$('all').onclick = () => window.open('./pages/all.html', '_blank', 'noopener');

let frames = 0, since = 0;
export function debugStats(renderer, delta) {
  frames++;
  since += delta;
  if (since < .5) return;
  const { calls, triangles } = renderer.info.render;
  $('debug').textContent = `FPS ${Math.round(frames / since)}\nDraw calls ${calls}\nTriangles ${triangles}`;
  frames = since = 0;
}
