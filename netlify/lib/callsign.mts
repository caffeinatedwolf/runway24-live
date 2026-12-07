// Spotter callsigns: an approved word + a two-digit number (e.g. FALCON24, KIWI07). No free typing, so nothing rude
// can be made. Numbers with known bad meanings are blocked. First come, first served; the founder can reset any one.
export const CALLSIGN_WORDS = [
  // birds
  "ALBATROSS", "BITTERN", "CONDOR", "EAGLE", "FALCON", "FANTAIL", "GANNET", "GODWIT", "HAWK", "HERON", "KAKA", "KAKAPO",
  "KEA", "KERERU", "KESTREL", "KIWI", "KOKAKO", "KOTUKU", "MERLIN", "OSPREY", "OWL", "PELICAN", "PIPIT", "PUKEKO",
  "RAVEN", "ROBIN", "RURU", "SKUA", "SPARROW", "STARLING", "SWALLOW", "SWIFT", "TAKAHE", "TERN", "TIEKE", "TUI",
  "WEKA", "WREN", "MAGPIE", "KINGFISHER", "PETREL", "SHEARWATER", "PLOVER", "OYSTERCATCHER", "KAHU", "KAREAREA",
  // sky and weather
  "AURORA", "BREEZE", "CIRRUS", "CLOUD", "COMET", "CONTRAIL", "CUMULUS", "DAWN", "DUSK", "GALE", "HALO", "HORIZON",
  "JETSTREAM", "LIGHTNING", "METEOR", "MISTRAL", "MONSOON", "NIMBUS", "NORTHERLY", "ORBIT", "RAINBOW", "SOLAR", "SKY",
  "SOUTHERLY", "STARDUST", "STORM", "STRATUS", "SUNRISE", "SUNSET", "THUNDER", "TRADEWIND", "TWILIGHT", "VORTEX",
  "WESTERLY", "ZEPHYR", "NOVA", "POLARIS", "SIRIUS", "VEGA", "ORION", "PLEIADES", "MATARIKI", "SOUTHERNCROSS",
  // flying words
  "AILERON", "APPROACH", "BEACON", "CAPTAIN", "CHOCKS", "CLIMB", "CRUISE", "FINALS", "FLAPS", "FLARE", "GLIDE",
  "GLIDEPATH", "HEADING", "HOLDING", "JETWASH", "LANDING", "LIFTOFF", "MACH", "NAVAID", "PILOT", "PITOT", "PROP",
  "ROTATE", "RUDDER", "RUNWAY", "SQUAWK", "SLIPSTREAM", "SPEEDBRAKE", "TAILWIND", "TAKEOFF", "TAXI", "THROTTLE",
  "THRUST", "TOUCHDOWN", "TRIM", "TURBINE", "UPWIND", "VECTOR", "WAYPOINT", "WINGLET", "WINGTIP", "YOKE", "AIRSPEED",
  "ALTITUDE", "AVGEEK", "CROSSWIND", "DOWNWIND", "FLIGHTDECK", "GROUNDSPEED", "HANGAR", "JUMPSEAT", "LOGBOOK",
  "SPOTTER", "TAILFIN", "WINDSOCK", "ZOOMLENS", "SHUTTER", "TELEPHOTO",
  // places and nature (NZ and beyond)
  "AORAKI", "COOK", "FIORD", "GLACIER", "HARBOUR", "ISLAND", "KAURI", "KOWHAI", "LAGOON", "MANUKA", "PEAK", "POHUTUKAWA",
  "RATA", "REEF", "RIDGE", "RIMU", "RIVER", "SUMMIT", "TASMAN", "TOTARA", "VOLCANO", "WAKA", "FERN", "SILVERFERN",
  "MANAWATU", "TARARUA", "RUAHINE", "CANTERBURY", "WAIKATO", "OTAGO", "FIORDLAND", "PACIFIC", "OCEAN", "CORAL",
  // fun
  "ROCKET", "JETSET", "BOOMERANG", "DRAGONFLY", "FIREFLY", "SPITFIRE", "MUSTANG", "HURRICANE", "SKYHAWK", "STRIKEMASTER",
  "DAKOTA", "CATALINA", "SUNDERLAND", "MOSQUITO", "HERCULES", "GLOBEMASTER", "ORION", "SEASPRITE", "IROQUOIS",
  "CONCORDE", "JUMBO", "DREAMLINER", "SUPERJUMBO", "TURBOPROP", "BIPLANE", "TIGERMOTH", "GYRO", "ZEPPELIN", "BLIMP",
]
// unique, upper case, letters only
export const WORDS = [...new Set(CALLSIGN_WORDS.map((w) => w.toUpperCase()).filter((w) => /^[A-Z]{3,13}$/.test(w)))].sort()
// numbers with known hateful or rude meanings
export const BLOCKED_NUMBERS = new Set([14, 18, 69, 88])
export const NUMBERS = Array.from({ length: 99 }, (_, i) => i + 1).filter((n) => !BLOCKED_NUMBERS.has(n))
export const fmtNum = (n: number) => String(n).padStart(2, "0")

export function makeCallsign(word: unknown, num: unknown): string | null {
  const w = String(word || "").toUpperCase(), n = Number(num)
  if (!WORDS.includes(w) || !Number.isInteger(n) || !NUMBERS.includes(n)) return null
  return `${w}${fmtNum(n)}`
}

// The founder is MAVERICK: no number, and nobody else can have it (it isn't in the word list).
export const FOUNDER_CALLSIGN = "MAVERICK"
