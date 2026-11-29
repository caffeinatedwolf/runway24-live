import type { Config } from "@netlify/functions"
import { refreshDailySummaries } from "../lib/daily.mts"

// Hourly: summarise each airport's local day (movements, airlines, types, rarest) for Airport Wrapped.
// Kept separate from the every-minute recorder so neither run gets close to its time limit.
export default async () => {
  await refreshDailySummaries()
}

export const config: Config = { schedule: "20 * * * *" }
