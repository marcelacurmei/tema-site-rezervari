// Muzica de fundal, făcută de la zero (sintetizată aici) – deci fără drepturi de autor ale altcuiva.
// Un „lounge” liniștit: acorduri moi + arpegiu + bas, cu ecou. Rulare: node scripts/muzica.mjs [secunde] [fișier]
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const SECUNDE = Number(process.argv[2] || 60);
const IESIRE = process.argv[3] || 'public/muzica/lounge.wav';
const SR = 44100;
const N = Math.floor(SECUNDE * SR);
const L = new Float32Array(N);
const R = new Float32Array(N);

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const BPM = 84;
const BATAIE = 60 / BPM;
const MASURA = 4 * BATAIE;

// Cmaj9 – Am9 – Fmaj7 – G6 (note MIDI)
const ACORDURI = [
  { bas: 36, note: [60, 64, 67, 71, 74] },
  { bas: 33, note: [57, 60, 64, 67, 71] },
  { bas: 29, note: [57, 60, 65, 69, 72] },
  { bas: 31, note: [59, 62, 67, 69, 74] },
];

function adauga(t0, durata, fn, panou = 0) {
  const a = Math.floor(t0 * SR);
  const b = Math.min(N, Math.floor((t0 + durata) * SR));
  const gl = Math.cos((panou + 1) * Math.PI / 4);
  const gr = Math.sin((panou + 1) * Math.PI / 4);
  for (let i = Math.max(0, a); i < b; i++) {
    const t = (i - a) / SR;
    const x = fn(t);
    L[i] += x * gl; R[i] += x * gr;
  }
}

// Pad: sinusoide ușor dezacordate, intrare și ieșire lentă.
function pad(t0, durata, midi, vol) {
  const f = hz(midi);
  adauga(t0, durata + 1.5, (t) => {
    const env = Math.min(1, t / 1.2) * (t > durata ? Math.max(0, 1 - (t - durata) / 1.5) : 1);
    const x = Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 1.003 * t + 1)
      + 0.25 * Math.sin(2 * Math.PI * f * 2.001 * t) + 0.12 * Math.sin(2 * Math.PI * f * 3 * t);
    return vol * env * x;
  }, (midi % 5) / 5 - 0.4);
}

// Notă ciupită (ca o kalimba / un pian electric moale).
function pluc(t0, midi, vol, panou) {
  const f = hz(midi);
  adauga(t0, 2.2, (t) => {
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 2.6);
    return vol * env * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 6));
  }, panou);
}

function bas(t0, durata, midi, vol) {
  const f = hz(midi);
  adauga(t0, durata, (t) => {
    const env = Math.min(1, t / 0.02) * Math.exp(-t * 0.9);
    return vol * env * (Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(2 * Math.PI * f * 2 * t));
  });
}

// Percuție foarte discretă: „shaker” din zgomot filtrat.
let seed = 7;
const zgomot = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
function shaker(t0, vol) {
  let prev = 0;
  adauga(t0, 0.12, (t) => {
    const x = zgomot(); const hp = x - prev; prev = x;
    return vol * hp * Math.exp(-t * 40);
  }, 0.3);
}

const ARPEGIU = [0, 2, 1, 3, 4, 3, 2, 1];
for (let m = 0, t = 0; t < SECUNDE; m++, t += MASURA) {
  const a = ACORDURI[m % ACORDURI.length];
  for (const n of a.note) pad(t, MASURA, n, 0.035);
  bas(t, MASURA, a.bas, 0.16);
  bas(t + 2.5 * BATAIE, MASURA - 2.5 * BATAIE, a.bas + 12, 0.07);
  if (m >= 1) {
    ARPEGIU.forEach((k, i) => pluc(t + i * BATAIE / 2, a.note[k] + 12, 0.05, i % 2 ? 0.5 : -0.5));
  }
  if (m >= 2) for (let i = 0; i < 8; i++) shaker(t + i * BATAIE / 2, i % 2 ? 0.05 : 0.025);
}

// Ecou stereo simplu (cameră mică).
function ecou(buf, intarziere, feedback, mix) {
  const d = Math.floor(intarziere * SR);
  const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    const e = i >= d ? out[i - d] : 0;
    out[i] = buf[i] + e * feedback;
  }
  for (let i = 0; i < buf.length; i++) buf[i] = buf[i] * (1 - mix) + out[i] * mix;
}
ecou(L, 0.31, 0.35, 0.35);
ecou(R, 0.37, 0.35, 0.35);

// Intrare și ieșire lină, apoi normalizare la -3 dB.
const fade = 2 * SR;
for (let i = 0; i < N; i++) {
  const g = Math.min(1, i / fade, (N - i) / fade);
  L[i] *= g; R[i] *= g;
}
let varf = 0;
for (let i = 0; i < N; i++) varf = Math.max(varf, Math.abs(L[i]), Math.abs(R[i]));
const k = 0.707 / (varf || 1);

const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * k)) * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * k)) * 32767), 46 + i * 4);
}
mkdirSync(path.dirname(IESIRE), { recursive: true });
writeFileSync(IESIRE, buf);
console.log(`Muzica: ${IESIRE} (${SECUNDE} s)`);
