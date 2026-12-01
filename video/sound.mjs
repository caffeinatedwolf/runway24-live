// Original soundtrack for the daily Short, made from scratch (no samples, no licensed music):
//   - a calm ambient pad moving through four chords
//   - a soft radar "blip" for every landing (higher) and take-off (lower), panned to where it happens
//   - a whoosh and a bell into the slow-motion moment, and a whoosh back out
//   - a closing chord and bell on the end card
// Writes a 48 kHz stereo 16-bit WAV.
import { writeFileSync } from "node:fs"

const SR = 48000
const TAU = Math.PI * 2
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)

// A minor feel: Am9, Fmaj7, Cmaj7, G6 (MIDI notes)
// one octave higher than a typical pad, so phone speakers can play it
const CHORDS = [[45, 64, 67, 71, 72], [41, 60, 64, 69, 76], [48, 67, 71, 76, 79], [43, 62, 64, 71, 74]]
const CHORD_S = 8

// small seeded random so every render sounds the same for the same input
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

/**
 * @param {object} o
 * @param {number} o.duration seconds
 * @param {{t:number, kind:"arr"|"dep", pan:number}[]} o.blips video times
 * @param {{start:number, end:number}|null} o.slow video times of the slow-motion part
 * @param {number} o.outro video time the end card starts
 * @param {string} o.out WAV path
 */
export function makeSoundtrack({ duration, blips, slow, outro, out }) {
  const n = Math.ceil(duration * SR)
  const L = new Float32Array(n), R = new Float32Array(n)

  // ---------- pad ----------
  // each chord fades in and out over 2 s, overlapping the next; a slow low-pass breathes with the music
  let lpL = 0, lpR = 0
  const voices = CHORDS.map((c) => c.map((m) => ({ f: hz(m), detune: 1 + (rand() - 0.5) * 0.004, ph1: rand() * TAU, ph2: rand() * TAU })))
  for (let i = 0; i < n; i++) {
    const t = i / SR
    let sL = 0, sR = 0
    const ci = Math.floor(t / CHORD_S)
    for (const k of [ci - 1, ci, ci + 1]) {
      if (k < 0) continue
      const start = k * CHORD_S - 1, end = (k + 1) * CHORD_S + 1
      if (t < start || t > end) continue
      const env = Math.min(1, (t - start) / 2, (end - t) / 2) ** 2
      const atOutro = t >= outro
      if (atOutro && k !== ci) continue
      const chord = atOutro ? voices[0] : voices[k % voices.length]
      for (let v = 0; v < chord.length; v++) {
        const vo = chord[v]
        const a = Math.sin(TAU * vo.f * t + vo.ph1) + 0.25 * Math.sin(TAU * vo.f * 2 * t + vo.ph2)
        const b = Math.sin(TAU * vo.f * vo.detune * t + vo.ph2) + 0.25 * Math.sin(TAU * vo.f * 2 * vo.detune * t + vo.ph1)
        const g = env * 0.055 * (v === 0 ? 1.3 : 1)
        sL += g * (a * 0.7 + b * 0.3); sR += g * (a * 0.3 + b * 0.7)
      }
    }
    // breathing filter: darker during slow motion
    const inSlow = slow && t > slow.start && t < slow.end
    let cutoff = 2200 + 900 * Math.sin((TAU * t) / 11)
    if (inSlow) cutoff = 1100
    const k = 1 - Math.exp((-TAU * cutoff) / SR)
    lpL += k * (sL - lpL); lpR += k * (sR - lpR)
    L[i] += lpL; R[i] += lpR
  }

  // ---------- one-shot sounds ----------
  const add = (t0, len, pan, fn) => {
    const i0 = Math.floor(t0 * SR), m = Math.min(n - i0, Math.floor(len * SR))
    const gl = Math.cos(((pan + 1) * Math.PI) / 4), gr = Math.sin(((pan + 1) * Math.PI) / 4)
    for (let j = 0; j < m; j++) { const s = fn(j / SR); L[i0 + j] += s * gl; R[i0 + j] += s * gr }
  }
  const bell = (t0, f, gain, pan = 0) => add(t0, 3.5, pan, (t) =>
    gain * Math.exp(-t / 1.2) * (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t / 0.4) + 0.25 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t / 0.15)))
  const whoosh = (t0, len, up, gain) => {
    // soft "air" sweep: noise through two low-pass stages minus a lower one (a gentle band), sweeping up (in) or down (out)
    let a = 0, b = 0, c = 0
    add(t0, len, 0, (t) => {
      const u = t / len, f = up ? 200 + 1600 * u * u : 1800 - 1600 * u
      const k1 = 1 - Math.exp((-TAU * f) / SR), k2 = 1 - Math.exp((-TAU * f * 0.35) / SR)
      const x = rand() * 2 - 1
      a += k1 * (x - a); b += k1 * (a - b); c += k2 * (b - c)
      return gain * Math.sin(Math.PI * u) ** 2 * (b - c) * 4
    })
  }

  // blips: never closer than 90 ms; quieter when busy so it stays a texture, not a din
  let last = -1
  const sorted = [...blips].sort((a, b) => a.t - b.t)
  for (const b of sorted) {
    if (b.t - last < 0.09 || b.t >= outro) continue
    last = b.t
    const f = b.kind === "arr" ? hz(88) : hz(83) // E6 landing, B5 take-off
    const g = 0.16
    const ping = (t) => g * Math.min(1, t / 0.003) * Math.exp(-t / 0.07) * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t))
    add(b.t, 0.4, b.pan, ping)
    add(b.t + 0.16, 0.4, -b.pan * 0.6, (t) => 0.35 * ping(t)) // echo
  }

  if (slow) {
    whoosh(slow.start - 0.6, 1.0, true, 0.22)
    bell(slow.start + 0.25, hz(76), 0.16, -0.2) // E5
    bell(slow.start + 0.55, hz(81), 0.11, 0.2) // A5
    whoosh(slow.end - 0.3, 0.9, false, 0.16)
  }
  bell(outro + 0.1, hz(69), 0.18, 0) // A4 on the end card
  bell(outro + 0.5, hz(76), 0.1, 0.3)

  // ---------- master: fade in/out, gentle limiter, 16-bit WAV ----------
  const buf = Buffer.alloc(44 + n * 4)
  const fadeIn = 0.8 * SR, fadeOut = 1.6 * SR
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, i / fadeIn, (n - i) / fadeOut)
    buf.writeInt16LE(Math.round(Math.tanh(L[i] * g * 2.0) * 0.89 * 32767), 44 + i * 4)
    buf.writeInt16LE(Math.round(Math.tanh(R[i] * g * 2.0) * 0.89 * 32767), 46 + i * 4)
  }
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVE", 8)
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34)
  buf.write("data", 36); buf.writeUInt32LE(n * 4, 40)
  writeFileSync(out, buf)
}
