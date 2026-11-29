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
  alertNm?: number // area scanned for inbound alerts (default 250 nm, the adsb.lol maximum)
  tz: string
  zoom: number
  runways: { ends: [string, string]; bearing: number }[]
}

export const AIRPORTS: Record<string, Airport> = {
  AKL: {
    code: "AKL",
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
    code: "WLG",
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
    code: "CHC",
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
    code: "PMR",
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
    code: "LAX",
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
}

export const ATTRIBUTION = "Flight data © adsb.lol contributors (ODbL)"
