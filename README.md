# Runway 24 Live

Live airport traffic plus a 24-hour timelapse replay of every arrival and departure. Built for plane spotters. Starts with Auckland (AKL) and Wellington (WLG).

## How it works

- **Live map:** the browser polls `/api/adsb/...`, which the Netlify CDN proxies to the free [adsb.lol](https://adsb.lol) API (see `netlify.toml`). This uses no function compute.
- **Collector:** `netlify/functions/collect.mts` is a scheduled function that runs every minute. It saves one snapshot per airport into Netlify Blobs, one blob per airport per UTC hour, and keeps 26 hours.
- **Replay API:** `netlify/functions/replay.mts` lists the stored hours (`/api/replay/AKL`) and serves each hour (`/api/replay/AKL/2026-11-29T03`).
- **Front end:** `public/` contains a Leaflet map on OpenFreeMap tiles. Arrivals, departures and the runway in use are worked out in the browser (`public/app.js`).
- **Privacy:** aircraft flagged PIA or LADD (owners who've opted out of tracking) are dropped, as are ground vehicles.

- **Clicked aircraft:** the route comes from [adsbdb.com](https://www.adsbdb.com) (by callsign), and the flight path since take-off comes from adsb.lol's trace API (proxied at `/api/trace/<hex>`).
- **Satellite:** NZ aerial imagery from [LINZ Basemaps](https://basemaps.linz.govt.nz) (CC BY 4.0). Put a LINZ *developer* key in `public/config.js`. Without one, the site uses the dark map only.
- **Spotting locations:** in `public/app.js` (`SPOTS`); positions via spotterguide.net.

To add an airport, add it to `netlify/lib/airports.mts` and the `AIRPORTS` object in `public/app.js`.

## Local development

```
npm install
node dev/record.mts   # records live data to dev/data/ every 10 s
node dev/server.mts   # http://localhost:8888, serves the site and the same /api routes
```

Flight data © adsb.lol contributors, ODbL. Map © OpenFreeMap, OpenMapTiles, OpenStreetMap contributors.
