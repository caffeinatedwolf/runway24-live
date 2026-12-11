// Airports the collector records. lat/lon is the airport reference point.
// radiusNm is the area pulled from adsb.lol (nautical miles).
// runways: one entry per runway strip; `bearing` is the approximate true
// bearing of the lower-numbered end, used only to label which way it's in use.
export type Airport = {
  code: string
  icao: string
  name: string
  lat: number
  lon: number
  radiusNm: number
  elev?: number // field elevation, feet
  alertNm?: number // area scanned for inbound alerts (default 250 nm, the adsb.lol maximum)
  tz: string
  zoom: number
  runways: { ends: [string, string]; bearing: number }[]
}

export const AIRPORTS: Record<string, Airport> = {
  AKL: {
    code: "AKL", elev: 23,
    icao: "NZAA",
    name: "Auckland",
    lat: -37.0081,
    lon: 174.7917,
    radiusNm: 25,
    tz: "Pacific/Auckland",
    zoom: 11,
    runways: [{ ends: ["05R", "23L"], bearing: 72 }],
  },
  WLG: {
    code: "WLG", elev: 41,
    icao: "NZWN",
    name: "Wellington",
    lat: -41.3272,
    lon: 174.8053,
    radiusNm: 20,
    tz: "Pacific/Auckland",
    zoom: 11,
    runways: [{ ends: ["16", "34"], bearing: 183 }],
  },
  CHC: {
    code: "CHC", elev: 123,
    icao: "NZCH",
    name: "Christchurch",
    lat: -43.4890,
    lon: 172.5321,
    radiusNm: 20,
    tz: "Pacific/Auckland",
    zoom: 11,
    runways: [{ ends: ["02", "20"], bearing: 41 }, { ends: ["11", "29"], bearing: 131 }],
  },
  PMR: {
    code: "PMR", elev: 151,
    icao: "NZPM",
    name: "Palmerston North",
    lat: -40.3206,
    lon: 175.6170,
    radiusNm: 20,
    tz: "Pacific/Auckland",
    zoom: 12,
    runways: [{ ends: ["07", "25"], bearing: 90 }],
  },
  LAX: {
    code: "LAX", elev: 125,
    icao: "KLAX",
    name: "Los Angeles",
    lat: 33.9425,
    lon: -118.4081,
    radiusNm: 12, // tighter than NZ: 25 nm would also take in Long Beach, Burbank and Santa Monica
    alertNm: 150, // LA airspace is dense; 150 nm still gives ~25 min warning
    tz: "America/Los_Angeles",
    zoom: 12,
    runways: [
      { ends: ["06L", "24R"], bearing: 83 },
      { ends: ["06R", "24L"], bearing: 83 },
      { ends: ["07L", "25R"], bearing: 83 },
      { ends: ["07R", "25L"], bearing: 83 },
    ],
  },
  SYD: {
    code: "SYD", elev: 21, icao: "YSSY", name: "Sydney", lat: -33.9461, lon: 151.1772, radiusNm: 20, tz: "Australia/Sydney", zoom: 12,
    runways: [{ ends: ["16R", "34L"], bearing: 168 }, { ends: ["16L", "34R"], bearing: 168 }, { ends: ["07", "25"], bearing: 74 }],
  },
  MEL: {
    code: "MEL", elev: 434, icao: "YMML", name: "Melbourne", lat: -37.6690, lon: 144.8410, radiusNm: 20, tz: "Australia/Melbourne", zoom: 12,
    runways: [{ ends: ["16", "34"], bearing: 171 }, { ends: ["09", "27"], bearing: 94 }],
  },
  BNE: {
    code: "BNE", elev: 13, icao: "YBBN", name: "Brisbane", lat: -27.3842, lon: 153.1175, radiusNm: 20, tz: "Australia/Brisbane", zoom: 12,
    runways: [{ ends: ["01R", "19L"], bearing: 27 }, { ends: ["01L", "19R"], bearing: 27 }],
  },
  PER: {
    code: "PER", elev: 67, icao: "YPPH", name: "Perth", lat: -31.9403, lon: 115.9669, radiusNm: 20, tz: "Australia/Perth", zoom: 12,
    runways: [{ ends: ["03", "21"], bearing: 14 }, { ends: ["06", "24"], bearing: 59 }],
  },
  SFO: {
    code: "SFO", elev: 13, icao: "KSFO", name: "San Francisco", lat: 37.6198, lon: -122.3748,
    radiusNm: 10, // Oakland is only 9 nm away
    alertNm: 150, tz: "America/Los_Angeles", zoom: 13,
    runways: [
      { ends: ["28L", "10R"], bearing: 298 }, { ends: ["28R", "10L"], bearing: 298 },
      { ends: ["01L", "19R"], bearing: 28 }, { ends: ["01R", "19L"], bearing: 28 },
    ],
  },
  LHR: {
    code: "LHR", elev: 83, icao: "EGLL", name: "London Heathrow", lat: 51.4700, lon: -0.4543, radiusNm: 15, tz: "Europe/London", zoom: 12,
    runways: [{ ends: ["09L", "27R"], bearing: 90 }, { ends: ["09R", "27L"], bearing: 90 }],
  },
  AMS: {
    code: "AMS", elev: -11, icao: "EHAM", name: "Amsterdam Schiphol", lat: 52.3086, lon: 4.7639, radiusNm: 15, tz: "Europe/Amsterdam", zoom: 12,
    runways: [
      { ends: ["18R", "36L"], bearing: 183 }, { ends: ["18C", "36C"], bearing: 183 }, { ends: ["18L", "36R"], bearing: 183 },
      { ends: ["06", "24"], bearing: 58 }, { ends: ["09", "27"], bearing: 87 }, { ends: ["04", "22"], bearing: 41 },
    ],
  },
  SAN: {
    code: "SAN", elev: 17, icao: "KSAN", name: "San Diego", lat: 32.7336, lon: -117.1900, radiusNm: 12, tz: "America/Los_Angeles", zoom: 13,
    runways: [{ ends: ["09", "27"], bearing: 106 }],
  },
  BUR: {
    code: "BUR", elev: 778, icao: "KBUR", name: "Burbank", lat: 34.2028, lon: -118.3581, radiusNm: 12, tz: "America/Los_Angeles", zoom: 13,
    runways: [{ ends: ["08", "26"], bearing: 91 }, { ends: ["15", "33"], bearing: 167 }],
  },
  DEN: {
    code: "DEN", elev: 5431, icao: "KDEN", name: "Denver", lat: 39.8600, lon: -104.6738, radiusNm: 18, tz: "America/Denver", zoom: 12,
    runways: [{ ends: ["07", "25"], bearing: 90 }, { ends: ["08", "26"], bearing: 91 }, { ends: ["16L", "34R"], bearing: 180 }, { ends: ["16R", "34L"], bearing: 181 }, { ends: ["17L", "35R"], bearing: 181 }, { ends: ["17R", "35L"], bearing: 181 }],
  },
  DFW: {
    code: "DFW", elev: 607, icao: "KDFW", name: "Dallas/Fort Worth", lat: 32.8968, lon: -97.0380, radiusNm: 18, tz: "America/Chicago", zoom: 12,
    runways: [{ ends: ["13L", "31R"], bearing: 135 }, { ends: ["13R", "31L"], bearing: 139 }, { ends: ["17C", "35C"], bearing: 180 }, { ends: ["17L", "35R"], bearing: 180 }, { ends: ["17R", "35L"], bearing: 180 }, { ends: ["18L", "36R"], bearing: 180 }, { ends: ["18R", "36L"], bearing: 180 }],
  },
  JFK: {
    code: "JFK", elev: 13, icao: "KJFK", name: "New York JFK", lat: 40.6394, lon: -73.7793, radiusNm: 15, tz: "America/New_York", zoom: 12,
    runways: [{ ends: ["04L", "22R"], bearing: 31 }, { ends: ["04R", "22L"], bearing: 31 }, { ends: ["13L", "31R"], bearing: 121 }, { ends: ["13R", "31L"], bearing: 121 }],
  },
  ATL: {
    code: "ATL", elev: 1026, icao: "KATL", name: "Atlanta", lat: 33.6367, lon: -84.4281, radiusNm: 15, tz: "America/New_York", zoom: 12,
    runways: [{ ends: ["08L", "26R"], bearing: 90 }, { ends: ["08R", "26L"], bearing: 90 }, { ends: ["09L", "27R"], bearing: 90 }, { ends: ["09R", "27L"], bearing: 90 }, { ends: ["10", "28"], bearing: 90 }],
  },
  MAN: {
    code: "MAN", elev: 257, icao: "EGCC", name: "Manchester", lat: 53.3494, lon: -2.2795, radiusNm: 15, tz: "Europe/London", zoom: 12,
    runways: [{ ends: ["05L", "23R"], bearing: 51 }, { ends: ["05R", "23L"], bearing: 51 }],
  },
  SEA: {
    code: "SEA", elev: 433, icao: "KSEA", name: "Seattle", lat: 47.4479, lon: -122.3103,
    radiusNm: 10, // Boeing Field is 5 nm north, so its traffic shows too
    tz: "America/Los_Angeles", zoom: 12,
    runways: [{ ends: ["16L", "34R"], bearing: 180 }, { ends: ["16C", "34C"], bearing: 180 }, { ends: ["16R", "34L"], bearing: 180 }],
  },
  LAS: {
    code: "LAS", elev: 2181, icao: "KLAS", name: "Las Vegas", lat: 36.0834, lon: -115.1518, radiusNm: 10, tz: "America/Los_Angeles", zoom: 12,
    runways: [{ ends: ["01L", "19R"], bearing: 25 }, { ends: ["01R", "19L"], bearing: 25 }, { ends: ["08L", "26R"], bearing: 90 }, { ends: ["08R", "26L"], bearing: 90 }],
  },
  WSI: {
    code: "WSI", elev: 262, icao: "YSWS", name: "Western Sydney", lat: -33.8835, lon: 150.7130,
    radiusNm: 10, // Sydney (SYD) is 23 nm east and has its own page
    tz: "Australia/Sydney", zoom: 12,
    runways: [{ ends: ["05", "23"], bearing: 60 }],
  },
}

export const ATTRIBUTION = "Flight data © adsb.lol contributors (ODbL)"
