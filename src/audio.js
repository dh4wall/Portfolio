import { unlockVoice, voiceEvent, updateVoice } from './voice.js';

let depth, startAt = -9, chop, lfo, whistle, peak = 0, popped = 0, beeped = 0;
let ctx, master, engine, tone, sub, cut, wind, rumble, noise, muted = false;

function loop(type, frequency) {
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = noise;
  source.loop = true;
  filter.type = type;
  filter.frequency.value = frequency;
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(master);
  source.start();
  return gain;
}

export function unlock() {
  unlockVoice();
  if (ctx) {
    if (ctx.state !== 'running') ctx.resume();
    return;
  }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
  engine = ctx.createGain();
  engine.gain.value = 0;
  cut = ctx.createBiquadFilter();
  cut.type = 'lowpass';
  chop = ctx.createGain();
  cut.connect(chop).connect(engine).connect(master);
  // Blade pass: pulses the engine level with RPM.
  lfo = ctx.createOscillator();
  depth = ctx.createGain();
  depth.gain.value = .45;
  lfo.connect(depth).connect(chop.gain);
  lfo.start();
  [tone, sub] = ['sawtooth', 'square'].map(type => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.connect(cut);
    osc.start();
    return osc;
  });
  wind = loop('bandpass', 700);
  rumble = loop('lowpass', 90);
  whistle = loop('bandpass', 1200);
  whistle.gain.value = 0;
}

export function toggleSound() {
  muted = !muted;
  return !muted;
}

export function updateAudio({ running, thr, speed, turbulence, paused, stall, crippled, jet }) {
  if (!ctx) return;
  updateVoice(muted, paused);
  const set = (param, value) => param.setTargetAtTime(value, ctx.currentTime, .1);
  const rpm = 42 + thr * 55 + speed * 12;
  set(master.gain, muted ? 0 : paused ? .25 : .7);
  set(tone.frequency, rpm);
  set(sub.frequency, rpm * .502);
  set(cut.frequency, 180 + thr * 900);
  set(engine.gain, running && ctx.currentTime > startAt + 1.35 ? .07 + thr * .07 : 0);
  set(wind.gain, Math.min(.2, speed * speed * .03));
  set(rumble.gain, turbulence * .5);
  set(lfo.frequency, rpm / 4);
  set(depth.gain, jet ? 0 : .45);
  if (jet) {
    set(tone.frequency, 190 + thr * 520 + speed * 60);
    set(sub.frequency, 95 + thr * 260);
    set(cut.frequency, 700 + thr * 2200);
    set(wind.gain, running ? Math.min(.45, .04 + thr * .2 + speed * speed * .03) : 0);
  }
  set(whistle.gain, crippled && running && !paused ? .6 : 0);
  if (paused || !running) { peak = thr; return; }
  const now = ctx.currentTime;
  peak = Math.max(thr, peak - .004);
  if (!jet && peak - thr > .15 && now - popped > .7) {
    popped = now;
    peak = thr;
    burst('lowpass', 700, 120, .35, .09);
    burst('lowpass', 500, 90, .25, .08, .14);
  }
  if (stall && now - beeped > .6) {
    beeped = now;
    note(880, .12, .18, 0);
  }
}

function envelope(source, level, length, delay = 0) {
  const gain = ctx.createGain(), at = ctx.currentTime + delay;
  gain.gain.setValueAtTime(.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + .015);
  gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  source.connect(gain).connect(master);
  source.start(at);
  source.stop(at + length);
}
function burst(type, from, to, level, length, delay = 0) {
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
  source.buffer = noise;
  filter.type = type;
  filter.frequency.setValueAtTime(from, ctx.currentTime + delay);
  filter.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + delay + length);
  source.connect(filter);
  const start = source.start.bind(source), stop = source.stop.bind(source);
  envelope({ connect: n => filter.connect(n), start, stop }, level, length, delay);
}
function note(frequency, level, length, delay, end = frequency) {
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + delay);
  osc.frequency.exponentialRampToValueAtTime(end, ctx.currentTime + delay + length);
  envelope(osc, level, length, delay);
}

export function sfx(name) {
  if (!ctx) return;
  voiceEvent(name);
  if (name === 'chime') [523, 659, 784, 1047].forEach((f, i) => note(f, .18, .7, i * .09));
  if (name === 'touch' || name === 'hard') {
    burst('bandpass', 2400, 1200, name === 'hard' ? .5 : .25, .22);
    note(100, name === 'hard' ? .6 : .3, .25, 0, 40);
  }
  if (name === 'tear') {
    burst('bandpass', 3200, 300, .8, .5);
    note(180, .4, .6, 0, 45);
    burst('bandpass', 900, 2200, .25, 3);
  }
  if (name === 'start') {
    startAt = ctx.currentTime;
    note(55, .25, .65, 0, 170);
    for (let i = 0; i < 5; i++) burst('lowpass', 400, 150, .35, .08, i * .13);
    [.7, .92, 1.07].forEach(d => burst('lowpass', 600, 80, .7, .13, d));
    note(45, .4, .35, 1.3, 125);
    note(125, .25, .5, 1.62, 55);
  }
  if (name === 'spool') {
    startAt = ctx.currentTime;
    note(90, .2, 1.5, 0, 720);
    burst('bandpass', 300, 2400, .4, 1.6);
  }
  if (name === 'gear') {
    note(210, .08, 1, 0, 320);
    note(110, .5, .18, 1, 45);
    burst('bandpass', 1500, 600, .3, .08, 1);
  }
  if (name === 'buy') [988, 1319, 1976].forEach((f, i) => note(f, .35, .4, i * .08));
  if (name === 'click') note(1500, .08, .04, 0, 900);
  if (name === 'boom') {
    burst('lowpass', 900, 50, 1, 1.8);
    note(70, .8, 1.2, 0, 25);
  }
}

for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, unlock);
addEventListener('click', e => { if (e.target.closest?.('button, a.btn')) sfx('click'); });
