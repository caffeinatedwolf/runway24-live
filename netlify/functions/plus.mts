import type { Config, Context } from "@netlify/functions"
import { currentUser, db } from "../lib/auth.mts"
import { plusOf } from "../lib/plus.mts"
import { FOUNDING_CAP, plusPrices, stripe } from "../lib/stripe.mts"

// Runway 24 Plus: pricing, checkout and "manage my plan".
//   GET  /api/plus/status            -> prices, Founding Spotter places left, whether sales are open, your plan
//   POST /api/plus/checkout {plan}   -> Stripe Checkout URL (monthly | yearly with a 7-day free trial; founding = one-off)
//   POST /api/plus/portal            -> Stripe customer portal URL (change plan, card, cancel)
// Sales open when PLUS_OPEN=1 is set in Netlify; until then only PLUS_EMAILS / ADMIN_EMAILS accounts can check out.
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } })
const SITE = () => Netlify.env.get("SITE_URL") || "https://runway24.live"
const TRIAL_DAYS = 7
const insiders = () => `${Netlify.env.get("PLUS_EMAILS") || ""},${Netlify.env.get("ADMIN_EMAILS") || ""}`.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean)

async function foundingTaken() {
  const [r] = await db().sql<any>`SELECT COUNT(*)::int AS n FROM users WHERE founding_no IS NOT NULL`
  return r.n as number
}

export default async (req: Request, context: Context) => {
  const action = context.params.action
  const user = await currentUser(req)
  const open = Netlify.env.get("PLUS_OPEN") === "1"
  const canBuy = open || (!!user && insiders().includes(user.email.toLowerCase()))

  if (action === "status" && req.method === "GET") {
    const plus = await plusOf(user)
    let row: any = null
    if (user) [row] = await db().sql<any>`SELECT trial_used, stripe_customer FROM users WHERE id = ${user.id}`
    let prices = null
    try {
      const p = await plusPrices()
      const amt = (x: any) => (x ? x.unit_amount / 100 : null)
      prices = { currency: (p.monthly?.currency || "nzd").toUpperCase(), monthly: amt(p.monthly), yearly: amt(p.yearly), founding: amt(p.founding) }
    } catch {}
    return json({
      open, canBuy, trialDays: TRIAL_DAYS, prices,
      founding: { cap: FOUNDING_CAP, left: Math.max(0, FOUNDING_CAP - (await foundingTaken())) },
      me: user ? { signedIn: true, email: user.email, plus, trialUsed: !!row?.trial_used, canManage: !!row?.stripe_customer } : { signedIn: false },
    })
  }

  if (!user) return json({ error: "Please sign in to My Hangar first.", signin: true }, 401)

  if (action === "checkout" && req.method === "POST") {
    if (!canBuy) return json({ error: "Runway 24 Plus opens soon." }, 403)
    const { plan } = await req.json().catch(() => ({}))
    if (!["monthly", "yearly", "founding"].includes(plan)) return json({ error: "Pick a plan." }, 400)
    const plus = await plusOf(user)
    const [row] = await db().sql<any>`SELECT trial_used, stripe_customer, stripe_subscription FROM users WHERE id = ${user.id}`
    if (plus.kind === "founding") return json({ error: "You're a Founding Spotter: Plus is yours for life already!" }, 409)
    const prices = await plusPrices()
    const price = prices[plan as "monthly" | "yearly" | "founding"]
    if (!price) return json({ error: "That plan isn't available right now." }, 503)
    const who = row?.stripe_customer ? { customer: row.stripe_customer } : { customer_email: user.email }
    const common = {
      ...who,
      client_reference_id: String(user.id),
      success_url: `${SITE()}/hangar.html?plus=welcome`,
      cancel_url: `${SITE()}/plus`,
      allow_promotion_codes: "true",
      line_items: [{ price: price.id, quantity: 1 }],
    }
    let session
    if (plan === "founding") {
      if ((await foundingTaken()) >= FOUNDING_CAP) return json({ error: "All 100 Founding Spotter places have gone. Monthly and yearly Plus are still open." }, 409)
      session = await stripe("checkout/sessions", {
        ...common, mode: "payment",
        ...(row?.stripe_customer ? {} : { customer_creation: "always" }),
        metadata: { user_id: user.id, plan: "founding" },
        payment_intent_data: { metadata: { user_id: user.id, plan: "founding" }, description: "Runway 24 Live Plus: Founding Spotter (lifetime)" },
      })
    } else {
      // already subscribed: change plans in the portal instead of buying twice
      if (plus.active && plus.kind !== "comp" && row?.stripe_subscription && row?.stripe_customer) {
        const portal = await stripe("billing_portal/sessions", { customer: row.stripe_customer, return_url: `${SITE()}/hangar.html` })
        return json({ url: portal.url, portal: true })
      }
      session = await stripe("checkout/sessions", {
        ...common, mode: "subscription",
        metadata: { user_id: user.id, plan },
        subscription_data: { metadata: { user_id: user.id, plan }, ...(row?.trial_used ? {} : { trial_period_days: TRIAL_DAYS }) },
      })
    }
    return json({ url: session.url })
  }

  if (action === "portal" && req.method === "POST") {
    const [row] = await db().sql<any>`SELECT stripe_customer FROM users WHERE id = ${user.id}`
    if (!row?.stripe_customer) return json({ error: "There's no plan to manage yet." }, 404)
    const portal = await stripe("billing_portal/sessions", { customer: row.stripe_customer, return_url: `${SITE()}/hangar.html` })
    return json({ url: portal.url })
  }

  return json({ error: "not found" }, 404)
}

export const config: Config = { path: "/api/plus/:action" }
