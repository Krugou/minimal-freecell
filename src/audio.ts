/** Tiny synthesised sounds: filtered noise for card slides, a damped thump for snaps. */
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;

export const setSound = (on: boolean): void => { enabled = on; };

function audio(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return ctx;
  } catch {
    return null; // Audio is optional.
  }
}

function envelope(a: AudioContext, at: number, attack: number, length: number, peak: number): GainNode {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  g.connect(a.destination);
  return g;
}

function hiss(delay: number, freq: number, attack: number, length: number, peak: number): void {
  const a = audio();
  if (!a) return;
  const at = a.currentTime + delay;
  const src = a.createBufferSource();
  src.buffer = noise;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  src.connect(filter).connect(envelope(a, at, attack, length, peak));
  src.start(at, Math.random() * 0.1, length);
}

function tone(delay: number, from: number, to: number, length: number, peak: number): void {
  const a = audio();
  if (!a) return;
  const at = a.currentTime + delay;
  const osc = a.createOscillator();
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  osc.connect(envelope(a, at, 0.004, length, peak));
  osc.start(at);
  osc.stop(at + length);
}

export const slide = (delay = 0): void => hiss(delay, 2400, 0.03, 0.12, 0.07);
export function snap(delay = 0): void {
  hiss(delay, 3800, 0.002, 0.035, 0.16);
  tone(delay, 190, 90, 0.06, 0.12);
}
export const nope = (): void => tone(0, 140, 95, 0.1, 0.1);
export const fanfare = (delay = 0): void =>
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(delay + i * 0.11, f, f, 0.45, 0.08));
