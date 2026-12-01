// audio.js — a pocketful of WebAudio blips: no files, no samples, just small
// oscillators shaped into chops, pops and growls. Everything is guarded: a
// browser that refuses audio simply plays a silent game.

let ctx = null;
let master = null;

/** Create the context on the first user gesture (browsers insist). */
export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

function tone(freqFrom, freqTo, seconds, type = 'sine', volume = 1, delay = 0) {
  if (!ctx || !master) return;
  try {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  } catch { /* a refused note is not an error worth surfacing */ }
}

/** Play one named sound: chop, pick, swing, hit, hurt, eat, craft, place, pop. */
export function blip(name) {
  if (!ctx) return;
  switch (name) {
    case 'chop': tone(160, 70, 0.09, 'triangle', 0.9); break;
    case 'pick': tone(300, 140, 0.08, 'square', 0.5); break;
    case 'swing': tone(500, 180, 0.12, 'sine', 0.35); break;
    case 'hit': tone(220, 60, 0.14, 'sawtooth', 0.8); break;
    case 'hurt': tone(140, 55, 0.25, 'sawtooth', 0.9); break;
    case 'eat': tone(420, 640, 0.1, 'sine', 0.5); tone(520, 760, 0.1, 'sine', 0.4, 0.08); break;
    case 'craft': tone(520, 520, 0.08, 'triangle', 0.6); tone(780, 780, 0.12, 'triangle', 0.6, 0.09); break;
    case 'place': tone(120, 60, 0.13, 'triangle', 1); break;
    case 'pop': tone(660, 880, 0.07, 'sine', 0.5); break;
    case 'howl': tone(300, 520, 0.7, 'sine', 0.3); tone(310, 540, 0.7, 'sine', 0.2, 0.05); break;
    case 'growl': tone(85, 60, 0.5, 'sawtooth', 0.35); tone(92, 66, 0.5, 'sawtooth', 0.25, 0.06); break;
    case 'demolish': tone(200, 50, 0.22, 'triangle', 0.9); tone(90, 45, 0.18, 'square', 0.4, 0.03); break;
    default: break;
  }
}
