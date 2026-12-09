import type { Config } from "@netlify/functions"
import { getStore } from "@netlify/blobs"

// Listen mode's voice (#83): one natural NZ voice (Azure Neural TTS) for every phone and computer.
// /api/voice/<base64url of the sentence>.mp3. Each sentence is made once, saved in Blobs, then served from the
// CDN for a year, so "Air New Zealand Airbus A321neo just landed on runway three four." costs one request ever.
// Only Listen's own sentences are accepted, and new ones are capped per day, so nobody can use this to read out
// anything else or run down the free allowance (Azure F0: 0.5 million characters a month; it refuses rather than
// charges). If it can't speak, the page falls back to the device's own voice.

const store = () => getStore({ name: "voice" })
const counts = () => getStore({ name: "voice-count", consistency: "strong" })
const DAILY_NEW = () => Number(Netlify.env.get("VOICE_DAILY_NEW") || 250)
const VOICE = () => Netlify.env.get("VOICE_NAME") || "en-NZ-MollyNeural"
const REGION = () => Netlify.env.get("AZURE_SPEECH_REGION") || "australiaeast"

const SAFE = /^[A-Za-z0-9 ,.'&()\/!-]{3,140}$/
const SHAPES = [
  / just landed( on runway [a-z ]+)?\.$/,
  / is taking off( from runway [a-z ]+)?\.$/,
  /^Listening at [A-Za-z .'()\/-]+\. We'll tell you about every landing and take-off\.$/,
  /^This is how I'll sound\.$/,
  /^The Space Station is passing over now\. Look up to the (north|north-east|east|south-east|south|south-west|west|north-west)!$/,
]
const allowed = (t: string) => SAFE.test(t) && SHAPES.some((r) => r.test(t))
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&apos;")

async function sha(t: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 40)
}
const mp3 = (body: ArrayBuffer | Blob, hit: string) => new Response(body, {
  headers: { "content-type": "audio/mpeg", "cache-control": "public, max-age=31536000, immutable", "netlify-cdn-cache-control": "public, max-age=31536000, immutable", "x-voice": hit },
})

export default async (req: Request, context: Context) => {
  let text = ""
  try { text = new TextDecoder().decode(Uint8Array.from(atob(String(context.params.id).replace(/\.mp3$/, "").replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))) } catch {}
  text = text.replace(/\s+/g, " ").trim()
  if (!allowed(text)) return new Response("Not a Listen sentence", { status: 400 })
  const voice = VOICE(), key = `${voice}/${await sha(text)}.mp3`

  const have = await store().get(key, { type: "arrayBuffer" })
  if (have) return mp3(have, "saved")

  const azureKey = Netlify.env.get("AZURE_SPEECH_KEY")
  if (!azureKey) return new Response("Voice not set up", { status: 503 })
  const day = new Date().toISOString().slice(0, 10)
  const n = Number((await counts().get(day)) || 0)
  if (n >= DAILY_NEW()) return new Response("Enough new sentences for today", { status: 429 })
  await counts().set(day, String(n + 1))

  const lang = voice.split("-").slice(0, 2).join("-")
  const ssml = `<speak version='1.0' xml:lang='${lang}'><voice name='${voice}'><prosody rate='-4%'>${esc(text)}</prosody></voice></speak>`
  const r = await fetch(`https://${REGION()}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": azureKey, "content-type": "application/ssml+xml", "x-microsoft-outputformat": "audio-24khz-48kbitrate-mono-mp3", "user-agent": "runway24-live" },
    body: ssml,
  })
  if (!r.ok) { console.warn("voice: azure", r.status); return new Response("Voice unavailable", { status: 502, headers: { "cache-control": "no-store" } }) }
  const audio = await r.arrayBuffer()
  await store().set(key, audio)
  return mp3(audio, "new")
}

export const config: Config = { path: "/api/voice/:id" }
