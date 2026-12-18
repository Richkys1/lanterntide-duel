// Tiny WebAudio voice for the duel: paper snaps, a low bell for the Keeper,
// a warm chime for a win. No files, no network — oscillators only.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur = 0.14, type = 'sine', gain = 0.08, when = 0) {
  if (muted) return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch { /* a silent duel is still a duel */ }
}

export const sfx = {
  pick:   () => tone(660, 0.07, 'triangle', 0.05),
  play:   () => { tone(392, 0.12, 'triangle', 0.09); tone(587, 0.16, 'triangle', 0.07, 0.06); },
  attack: () => { tone(180, 0.18, 'sawtooth', 0.06); tone(90, 0.22, 'sine', 0.1, 0.02); },
  hurt:   () => tone(140, 0.2, 'square', 0.05),
  bell:   () => { tone(196, 0.7, 'sine', 0.1); tone(294, 0.6, 'sine', 0.05, 0.02); },
  win:    () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.09, i * 0.13)),
  lose:   () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'sine', 0.09, i * 0.16)),
};
