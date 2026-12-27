const files = { intro: 'entry_command', touchdown: 'touchdown', winglost: 'winglost', alarm: 'alarm', crash: 'crash' };
const downloads = Object.fromEntries(Object.entries(files).map(([name, file]) => [name, fetch(`${import.meta.env.BASE_URL}audio/${file}.mp3`)
  .then(response => response.ok ? response.arrayBuffer() : null)
  .catch(() => null)]));
const playing = new Map();
let ctx, output, buffers;

export function unlockVoice() {
  if (ctx) {
    if (ctx.state !== 'running') ctx.resume();
    return;
  }
  ctx = new AudioContext();
  output = ctx.createGain();
  output.connect(ctx.destination);
  buffers = Object.fromEntries(Object.entries(downloads).map(([name, download]) => [name, download
    .then(data => data && ctx.decodeAudioData(data))
    .catch(() => null)]));
}

async function play(name, level = 1, loop = false) {
  const source = ctx.createBufferSource(), gain = ctx.createGain();
  const voice = { source, gain, started: false };
  playing.set(name, voice);
  const buffer = await buffers[name];
  if (playing.get(name) !== voice) return;
  if (!buffer) return playing.delete(name);
  source.buffer = buffer;
  source.loop = loop;
  gain.gain.value = level;
  source.connect(gain).connect(output);
  source.onended = () => { if (playing.get(name) === voice) playing.delete(name); };
  source.start();
  voice.started = true;
}

function stopAll() {
  for (const { source, gain, started } of playing.values()) {
    if (!started) continue;
    gain.gain.setTargetAtTime(0, ctx.currentTime, .03);
    source.stop(ctx.currentTime + .15);
  }
  playing.clear();
}

export function voiceEvent(name) {
  if (!ctx) return;
  if (name === 'intro') {
    stopAll();
    play('intro');
  }
  if (name === 'touch') {
    stopAll();
    play('touchdown');
  }
  if (name === 'tear' && !playing.has('alarm')) {
    stopAll();
    play('winglost');
    play('alarm', .45, true);
  }
  if (name === 'boom') stopAll();
  if (name === 'respawn') {
    stopAll();
    play('crash');
  }
}

export function updateVoice(muted, paused) {
  if (!ctx) return;
  output.gain.value = muted ? 0 : 1;
  const held = paused || document.hidden;
  if (held && ctx.state === 'running') ctx.suspend();
  if (!held && ctx.state !== 'running') ctx.resume();
}

document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); });
