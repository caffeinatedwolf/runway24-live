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

// Colourway for each airport (0 Midnight blue, 1 Pine green, 2 Holly red, 3 Gold star, 4 Frost), set by the order
// they actually go public on Christmas Day so two in a row never match.
export const XMAS_SCHEME = { AKL: 0, SYD: 1, WLG: 2, BNE: 3, MEL: 4, PMR: 0, PER: 1, CHC: 2, AMS: 3, LHR: 4, MAN: 0, JFK: 1, DFW: 2, DEN: 3, ATL: 4, LAX: 0, SFO: 1, SAN: 2, BUR: 3 }
