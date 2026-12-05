import type { Config } from "@netlify/functions"
import { refreshDailySummaries } from "../lib/daily.mts"
import { rollupVisits } from "../lib/visits.mts"
import { birthdayShorts } from "../lib/birthday.mts"

// Hourly: summarise each airport's local day (movements, airlines, types, rarest) for Airport Wrapped.
// Kept separate from the every-minute recorder so neither run gets close to its time limit.
export default async () => {
  await refreshDailySummaries()
  // also hourly, while the database is awake anyway
  await rollupVisits().catch((e) => console.error("visits rollup", e))
  await birthdayShorts().catch((e) => console.error("birthday shorts", e))
}

export const config: Config = { schedule: "20 * * * *" }
