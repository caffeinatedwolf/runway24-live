import { db } from "./auth.mts"
import { AIRPORTS } from "./airports.mts"

// Where does this flight really land? Published routes (adsbdb) are sometimes wrong: ANZ240 is listed as
// Sydney to Wellington but lands in Christchurch. Our own daily records (airframe_days) know which of our
// airports each callsign has actually been seen landing at. Used by alerts and the live map's flight card.
//
// Rule, kept careful: only correct a published destination that is one of OUR airports, where this callsign
// has not been seen at all in the last 14 days, but has landed at another of our airports. Otherwise null.

export async function seenAt(cs: string): Promise<Record<string, number>> {
  if (!cs || cs.length < 3) return {}
  const rows = await db().sql<any>`
    SELECT airport, SUM(arrivals)::int AS arrivals, COUNT(*)::int AS days FROM airframe_days
    WHERE day >= CURRENT_DATE - 14 AND (',' || callsigns || ',') LIKE ${"%," + cs.toUpperCase() + ",%"}
    GROUP BY airport`
  const out: Record<string, number> = {}
  for (const r of rows) out[r.airport] = r.arrivals
  return out
}

export async function landsInstead(cs: string, publishedDest: string | null | undefined): Promise<string | null> {
  if (!publishedDest || !AIRPORTS[publishedDest]) return null
  const seen = await seenAt(cs).catch(() => ({} as Record<string, number>))
  if (seen[publishedDest] !== undefined) return null // seen there, the published route may well be right
  const best = Object.entries(seen).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0]
  return best ? best[0] : null
}
