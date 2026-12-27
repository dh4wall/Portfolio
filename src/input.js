import { $ } from './config.js';
import { save, persist } from './store.js';
import { keys, paused, shop, close } from './ui.js';
import { startEngine, toggleGear, toggleAuto, toggleWind } from './flight.js';
import { hangar } from './hangar.js';
import { nextView } from './camera.js';
import { toggleSound } from './audio.js';
import { toggleHud } from './hud.js';

const codes = { KeyW: "faster", KeyS: "slower", KeyA: "rudl", KeyD: "rudr", Numpad8: "down", Numpad5: "up", Numpad4: "left", Numpad6: "right", ArrowUp: "down", ArrowDown: "up", ArrowLeft: "left", ArrowRight: "right" };
const key = v => e => { if (codes[e.code] && !paused) { e.preventDefault(); keys[codes[e.code]] = v; } };
addEventListener("keydown", key(true));
addEventListener("keyup", key(false));
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
document.querySelectorAll("[data-k]").forEach(b => {
  b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys[b.dataset.k] = true; };
  b.onpointerup = b.onpointercancel = () => keys[b.dataset.k] = false;
});

let touch = matchMedia("(pointer: coarse)").matches;
const setTouch = () => {
  $("pad").style.display = $("boost").style.display = touch ? "grid" : "none";
  $("touch").classList.toggle("on", touch);
};
setTouch();
$("touch").onclick = () => { touch = !touch; setTouch(); };
$("cog").onclick = e => { $("menu").hidden = !$("menu").hidden; e.target.blur(); };

const press = (id, action) => $(id).onclick = e => { action(); e.target.blur(); };
press('engine', startEngine);
press('gear', toggleGear);
press('auto', toggleAuto);
press('wind', toggleWind);
const showSoft = () => {
  $('soft').classList.toggle('on', save.soft);
  $('soft').textContent = `Landing: ${save.soft ? 'Soft' : 'Realistic'}`;
};
showSoft();
press('soft', () => { save.soft = !save.soft; persist(); showSoft(); });
press('cam', nextView);
const toggleDebug = () => { $('debug').hidden = !$('debug').hidden; };
press('dbg', toggleDebug);
press('sound', () => $('sound').classList.toggle('on', toggleSound()));
press('hudbtn', toggleHud);
addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'Backquote') toggleDebug();
  const card = $('card');
  if (e.code === 'Escape') {
    if (!card.hidden) close();
    $('menu').hidden = true;
  }
  if (e.code === 'KeyE' && !card.hidden && card.classList.contains('landing')) {
    close();
    startEngine();
  }
  if (e.code === 'KeyL') {
    if (!paused || card.classList.contains('landing') && !card.hidden) hangar();
    return;
  }
  if (e.code === 'KeyB') {
    if (!card.hidden && card.dataset.view === 'Portfolio shop') close();
    else if (!paused) shop();
    return;
  }
  if (paused) return;
  if (e.code === 'KeyH') toggleHud();
  if (e.code === 'KeyE') startEngine();
  if (e.code === 'KeyG') toggleGear();
});
