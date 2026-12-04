import { db, type User } from "./auth.mts"

// Runway 24 Plus membership.
// Stripe will set plus_kind / plus_until on the account (monthly, yearly; founding = lifetime).
// Until Stripe is switched on, PLUS_EMAILS (a Netlify environment variable, comma separated)
// gives Plus free to the people listed, e.g. Dave for testing.
export type Plus = { active: boolean; kind: string | null; until: string | null; founding: number | null }

export async function plusOf(user: User | null): Promise<Plus> {
  const none = { active: false, kind: null, until: null, founding: null }
  if (!user) return none
  const comp = (Netlify.env.get("PLUS_EMAILS") || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean)
  const [row] = await db().sql<any>`SELECT plus_kind, plus_until, founding_no FROM users WHERE id = ${user.id}`
  const kind: string | null = row?.plus_kind ?? null
  const until: string | null = row?.plus_until ? new Date(row.plus_until).toISOString() : null
  const founding = row?.founding_no ?? null
  const paid = kind === "founding" || kind === "comp" || (!!until && new Date(until).getTime() > Date.now())
  if (paid) return { active: true, kind, until, founding }
  if (comp.includes(user.email.toLowerCase())) return { active: true, kind: "comp", until: null, founding }
  return { ...none, founding }
}

// ---------- GitHub Actions OIDC: proves a call comes from this repository's own workflow ----------
const ISSUER = "https://token.actions.githubusercontent.com"
const REPO = "caffeinatedwolf/runway24-live"
let jwks: { at: number; keys: any[] } | null = null
async function githubKeys(force = false) {
  if (!jwks || force || Date.now() - jwks.at > 3600_000) {
    const r = await fetch(`${ISSUER}/.well-known/jwks`, { signal: AbortSignal.timeout(5000) })
    jwks = { at: Date.now(), keys: (await r.json()).keys }
  }
  return jwks.keys
}
const unb64 = (s: string) => Buffer.from(s, "base64url")

export async function fromOurWorkflow(req: Request, workflowFile: string): Promise<boolean> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")
  const [h, p, sig] = token.split(".")
  if (!h || !p || !sig) return false
  try {
    const header = JSON.parse(unb64(h).toString()), claims = JSON.parse(unb64(p).toString())
    if (header.alg !== "RS256") return false
    let jwk = (await githubKeys()).find((k) => k.kid === header.kid)
    if (!jwk) jwk = (await githubKeys(true)).find((k) => k.kid === header.kid)
    if (!jwk) return false
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"])
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64(sig), new TextEncoder().encode(`${h}.${p}`))
    const now = Date.now() / 1000
    return ok && claims.iss === ISSUER && claims.aud === "runway24.live" && claims.repository === REPO
      && claims.exp > now && claims.nbf <= now + 60
      && String(claims.workflow_ref || "").startsWith(`${REPO}/.github/workflows/${workflowFile}@refs/heads/main`)
  } catch {
    return false
  }
}

export async function dispatchWorkflow(workflowFile: string, inputs: Record<string, string>): Promise<string | null> {
  const token = Netlify.env.get("GITHUB_DISPATCH_TOKEN")
  if (!token) return "not set up"
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${workflowFile}/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "runway24.live", "content-type": "application/json" },
    body: JSON.stringify({ ref: "main", inputs }),
  })
  if (r.ok) return null
  console.error("dispatch failed", r.status, (await r.text()).slice(0, 300))
  return `GitHub ${r.status}`
}
