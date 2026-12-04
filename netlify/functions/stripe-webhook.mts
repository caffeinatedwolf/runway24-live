import type { Config } from "@netlify/functions"
import { db } from "../lib/auth.mts"
import { emailReady, sendMail } from "../lib/alerts.mts"
import { FOUNDING_AMOUNT, stripe, verifyWebhook } from "../lib/stripe.mts"

// POST /api/stripe-webhook: Stripe tells us about payments and subscriptions; we switch Plus on and off.
// Events to send (set in Stripe → Developers → Webhooks):
//   checkout.session.completed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted
const GRACE_DAYS = 3 // a late renewal doesn't switch Plus off straight away
const ok = () => Response.json({ received: true })

async function userFor(obj: any): Promise<number | null> {
  const id = Number(obj.metadata?.user_id || obj.client_reference_id)
  if (id) return id
  if (obj.customer) {
    const [u] = await db().sql<any>`SELECT id FROM users WHERE stripe_customer = ${obj.customer}`
    return u?.id ?? null
  }
  return null
}

async function welcome(userId: number, kind: string, foundingNo?: number) {
  if (!emailReady()) return
  const [u] = await db().sql<any>`SELECT email FROM users WHERE id = ${userId}`
  if (!u) return
  const line = kind === "founding" ? `You're Founding Spotter #${foundingNo}: Plus is yours for life, with your badge in My Hangar.` : kind === "trial" ? "Your 7-day free trial has started. You won't be charged until it ends, and you can cancel any time in My Hangar." : "Your Plus plan is active."
  await sendMail([{
    to: u.email, subject: kind === "founding" ? `Welcome, Founding Spotter #${foundingNo} ✈️` : "Welcome to Runway 24 Plus ✈️",
    text: `${line}\n\nMake your own Short and set up smart alerts in My Hangar: https://runway24.live/hangar.html\n\nThanks for supporting Runway 24 Live.`,
    html: `<div style="font-family:system-ui,Arial,sans-serif;max-width:480px"><img src="https://runway24.live/logo-email.png" alt="runway24.live" width="240" height="60" style="display:block;border:0;border-radius:6px;margin-bottom:14px">
      <h2>Welcome to Runway 24 Plus</h2><p>${line}</p>
      <p><a href="https://runway24.live/hangar.html" style="display:inline-block;background:#f2c94c;color:#1a1400;font-weight:700;padding:10px 16px;border-radius:6px;text-decoration:none">Open My Hangar</a></p>
      <p style="color:#888;font-size:12px">Thanks for supporting Runway 24 Live. Manage or cancel your plan any time in My Hangar.</p></div>`,
  }]).catch(() => {})
}

async function applySubscription(sub: any) {
  const userId = await userFor(sub)
  if (!userId) return
  const [u] = await db().sql<any>`SELECT plus_kind FROM users WHERE id = ${userId}`
  if (!u || u.plus_kind === "founding") return
  const item = sub.items?.data?.[0]
  const kind = item?.price?.recurring?.interval === "year" ? "yearly" : "monthly"
  const end = Number(item?.current_period_end || sub.current_period_end || sub.trial_end || 0)
  if (["active", "trialing", "past_due"].includes(sub.status) && end) {
    const until = new Date((end + GRACE_DAYS * 86400) * 1000).toISOString()
    await db().sql`UPDATE users SET plus_kind = ${kind}, plus_until = ${until}::timestamptz, stripe_subscription = ${sub.id},
                   stripe_customer = COALESCE(stripe_customer, ${sub.customer}), trial_used = trial_used OR ${sub.status === "trialing" || !!sub.trial_end} WHERE id = ${userId}`
  } else {
    await db().sql`UPDATE users SET plus_until = LEAST(COALESCE(plus_until, NOW()), NOW()), stripe_subscription = NULL WHERE id = ${userId} AND stripe_subscription = ${sub.id}`
  }
}

export default async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 })
  const body = await req.text()
  if (!(await verifyWebhook(body, req.headers.get("stripe-signature")))) return new Response("bad signature", { status: 400 })
  const ev = JSON.parse(body)
  const [fresh] = await db().sql<any>`INSERT INTO stripe_events (id, type) VALUES (${ev.id}, ${ev.type}) ON CONFLICT DO NOTHING RETURNING id`
  if (!fresh) return ok()
  try {
    const o = ev.data.object
    if (ev.type === "checkout.session.completed") {
      const userId = await userFor(o)
      if (!userId) return ok()
      if (o.customer) await db().sql`UPDATE users SET stripe_customer = ${o.customer} WHERE id = ${userId}`
      if (o.mode === "payment" && o.metadata?.plan === "founding" && o.payment_status === "paid" && o.amount_total >= FOUNDING_AMOUNT) {
        let no: number | null = null
        for (let attempt = 0; attempt < 5 && !no; attempt++) {
          try {
            const [r] = await db().sql<any>`UPDATE users SET plus_kind = 'founding', plus_until = NULL,
              founding_no = COALESCE(founding_no, (SELECT COALESCE(MAX(founding_no), 0) + 1 FROM users)) WHERE id = ${userId} RETURNING founding_no`
            no = r?.founding_no ?? null
          } catch { /* two at once: try the next number */ }
        }
        // a monthly or yearly plan isn't needed any more: stop it at the end of the period
        const [u] = await db().sql<any>`SELECT stripe_subscription FROM users WHERE id = ${userId}`
        if (u?.stripe_subscription) await stripe(`subscriptions/${u.stripe_subscription}`, { cancel_at_period_end: "true" }).catch(() => {})
        await welcome(userId, "founding", no ?? undefined)
      } else if (o.mode === "subscription" && o.subscription) {
        const sub = await stripe(`subscriptions/${o.subscription}`)
        await applySubscription({ ...sub, metadata: { ...(sub.metadata || {}), user_id: sub.metadata?.user_id || userId } })
        await welcome(userId, sub.status === "trialing" ? "trial" : "active")
      }
    } else if (ev.type.startsWith("customer.subscription.")) {
      await applySubscription(o)
    }
  } catch (e) {
    // let Stripe retry: forget we saw it
    await db().sql`DELETE FROM stripe_events WHERE id = ${ev.id}`
    console.error("webhook", ev.type, e)
    return new Response("error", { status: 500 })
  }
  return ok()
}

export const config: Config = { path: "/api/stripe-webhook" }
