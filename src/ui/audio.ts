import { getSave } from './store';

let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  if (!getSave().settings.sound) return null;
  try { ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)(); if (ctx.state === 'suspended') void ctx.resume(); } catch { return null; }
  return ctx;
}
addEventListener('pointerdown', () => { ac(); }, { once: true });

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.2, slide = 0, delay = 0) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  const v = gain * getSave().settings.volume * 2;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
export type Sfx = 'play' | 'hit' | 'death' | 'heal' | 'draw' | 'turn' | 'win' | 'lose' | 'pack' | 'rare' | 'tap' | 'ward' | 'buff' | 'error';
export function sfx(name: Sfx) {
  switch (name) {
    case 'tap': tone(520, 0.05, 'triangle', 0.08); break;
    case 'play': tone(300, 0.12, 'triangle', 0.18, 200); break;
    case 'hit': tone(160, 0.14, 'sawtooth', 0.2, -90); break;
    case 'death': tone(220, 0.3, 'sawtooth', 0.14, -170); break;
    case 'heal': tone(520, 0.2, 'sine', 0.14, 260); break;
    case 'buff': tone(440, 0.12, 'sine', 0.12, 220); break;
    case 'ward': tone(900, 0.12, 'triangle', 0.12, -300); break;
    case 'draw': tone(700, 0.05, 'triangle', 0.07, 150); break;
    case 'turn': tone(392, 0.12, 'sine', 0.14); tone(523, 0.18, 'sine', 0.14, 0, 0.1); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.18, 0, i * 0.12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sine', 0.18, 0, i * 0.16)); break;
    case 'pack': tone(200, 0.35, 'triangle', 0.18, 500); break;
    case 'rare': [660, 880, 1320].forEach((f, i) => tone(f, 0.3, 'sine', 0.14, 0, i * 0.08)); break;
    case 'error': tone(140, 0.12, 'square', 0.08); break;
  }
}
