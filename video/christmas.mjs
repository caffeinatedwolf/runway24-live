// Christmas Eve Shorts: one for every airport, made the morning after its own Christmas Eve.
// The recorder keeps 32 hours, so each airport's 24 Dec has to be rendered by about 8 am local on the 25th.
// That means airports sharing a time zone are made together (all four NZ airports at once), and the videos
// are then scheduled to go public a few hours apart, from 7 am local on Christmas morning.
// NZ is first: Christmas Eve finishes here before anywhere else.
export const XMAS_ORDER = [
  "AKL", "WLG", "PMR", "CHC", // New Zealand
  "SYD", "MEL", "BNE", "PER", // Australia
  "AMS", "LHR", "MAN", // Europe
  "JFK", "ATL", "DFW", "DEN", // US east and centre
  "LAX", "SFO", "SAN", "BUR", // US west
]
export const XMAS_YEAR = 2026
export const PUBLISH_FROM_HOUR = 7 // 7 am local on Christmas Day
export const PUBLISH_GAP_MIN = 150 // then every 2.5 hours for airports made in the same batch
