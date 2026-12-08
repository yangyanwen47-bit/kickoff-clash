// Synthesized sounds via Web Audio: no audio files, nothing fetched, and every
// call is guarded so a missing or blocked AudioContext never breaks the game.
let ctx = null;

export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    // Audio must never break play.
  }
}

function cheerNoise(dur = 1.4, vol = 0.25) {
  if (!ctx) return;
  try {
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const swell = Math.min(1, (i / len) * 6) * (1 - i / len);
      data[i] = (Math.random() * 2 - 1) * swell;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  } catch {
    // Audio must never break play.
  }
}

export function playSound(name) {
  if (!ctx) return;
  if (name === 'kick') tone(130, 0.09, 'sine', 0.3, 55);
  else if (name === 'steal') tone(90, 0.06, 'sine', 0.14, 60);
  else if (name === 'save') tone(300, 0.12, 'triangle', 0.2, 150);
  else if (name === 'click') tone(600, 0.05, 'sine', 0.1);
  else if (name === 'whistle') {
    tone(2200, 0.16, 'square', 0.08);
    tone(2200, 0.16, 'square', 0.08, null, 0.22);
  } else if (name === 'fulltime') {
    tone(2200, 0.22, 'square', 0.08);
    tone(2200, 0.22, 'square', 0.08, null, 0.28);
    tone(2200, 0.45, 'square', 0.08, null, 0.56);
  } else if (name === 'goal') {
    cheerNoise(1.4, 0.25);
    tone(523, 0.16, 'triangle', 0.14, null, 0.05);
    tone(659, 0.16, 'triangle', 0.14, null, 0.2);
    tone(784, 0.3, 'triangle', 0.16, null, 0.35);
  }
}
