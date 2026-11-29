import { getStore } from "@netlify/blobs"
import { getDatabase } from "@netlify/database"

// Sessions: a signed cookie "r24s" = base64url({u: userId, e: expiry}).signature
// The signing secret lives in Blobs, created on first use, so nobody has to handle it.
const COOKIE = "r24s"
const SESSION_DAYS = 60

let secretPromise: Promise<CryptoKey> | null = null
async function key(): Promise<CryptoKey> {
  secretPromise ??= (async () => {
    const store = getStore({ name: "secrets", consistency: "strong" })
    let secret = Netlify.env.get("SESSION_SECRET") || ((await store.get("session")) as string | null)
    if (!secret) {
      const b = new Uint8Array(32)
      crypto.getRandomValues(b)
      secret = Buffer.from(b).toString("base64url")
      const { modified } = await store.set("session", secret, { onlyIfNew: true })
      if (!modified) secret = (await store.get("session")) as string
    }
    return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"])
  })()
  return secretPromise
}

const b64 = (buf: ArrayBuffer | Uint8Array) => Buffer.from(buf as ArrayBuffer).toString("base64url")

export async function sessionCookie(userId: number): Promise<string> {
  const payload = b64(new TextEncoder().encode(JSON.stringify({ u: userId, e: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 })))
  const sig = b64(await crypto.subtle.sign("HMAC", await key(), new TextEncoder().encode(payload)))
  return `${COOKIE}=${payload}.${sig}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`

export async function sessionUserId(req: Request): Promise<number | null> {
  const raw = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))
  if (!raw) return null
  const [payload, sig] = raw.slice(COOKIE.length + 1).split(".")
  if (!payload || !sig) return null
  const ok = await crypto.subtle.verify("HMAC", await key(), Buffer.from(sig, "base64url"), new TextEncoder().encode(payload))
  if (!ok) return null
  try {
    const { u, e } = JSON.parse(Buffer.from(payload, "base64url").toString())
    return e > Date.now() / 1000 ? Number(u) : null
  } catch {
    return null
  }
}

export type User = { id: number; email: string; name: string | null; provider: string }
let dbInstance: ReturnType<typeof getDatabase> | null = null
export const db = () => (dbInstance ??= getDatabase())

export async function currentUser(req: Request): Promise<User | null> {
  const id = await sessionUserId(req)
  if (!id) return null
  const [u] = await db().sql<User>`SELECT id, email, name, provider FROM users WHERE id = ${id}`
  return u ?? null
}

export async function upsertUser(email: string, provider: string, name?: string | null): Promise<User> {
  const [u] = await db().sql<User>`
    INSERT INTO users (email, provider, name, last_login) VALUES (${email}, ${provider}, ${name ?? null}, NOW())
    ON CONFLICT (email) DO UPDATE SET last_login = NOW(), name = COALESCE(users.name, EXCLUDED.name)
    RETURNING id, email, name, provider`
  return u
}

export async function sha256(s: string) {
  return b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))
}

// Only allow redirects back into our own site.
export function safeNext(next: unknown): string {
  const n = String(next || "")
  return n.startsWith("/") && !n.startsWith("//") ? n.slice(0, 300) : "/hangar.html"
}
