// Stripe, without the SDK: a few form-encoded calls and webhook signature checks.
// Keys live in Netlify environment variables, pasted in by Dave:
//   STRIPE_SECRET_KEY      restricted key (rk_live_…) that can create Checkout and Billing-portal sessions
//   STRIPE_WEBHOOK_SECRET  signing secret (whsec_…) of the webhook pointing at /api/stripe-webhook
export const PRODUCT = "prod_VkM5vU0JMQPjUK" // Runway 24 Live Plus
export const FOUNDING_AMOUNT = 7900
export const FOUNDING_CAP = 100

function form(obj: Record<string, unknown>, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue
    const key = prefix ? `${prefix}[${k}]` : k
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === "object" ? form(x as any, `${key}[${i}]`, out) : out.append(`${key}[${i}]`, String(x))))
    else if (typeof v === "object") form(v as any, key, out)
    else out.append(key, String(v))
  }
  return out
}

export async function stripe(path: string, params?: Record<string, unknown>, method?: "GET" | "POST") {
  const key = Netlify.env.get("STRIPE_SECRET_KEY")
  if (!key) throw new Error("STRIPE_SECRET_KEY not set")
  const m = method || (params ? "POST" : "GET")
  const q = params ? form(params).toString() : ""
  const r = await fetch(`https://api.stripe.com/v1/${path}${m === "GET" && q ? `?${q}` : ""}`, {
    method: m,
    headers: { authorization: `Bearer ${key}`, ...(m === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: m === "POST" ? q : undefined,
    signal: AbortSignal.timeout(10000),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(`stripe ${path}: ${j.error?.message || r.status}`)
  return j
}

// The three prices on the Plus product, found by what they are rather than by id.
let priceCache: { at: number; p: { monthly?: any; yearly?: any; founding?: any } } | null = null
export async function plusPrices() {
  if (priceCache && Date.now() - priceCache.at < 600_000) return priceCache.p
  const list = (await stripe("prices", { product: PRODUCT, active: "true", limit: 20 }, "GET")).data as any[]
  const p = {
    monthly: list.find((x) => x.recurring?.interval === "month"),
    yearly: list.find((x) => x.recurring?.interval === "year"),
    founding: list.find((x) => !x.recurring && x.unit_amount === FOUNDING_AMOUNT),
  }
  priceCache = { at: Date.now(), p }
  return p
}

// Stripe-Signature: t=timestamp,v1=hex(HMAC-SHA256(secret, `${t}.${body}`))
export async function verifyWebhook(body: string, header: string | null): Promise<boolean> {
  const secret = Netlify.env.get("STRIPE_WEBHOOK_SECRET")
  if (!secret || !header) return false
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=")).filter((x) => x.length === 2))
  const sigs = header.split(",").filter((s) => s.startsWith("v1=")).map((s) => s.slice(3))
  const t = Number(parts.t)
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > 600) return false
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const mac = Buffer.from(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`))).toString("hex")
  const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 }
  return sigs.some((s) => same(s, mac))
}
