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
    zoom: 11,
    runways: [{ ends: ["16", "34"], bearing: 183 }],
  },
}

export const ATTRIBUTION = "Flight data © adsb.lol contributors (ODbL)"
