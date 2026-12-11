/* Runway 24 Live – front end */
(() => {
  "use strict";

  const CFG = window.R24_CONFIG || {};
  let R = null; // rarity module, loaded below
  const rarityReady = import("/rarity.mjs").then((m) => (R = m));

  // Keep in step with netlify/lib/airports.mts.
  // Runway ends: a = lower-numbered threshold, b = the other; hdg = true heading landing on end a.
  // Thresholds from OurAirports (public domain).
  const AIRPORTS = {
    AKL: {
      code: "AKL", name: "Auckland", lat: -37.0081, lon: 174.7917, radiusNm: 25, zoom: 12,
      runways: [{ ends: ["05R", "23L"], a: [-37.017101, 174.766998], b: [-37.006656, 174.805742], hdg: 72 }],
    },
    WLG: {
      code: "WLG", name: "Wellington", lat: -41.3272, lon: 174.8053, radiusNm: 20, zoom: 13,
      runways: [{ ends: ["16", "34"], a: [-41.317458, 174.807532], b: [-41.335902, 174.806299], hdg: 183 }],
    },
    CHC: {
      code: "CHC", name: "Christchurch", lat: -43.4890, lon: 172.5321, radiusNm: 20, zoom: 12,
      runways: [
        { ends: ["02", "20"], a: [-43.497601, 172.522003], b: [-43.474989, 172.548286], hdg: 41 },
        { ends: ["11", "29"], a: [-43.484278, 172.524414], b: [-43.494381, 172.540883], hdg: 131 },
      ],
    },
    PMR: {
      code: "PMR", name: "Palmerston North", lat: -40.3206, lon: 175.6170, radiusNm: 20, zoom: 13,
      runways: [{ ends: ["07", "25"], a: [-40.3201, 175.6030], b: [-40.3201, 175.6260], hdg: 90 }],
    },
    LAX: {
      code: "LAX", name: "Los Angeles", tz: "America/Los_Angeles", lat: 33.9425, lon: -118.4081, radiusNm: 12, zoom: 13,
      runways: [
        { ends: ["06L", "24R"], a: [33.949119, -118.431187], b: [33.952112, -118.401954], hdg: 83 },
        { ends: ["06R", "24L"], a: [33.94682, -118.434693], b: [33.95047, -118.399063], hdg: 83 },
        { ends: ["07L", "25R"], a: [33.935556, -118.422089], b: [33.939881, -118.379794], hdg: 83 },
        { ends: ["07R", "25L"], a: [33.933659, -118.419074], b: [33.937371, -118.3827], hdg: 83 },
      ],
    },
    SYD: {
      code: "SYD", name: "Sydney", tz: "Australia/Sydney", lat: -33.9461, lon: 151.1772, radiusNm: 20, zoom: 13,
      runways: [
        { ends: ["16R", "34L"], a: [-33.929343, 151.17159], b: [-33.964267, 151.180646], hdg: 168 },
        { ends: ["16L", "34R"], a: [-33.949601, 151.188322], b: [-33.9711, 151.194], hdg: 168 },
        { ends: ["07", "25"], a: [-33.943747, 151.163596], b: [-33.9375, 151.190002], hdg: 74 },
      ],
    },
    MEL: {
      code: "MEL", name: "Melbourne", tz: "Australia/Melbourne", lat: -37.6690, lon: 144.8410, radiusNm: 20, zoom: 13,
      runways: [
        { ends: ["16", "34"], a: [-37.653198, 144.835007], b: [-37.685798, 144.841], hdg: 171 },
        { ends: ["09", "27"], a: [-37.660738, 144.822262], b: [-37.6623, 144.848007], hdg: 94 },
      ],
    },
    BNE: {
      code: "BNE", name: "Brisbane", tz: "Australia/Brisbane", lat: -27.3842, lon: 153.1175, radiusNm: 20, zoom: 13,
      runways: [
        { ends: ["01R", "19L"], a: [-27.403322, 153.117944], b: [-27.374654, 153.134324], hdg: 27 },
        { ends: ["01L", "19R"], a: [-27.383096, 153.106741], b: [-27.3566, 153.121994], hdg: 27 },
      ],
    },
    PER: {
      code: "PER", name: "Perth", tz: "Australia/Perth", lat: -31.9403, lon: 115.9669, radiusNm: 20, zoom: 13,
      runways: [
        { ends: ["03", "21"], a: [-31.958719, 115.959697], b: [-31.928592, 115.96847], hdg: 14 },
        { ends: ["06", "24"], a: [-31.940968, 115.959226], b: [-31.930901, 115.978996], hdg: 59 },
      ],
    },
    SFO: {
      code: "SFO", name: "San Francisco", tz: "America/Los_Angeles", lat: 37.6198, lon: -122.3748, radiusNm: 10, zoom: 14,
      runways: [
        { ends: ["10L", "28R"], a: [37.628742, -122.39341], b: [37.613538, -122.35716], hdg: 118 },
        { ends: ["10R", "28L"], a: [37.626298, -122.393124], b: [37.61172, -122.358367], hdg: 118 },
        { ends: ["01L", "19R"], a: [37.607898, -122.38295], b: [37.626476, -122.37063], hdg: 28 },
        { ends: ["01R", "19L"], a: [37.606333, -122.381061], b: [37.627346, -122.367124], hdg: 28 },
      ],
    },
    LHR: {
      code: "LHR", name: "London Heathrow", tz: "Europe/London", lat: 51.4700, lon: -0.4543, radiusNm: 15, zoom: 13,
      runways: [
        { ends: ["09L", "27R"], a: [51.47749, -0.489439], b: [51.477681, -0.433227], hdg: 90 },
        { ends: ["09R", "27L"], a: [51.46478, -0.486808], b: [51.464957, -0.434048], hdg: 90 },
      ],
    },
    AMS: {
      code: "AMS", name: "Amsterdam Schiphol", tz: "Europe/Amsterdam", lat: 52.3086, lon: 4.7639, radiusNm: 15, zoom: 12,
      runways: [
        { ends: ["18R", "36L"], a: [52.362701, 4.71193], b: [52.328602, 4.70884], hdg: 183 },
        { ends: ["18C", "36C"], a: [52.331402, 4.74003], b: [52.3018, 4.7375], hdg: 183 },
        { ends: ["18L", "36R"], a: [52.321301, 4.77996], b: [52.290798, 4.77735], hdg: 183 },
        { ends: ["06", "24"], a: [52.287899, 4.73402], b: [52.3046, 4.77752], hdg: 58 },
        { ends: ["09", "27"], a: [52.316601, 4.74635], b: [52.318401, 4.79689], hdg: 87 },
        { ends: ["04", "22"], a: [52.3004, 4.78348], b: [52.313999, 4.80302], hdg: 41 },
      ],
    },
    SAN: {
      code: "SAN", name: "San Diego", tz: "America/Los_Angeles", lat: 32.7336, lon: -117.1900, radiusNm: 12, zoom: 14,
      runways: [
        { ends: ["09", "27"], a: [32.737129, -117.204371], b: [32.730004, -117.17499], hdg: 106 },
      ],
    },
    BUR: {
      code: "BUR", name: "Burbank", tz: "America/Los_Angeles", lat: 34.2028, lon: -118.3581, radiusNm: 12, zoom: 14,
      runways: [
        { ends: ["08", "26"], a: [34.197918, -118.369165], b: [34.197654, -118.349982], hdg: 91 },
        { ends: ["15", "33"], a: [34.212342, -118.360479], b: [34.193908, -118.355392], hdg: 167 },
      ],
    },
    DEN: {
      code: "DEN", name: "Denver", tz: "America/Denver", lat: 39.8600, lon: -104.6738, radiusNm: 18, zoom: 12,
      runways: [
        { ends: ["07", "25"], a: [39.840945, -104.726656], b: [39.840698, -104.683998], hdg: 90 },
        { ends: ["08", "26"], a: [39.877556, -104.66223], b: [39.877244, -104.619486], hdg: 91 },
        { ends: ["16L", "34R"], a: [39.896999, -104.686996], b: [39.864101, -104.686996], hdg: 180 },
        { ends: ["16R", "34L"], a: [39.895802, -104.695999], b: [39.851887, -104.696588], hdg: 181 },
        { ends: ["17L", "35R"], a: [39.864952, -104.641304], b: [39.83202, -104.64171], hdg: 181 },
        { ends: ["17R", "35L"], a: [39.861198, -104.660004], b: [39.828313, -104.660551], hdg: 181 },
      ],
    },
    DFW: {
      code: "DFW", name: "Dallas/Fort Worth", tz: "America/Chicago", lat: 32.8968, lon: -97.0380, radiusNm: 18, zoom: 12,
      runways: [
        { ends: ["13L", "31R"], a: [32.912601, -97.0215], b: [32.895, -97.000801], hdg: 135 },
        { ends: ["13R", "31L"], a: [32.909599, -97.083099], b: [32.890301, -97.063301], hdg: 139 },
        { ends: ["17C", "35C"], a: [32.915699, -97.026001], b: [32.878899, -97.026199], hdg: 180 },
        { ends: ["17L", "35R"], a: [32.8983, -97.009804], b: [32.875, -97.009903], hdg: 180 },
        { ends: ["17R", "35L"], a: [32.915699, -97.0299], b: [32.878899, -97.030098], hdg: 180 },
        { ends: ["18L", "36R"], a: [32.915798, -97.050697], b: [32.879002, -97.050903], hdg: 180 },
        { ends: ["18R", "36L"], a: [32.915798, -97.054604], b: [32.879002, -97.054802], hdg: 180 },
      ],
    },
    JFK: {
      code: "JFK", name: "New York JFK", tz: "America/New_York", lat: 40.6394, lon: -73.7793, radiusNm: 15, zoom: 13,
      runways: [
        { ends: ["04L", "22R"], a: [40.622002, -73.785599], b: [40.650509, -73.763322], hdg: 31 },
        { ends: ["04R", "22L"], a: [40.625401, -73.770302], b: [40.645199, -73.754898], hdg: 31 },
        { ends: ["13L", "31R"], a: [40.657799, -73.790199], b: [40.6437, -73.7593], hdg: 121 },
        { ends: ["13R", "31L"], a: [40.648399, -73.816704], b: [40.627899, -73.771599], hdg: 121 },
      ],
    },
    ATL: {
      code: "ATL", name: "Atlanta", tz: "America/New_York", lat: 33.6367, lon: -84.4281, radiusNm: 15, zoom: 13,
      runways: [
        { ends: ["08L", "26R"], a: [33.649502, -84.439003], b: [33.649502, -84.4095], hdg: 90 },
        { ends: ["08R", "26L"], a: [33.646801, -84.4384], b: [33.646801, -84.405502], hdg: 90 },
        { ends: ["09L", "27R"], a: [33.634701, -84.447998], b: [33.634703, -84.407266], hdg: 90 },
        { ends: ["09R", "27L"], a: [33.631802, -84.447998], b: [33.631802, -84.418404], hdg: 90 },
        { ends: ["10", "28"], a: [33.6203, -84.447899], b: [33.6203, -84.418297], hdg: 90 },
      ],
    },
    MAN: {
      code: "MAN", name: "Manchester", tz: "Europe/London", lat: 53.3494, lon: -2.2795, radiusNm: 15, zoom: 13,
      runways: [
        { ends: ["05L", "23R"], a: [53.3451, -2.29274], b: [53.3624, -2.25714], hdg: 51 },
        { ends: ["05R", "23L"], a: [53.332001, -2.31066], b: [53.349098, -2.27499], hdg: 51 },
      ],
    },
    SEA: {
      code: "SEA", name: "Seattle", tz: "America/Los_Angeles", lat: 47.4479, lon: -122.3103, radiusNm: 10, zoom: 13,
      runways: [
        { ends: ["16L", "34R"], a: [47.463799, -122.307999], b: [47.431198, -122.307999], hdg: 180 },
        { ends: ["16C", "34C"], a: [47.463799, -122.310997], b: [47.438, -122.310997], hdg: 180 },
        { ends: ["16R", "34L"], a: [47.463799, -122.318001], b: [47.440498, -122.318001], hdg: 180 },
      ],
    },
    LAS: {
      code: "LAS", name: "Las Vegas", tz: "America/Los_Angeles", lat: 36.0834, lon: -115.1518, radiusNm: 10, zoom: 13,
      runways: [
        { ends: ["01L", "19R"], a: [36.075327, -115.170364], b: [36.099663, -115.156434], hdg: 25 },
        { ends: ["01R", "19L"], a: [36.074167, -115.1675], b: [36.0985, -115.1535], hdg: 25 },
        { ends: ["08L", "26R"], a: [36.076333, -115.171333], b: [36.076333, -115.121], hdg: 90 },
        { ends: ["08R", "26L"], a: [36.073629, -115.161434], b: [36.0737, -115.125999], hdg: 90 },
      ],
    },
    WSI: {
      code: "WSI", name: "Western Sydney", tz: "Australia/Sydney", lat: -33.8835, lon: 150.7130, radiusNm: 10, zoom: 13,
      runways: [
        { ends: ["05", "23"], a: [-33.89057, 150.69862], b: [-33.87534, 150.72984], hdg: 60 },
      ],
    },
  };

  // Spotting locations live in spots.js (shared with the airport guides)
  const SPOTS = window.R24_SPOTS || {};

  const DEFAULT_TZ = "Pacific/Auckland";
  const LIVE_POLL_MS = 8000;
  const HISTORY_REFRESH_MS = 60000;
  const TRAIL_SECONDS = 600;
  const GAP_SECONDS = 180;
  const SEGMENT_GAP_SECONDS = 900;
  const NEAR_NM = 3;
  const LOW_FT = 400;
  const HIGH_FT = 1500;
  const APPROACH_NM = 10;

  const RARE_TYPES = new Set([
    "A388", "B744", "B748", "B74S", "B742", "A346", "A345", "A343", "A342", "A124", "A225", "AN12", "IL76", "C17", "C5M",
    "B52", "A400", "K35R", "KC2", "B703", "DC10", "MD11", "L101", "CONC", "A3ST", "BLCF", "B37M", "B762", "B763", "B764",
    "A332", "A333", "A339", "A359", "A35K", "B772", "B77L", "B77W", "B788", "B789", "B78X", "C130", "C30J", "P8", "E6", "B2", "CVLT", "CVLP",
  ]);
  const HEAVY_CAT = "A5";

  // ---------- aircraft shapes and real wingspans ----------
  const HEAVY4 = new Set(["A388", "B744", "B748", "B742", "B74S", "A342", "A343", "A345", "A346", "A124", "A225", "IL76", "C17", "B52", "K35R", "E3TF", "E3CF", "C5M", "B703", "DC8"]);
  const TURBOPROP = new Set(["AT43", "AT45", "AT72", "AT73", "AT75", "AT76", "DH8A", "DH8B", "DH8C", "DH8D", "SF34", "SB20", "JS31", "JS32", "JS41", "B190",
    "E120", "D328", "F50", "CVLT", "CVLP", "C130", "C30J", "A400", "P3", "BE20", "BE30", "B350", "BE9L", "AN26", "L410", "DHC6", "SW4", "C212", "CN35", "C295", "Y12", "DHC7"]);
  const HELI = new Set(["R22", "R44", "R66", "EC20", "EC30", "EC35", "EC45", "EC55", "AS50", "AS55", "AS65", "B06", "B407", "B412", "B429", "H125", "H130",
    "H135", "H145", "H160", "S76", "AW09", "A109", "A119", "A139", "A169", "BK17", "MD52", "MD60", "UH1", "NH90", "S92", "B505", "AS32"]);
  // Wingspans in metres.
  const SPAN = {
    A388: 80, B744: 64, B748: 68, B742: 60, A346: 63, A343: 60, A124: 73, IL76: 50, C17: 52, B52: 56, K35R: 40,
    B77W: 65, B77L: 65, B772: 61, B773: 61, B778: 72, B779: 72, B788: 60, B789: 60, B78X: 60, A359: 65, A35K: 65,
    A332: 60, A333: 60, A339: 64, A338: 64, B763: 48, B764: 52, B762: 48, MD11: 52, DC10: 50,
    A321: 36, A21N: 36, A320: 36, A20N: 36, A319: 36, A19N: 36, B738: 36, B38M: 36, B739: 36, B39M: 36, B737: 34, B752: 38,
    E190: 29, E195: 29, E75L: 26, E170: 26, CRJ9: 25, BCS3: 35, A400: 42, P8: 38, C130: 40, C30J: 40, P3: 30,
    AT76: 27, AT75: 27, AT72: 27, AT45: 25, DH8D: 28, DH8C: 27, DH8A: 26, SF34: 21, SB20: 24, CVLT: 32, CVLP: 32, B190: 18, JS41: 18,
    C208: 16, PC12: 16, BE20: 17, B350: 18, C172: 11, C152: 10, C182: 11, PA28: 11, PA34: 12, P28A: 11, SR22: 12, DA40: 12, DA42: 14,
    GLID: 18, C25A: 15, C510: 13, C56X: 17, C68A: 22, GLF6: 30, GLEX: 29, E55P: 16, PC24: 17,
  };
  const SPAN_BY_CAT = { A1: 11, A2: 20, A3: 35, A4: 40, A5: 62, A6: 13, A7: 11, B1: 18 };

  // 32×32 silhouettes, nose up.
  const SHAPES = {
    heavy4: '<path d="M16 1.5c1.2 0 1.9 1.4 1.9 3.4v7.6l12.6 7.2v2.4l-12.6-3.6v6.8l3.4 2.6v1.9L16 28.4l-5.3 1.4v-1.9l3.4-2.6v-6.8L1.5 22.1v-2.4l12.6-7.2V4.9c0-2 .7-3.4 1.9-3.4z"/><path d="M6 16.2h1.8v3.4H6zM10.6 13.6h1.8v3.4h-1.8zM19.6 13.6h1.8v3.4h-1.8zM24.2 16.2H26v3.4h-1.8z"/>',
    jet: '<path d="M16 2c1 0 1.6 1.2 1.6 3v7.2l11 6.4v2.4l-11-3.4v6.6l3.2 2.4v1.9L16 27.3l-4.8 1.2v-1.9l3.2-2.4v-6.6l-11 3.4v-2.4l11-6.4V5c0-1.8.6-3 1.6-3z"/><path d="M9 14.6h1.8v3.2H9zM21.2 14.6H23v3.2h-1.8z"/>',
    turboprop: '<path d="M16 3c.9 0 1.4 1 1.4 2.6V11h12v2.6h-12v9.6l3.6 1.8v1.8l-5-.8-5 .8V25l3.6-1.8v-9.6h-12V11h12V5.6C14.6 4 15.1 3 16 3z"/><path d="M8.3 8.6h1.8v5H8.3zM21.9 8.6h1.8v5h-1.8zM6.2 8.2h6v.9h-6zM19.8 8.2h6v.9h-6z"/>',
    light: '<path d="M16 4.5c.7 0 1 .8 1 1.8V10h11v2.4H17V22l3 1.2V25h-8v-1.8l3-1.2v-9.6H4V10h11V6.3c0-1 .3-1.8 1-1.8z"/><path d="M13 3.4h6v1h-6z"/>',
    heli: '<path d="M16 9.5a3.6 5.5 0 1 1 0 11 3.6 5.5 0 1 1 0-11zM15.3 19.5h1.4v8.5h-1.4zM12.6 27h6.8v1.5h-6.8z"/><path class="rotor" d="M4 7.5L28 22.5M28 7.5L4 22.5" fill="none" stroke-width="1.3"/>',
    glider: '<path d="M16 6c.6 0 .9.6.9 1.4V13.2h14.2v1.5H16.9v8.8l2.6 1v1.5h-7v-1.5l2.6-1v-8.8H.9v-1.5h14.2V7.4c0-.8.3-1.4.9-1.4z"/>',
  };
  function shapeFor(meta) {
    const type = meta?.[0] || "", cat = meta?.[2] || "";
    if (cat === "A7" || HELI.has(type)) return "heli";
    if (cat === "B1" || type === "GLID") return "glider";
    if (HEAVY4.has(type)) return "heavy4";
    if (TURBOPROP.has(type)) return "turboprop";
    if (cat === "A1") return "light";
    return "jet";
  }
  const spanFor = (meta) => SPAN[meta?.[0]] || SPAN_BY_CAT[meta?.[2]] || 30;

  // ---------- filters ----------
  const filter = { kind: "all", q: "" };
  function kindOf(meta) {
    const s = shapeFor(meta);
    if (s === "heli") return "heli";
    if (s === "light" || s === "glider") return "light";
    if (s === "turboprop") return "prop";
    if (s === "heavy4" || spanFor(meta) >= 47 || meta?.[2] === "A5") return "wide";
    return "jet";
  }
  function passes(meta, cs, hex) {
    if (filter.kind === "rare") { if (rarityOf(hex, meta, cs).score < 40) return false; }
    else if (filter.kind === "mil" ? !meta?.[3] : filter.kind !== "all" && kindOf(meta) !== filter.kind) return false;
    if (!filter.q) return true;
    const q = filter.q;
    const hay = [cs, meta?.[0], meta?.[1], (meta?.[1] || "").replace("-", "")].map((x) => String(x || "").toUpperCase());
    return hay.some((x) => x.includes(q));
  }
  const filtering = () => filter.kind !== "all" || !!filter.q;

  // ---------- rarity ----------
  const rarityCache = new Map();
  function rarityOf(hex, meta, cs) {
    if (!R) return { score: 0, label: "", reasons: [] };
    const key = `${hex}|${cs}|${state.statsVersion}`;
    let r = rarityCache.get(key);
    if (!r) {
      r = R.rarity({ hex, cs, type: meta?.[0] || "", reg: meta?.[1] || "", cat: meta?.[2] || "", mil: !!meta?.[3] }, state.stats);
      rarityCache.set(key, r);
      if (rarityCache.size > 3000) rarityCache.clear();
    }
    return r;
  }
  const tierOf = (s) => (s >= 80 ? 4 : s >= 60 ? 3 : s >= 40 ? 2 : s >= 20 ? 1 : 0);
  async function loadStats(code) {
    try {
      const s = await fetch(`/api/rarity/${code}`).then((r) => (r.ok ? r.json() : {}));
      if (code !== state.airport) return;
      state.stats = s; state.statsVersion++;
      renderPanels(); renderRarest();
    } catch {}
  }

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  // times are shown in the selected airport's local time
  let fmtTime, fmtDay, fmtWhen;
  function setTimeZone(tz) {
    fmtTime = new Intl.DateTimeFormat("en-NZ", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
    fmtDay = new Intl.DateTimeFormat("en-NZ", { timeZone: tz, weekday: "short", day: "numeric", month: "short" });
    fmtWhen = new Intl.DateTimeFormat("en-NZ", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  }
  setTimeZone(DEFAULT_TZ);
  const hhmm = (t) => fmtTime.format(new Date(t * 1000));
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;
  function distNm(lat1, lon1, lat2, lon2) {
    const R = 3440.065;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function destPoint(lat, lon, brg, nm) {
    const d = nm / 3440.065, b = toRad(brg), p1 = toRad(lat), l1 = toRad(lon);
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
    const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [toDeg(p2), toDeg(l2)];
  }
  // points along the great circle between two [lat, lon] points
  function gcPoints(p, q, n = 64) {
    const [la1, lo1, la2, lo2] = [p[0], p[1], q[0], q[1]].map(toRad);
    const d = 2 * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
    if (!d) return [p, q];
    const out = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
      const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
      const z = A * Math.sin(la1) + B * Math.sin(la2);
      out.push([toDeg(Math.atan2(z, Math.hypot(x, y))), toDeg(Math.atan2(y, x))]);
    }
    return out;
  }
  const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  function lerpAngle(a, b, f) { const d = ((b - a + 540) % 360) - 180; return (a + d * f + 360) % 360; }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // ---------- state ----------
  const state = {
    airport: "AKL",
    mode: "live",
    tracks: new Map(),
    hoursLoaded: new Map(),
    tMin: 0, tMax: 0,
    movements: [],
    activeEnd: null,
    live: new Map(),
    liveTrail: new Map(),
    playT: 0, playing: false, speed: 300, lastFrame: 0,
    lightTrails: true,
    selected: null,
    stats: null, statsVersion: 0,
  };

  // ---------- map & base layers ----------
  const ap0 = AIRPORTS[state.airport];
  // "Reduce motion" in the device's settings: the map jumps instead of gliding when it zooms or pans
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const map = L.map("map", { zoomControl: false, attributionControl: true, preferCanvas: false, zoomSnap: 0.5, zoomAnimation: !calm, fadeAnimation: !calm, markerZoomAnimation: !calm, inertia: !calm })
    .setView([ap0.lat, ap0.lon], ap0.zoom);
  window.R24MAP = map; // for seasonal extras (santa.js)
  L.control.zoom({ position: "topright" }).addTo(map);

  // ---------- "Where am I": the visitor's own position, from their device. Never sent to us. ----------
  const me = { on: false, watch: null, marker: null, ring: null, pos: null, first: true };
  const LocateControl = L.Control.extend({
    options: { position: "topright" },
    onAdd() {
      const b = L.DomUtil.create("button", "leaflet-bar locate-btn");
      b.type = "button"; b.title = "Show my location"; b.setAttribute("aria-label", "Show my location");
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8" fill="none"/></svg>';
      L.DomEvent.disableClickPropagation(b);
      b.addEventListener("click", () => (me.on ? stopLocate() : startLocate()));
      return b;
    },
  });
  new LocateControl().addTo(map);
  function startLocate() {
    if (!navigator.geolocation) return showNotice("Your browser can't share its location.");
    me.on = true; me.first = true;
    document.querySelector(".locate-btn")?.classList.add("on", "wait");
    try { localStorage.setItem("r24-locate", "1"); } catch {}
    me.watch = navigator.geolocation.watchPosition(onPos, (err) => {
      stopLocate();
      showNotice(err.code === 1 ? "Location is blocked. Allow it for runway24.live in your browser settings to see yourself on the map." : "Couldn't get your location just now.");
    }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
  }
  function stopLocate() {
    me.on = false;
    if (me.watch != null) navigator.geolocation.clearWatch(me.watch);
    me.watch = null; me.pos = null;
    if (me.marker) { map.removeLayer(me.marker); map.removeLayer(me.ring); me.marker = me.ring = null; }
    document.querySelector(".locate-btn")?.classList.remove("on", "wait");
    try { localStorage.removeItem("r24-locate"); } catch {}
  }
  function onPos(p) {
    const ll = [p.coords.latitude, p.coords.longitude];
    me.pos = { lat: ll[0], lon: ll[1], acc: p.coords.accuracy };
    document.querySelector(".locate-btn")?.classList.remove("wait");
    if (!me.marker) {
      me.ring = L.circle(ll, { radius: p.coords.accuracy, color: "#4da3ff", weight: 1, fillColor: "#4da3ff", fillOpacity: 0.12, interactive: false }).addTo(map);
      me.marker = L.marker(ll, { icon: L.divIcon({ className: "", html: '<div class="me-dot"><i></i><span>You</span></div>', iconSize: [0, 0] }), keyboard: false, zIndexOffset: 900 }).addTo(map);
    } else { me.marker.setLatLng(ll); me.ring.setLatLng(ll).setRadius(p.coords.accuracy); }
    if (me.first) {
      me.first = false;
      const ap = AIRPORTS[state.airport];
      const km = distNm(ll[0], ll[1], ap.lat, ap.lon) * 1.852;
      if (km < 60) map.fitBounds(L.latLngBounds([ll, [ap.lat, ap.lon]]).pad(0.3), { maxZoom: 14 });
      else showNotice(`You're ${Math.round(km).toLocaleString()} km from ${ap.name}. Pick your nearest airport to see yourself on the map.`);
    }
  }
  // turn it back on next visit if the visitor already allowed it (no fresh prompt)
  try {
    if (localStorage.getItem("r24-locate") && navigator.permissions)
      navigator.permissions.query({ name: "geolocation" }).then((st) => { if (st.state === "granted") startLocate(); }).catch(() => {});
  } catch {}
  map.createPane("approach"); map.getPane("approach").style.zIndex = 380;
  map.createPane("light"); map.getPane("light").style.zIndex = 390; map.getPane("light").style.pointerEvents = "none";
  map.createPane("spots"); map.getPane("spots").style.zIndex = 610;

  const ADSB_ATTR = ' · flight data <a href="https://adsb.lol" target="_blank">adsb.lol</a> (ODbL)';
  const darkLayer = L.maplibreGL({
    style: "https://tiles.openfreemap.org/styles/dark",
    attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' + ADSB_ATTR,
  });
  // LINZ aerial imagery (CC BY 4.0). Needs a key in config.js.
  const satLayer = CFG.linzKey
    ? L.tileLayer(`https://basemaps.linz.govt.nz/v1/tiles/aerial/WebMercatorQuad/{z}/{x}/{y}.webp?api=${encodeURIComponent(CFG.linzKey)}`, {
        maxZoom: 20, maxNativeZoom: 19, className: "sat-tiles",
        attribution: 'Imagery <a href="https://basemaps.linz.govt.nz" target="_blank">sourced from LINZ</a> CC BY 4.0' + ADSB_ATTR,
      })
    : null;
  let baseName = satLayer ? "sat" : "dark";
  let wantBase = baseName; // the visitor's choice; LINZ imagery only covers New Zealand
  const satHere = () => !!satLayer && (!state.airport || !AIRPORTS[state.airport]?.tz);
  function setBase(name, chosen = true) {
    if (chosen) wantBase = name;
    if (name === "sat" && !satHere()) name = "dark";
    baseName = name;
    $("basemap").hidden = !satHere();
    const tb = document.querySelector(".then-btn");
    if (tb) tb.hidden = !(satLayer && (THEN[state.airport] || []).length);
    if (name !== "sat" && then?.on) toggleThen(false);
    for (const [n, layer] of [["sat", satLayer], ["dark", darkLayer]]) {
      if (!layer) continue;
      if (n === name && !map.hasLayer(layer)) layer.addTo(map);
      if (n !== name && map.hasLayer(layer)) map.removeLayer(layer);
    }
    document.body.classList.toggle("base-sat", name === "sat");
    for (const b of document.querySelectorAll("#basemap button")) b.classList.toggle("on", b.dataset.base === name);
  }
  $("basemap").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-then")) return toggleThen();
    setBase(b.dataset.base);
  });

  // ---------- Then & Now: LINZ historical aerial photos, compared with today by a draggable divider ----------
  // [label, LINZ imagery id] per airport, picked for good coverage of the airfield.
  const THEN = {
    AKL: [["1939", "01JXKGDXCFSP9KRSCRDBF99E4P"], ["1950s", "01JXKJDP9GEQAHQQMF9FG6WDZD"], ["1975", "01JXKGDTS4PZDRWMVWPG7Y14S8"],
          ["1978", "01JXKMK2R6DRSF1Y6CD76JP1AG"], ["1987", "01H8J8R67E85JMKT8V72CB4CYB"], ["2000", "01JXKTKSVQ1TBRKGE0FMPCKE3X"]],
    WLG: [["1979", "01H8JPJDFB33PWKWJQ2KRQR7FE"], ["1987", "01H8JPJ6EXWAXJ64YMESWMMP65"], ["1991", "01HYM3FK2KH59RNSDH56S00W86"],
          ["2000", "01H8JPK000T892DXZPPJSDBB42"], ["2004", "01H8JJ5NT8WP4ZHH19HHH9PB8S"]],
    CHC: [["1984", "01H8JBHNP6T2JMTWR8H2Y0CF5R"], ["1994", "01H8JBJ0NCEJE52EBJM3E969RE"], ["2000", "01H8JBJ795K7W1XASZCVY5D630"]],
    PMR: [["1979", "01H8JBNGNNFY6NHKPW46811CR9"], ["1990s", "01KZT1THFHB2ZBP510GEG972QF"], ["1995", "01H8JFKD2GA5NA444DRQXF0SER"],
          ["2001", "01H8JJWNQ32F3VY5BF8Q5HQ4JF"]],
  };
  const then = { on: false, layer: null, year: null, frac: 0.5 };
  const thenFor = () => (satLayer ? THEN[state.airport] || [] : []);
  function toggleThen(force) {
    then.on = force ?? !then.on;
    if (then.on && !thenFor().length) then.on = false;
    document.querySelector(".then-btn")?.classList.toggle("on", then.on);
    $("then-years").hidden = $("then-divider").hidden = !then.on;
    if (!then.on) { if (then.layer) map.removeLayer(then.layer); then.layer = null; return; }
    if (baseName !== "sat") setBase("sat");
    const list = thenFor();
    $("then-years").innerHTML = list.map(([y], i) => `<button data-i="${i}">${y}</button>`).join("");
    showThen(Math.max(0, list.findIndex(([y]) => y === then.year)));
  }
  function showThen(i) {
    const [year, id] = thenFor()[i];
    then.year = year;
    for (const b of $("then-years").children) b.classList.toggle("on", Number(b.dataset.i) === i);
    $("then-lbl").textContent = year;
    if (then.layer) map.removeLayer(then.layer);
    then.layer = L.tileLayer(`https://basemaps.linz.govt.nz/v1/tiles/${id}/WebMercatorQuad/{z}/{x}/{y}.webp?api=${encodeURIComponent(CFG.linzKey)}`, {
      maxZoom: 20, maxNativeZoom: 17, zIndex: 5, className: "sat-tiles",
      attribution: `${year} aerial photo <a href="https://basemaps.linz.govt.nz" target="_blank">sourced from LINZ</a> CC BY 4.0`,
    }).addTo(map);
    then.layer.on("load tileload", clipThen);
    clipThen();
  }
  function clipThen() {
    if (!then.on || !then.layer) return;
    const size = map.getSize(), x = Math.round(size.x * then.frac);
    $("then-divider").style.left = x + "px";
    const nw = map.containerPointToLayerPoint([0, 0]), cut = map.containerPointToLayerPoint([x, size.y]);
    const c = then.layer.getContainer();
    if (c) c.style.clip = `rect(${nw.y}px, ${cut.x}px, ${cut.y}px, ${nw.x}px)`;
  }
  map.on("move zoom resize zoomend moveend", clipThen);
  $("then-years").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) showThen(Number(b.dataset.i)); });
  (() => {
    const handle = $("then-divider").querySelector("i");
    let drag = false;
    const moveTo = (clientX) => {
      const r = map.getContainer().getBoundingClientRect();
      then.frac = Math.min(0.98, Math.max(0.02, (clientX - r.left) / r.width));
      clipThen();
    };
    handle.addEventListener("pointerdown", (e) => { drag = true; handle.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); });
    handle.addEventListener("pointermove", (e) => { if (drag) moveTo(e.clientX); });
    handle.addEventListener("pointerup", () => (drag = false));
    handle.addEventListener("pointercancel", () => (drag = false));
    L.DomEvent.disableClickPropagation(handle);
  })();
  setBase(baseName);

  const airportLayer = L.layerGroup().addTo(map);
  // spotting spots start hidden (a member asked: they crowd the map); the choice is remembered on this device
  const spotLayer = L.layerGroup();
  let spotsWanted = false;
  try { spotsWanted = localStorage.getItem("r24-spots") === "1"; } catch {}
  if (spotsWanted) spotLayer.addTo(map);
  if ($("spots-toggle")) $("spots-toggle").checked = spotsWanted;
  try { if ($("spots-hint") && localStorage.getItem("r24-spots") === null) $("spots-hint").hidden = false; } catch {}
  const trailLayer = L.layerGroup().addTo(map);
  const flightLayer = L.layerGroup().addTo(map);
  const planeLayer = L.layerGroup().addTo(map);
  const markers = new Map();

  const zoomClass = () => {
    document.body.classList.toggle("zoom-low", map.getZoom() < 14);
    document.body.classList.toggle("zoom-far", map.getZoom() < 10);
  };
  map.on("zoomend", () => { zoomClass(); resizeAllMarkers(); });
  zoomClass();

  // ---------- airport: runways, approach lines, coverage edge ----------
  let approachLines = [];
  function drawAirport(ap) {
    airportLayer.clearLayers();
    approachLines = [];
    L.circle([ap.lat, ap.lon], {
      radius: ap.radiusNm * 1852, pane: "approach", color: "#ffffff", weight: 1, opacity: 0.25, dashArray: "2 6", fill: false, interactive: false,
    }).addTo(airportLayer);
    const edgeLabel = destPoint(ap.lat, ap.lon, 0, ap.radiusNm);
    L.marker(edgeLabel, { pane: "approach", interactive: false,
      icon: L.divIcon({ className: "", html: '<div class="edge-lbl">Coverage edge: trails start here</div>', iconSize: [0, 0] }) }).addTo(airportLayer);
    for (const rw of ap.runways) {
      L.polyline([rw.a, rw.b], { pane: "approach", color: "#ffffff", weight: 3, opacity: 0.35, interactive: false }).addTo(airportLayer);
      // end a: landing heading = hdg, so the approach comes from hdg+180
      const ends = [
        { name: rw.ends[0], at: rw.a, from: (rw.hdg + 180) % 360 },
        { name: rw.ends[1], at: rw.b, from: rw.hdg },
      ];
      for (const e of ends) {
        const far = destPoint(e.at[0], e.at[1], e.from, APPROACH_NM);
        const line = L.polyline([far, e.at], { pane: "approach", color: "#ffffff", weight: 1.5, opacity: 0.35, dashArray: "6 8", interactive: false }).addTo(airportLayer);
        approachLines.push({ end: e.name, line });
        const lblAt = destPoint(e.at[0], e.at[1], e.from, 1.5);
        L.marker(lblAt, { pane: "approach", interactive: false,
          icon: L.divIcon({ className: "", html: `<div class="rwy-tag" data-end="${e.name}">${e.name}</div>`, iconSize: [0, 0] }) }).addTo(airportLayer);
      }
    }
    drawSpots(ap);
    styleApproaches();
  }
  const isActive = (end) => !!state.activeEnds && state.activeEnds.has(end);
  function styleApproaches() {
    for (const { end, line } of approachLines) {
      const on = isActive(end);
      line.setStyle(on ? { color: "#3ddc84", opacity: 0.85, weight: 2, dashArray: "10 6" } : { color: "#ffffff", opacity: 0.3, weight: 1.5, dashArray: "6 8" });
    }
    for (const el of document.querySelectorAll(".rwy-tag")) el.classList.toggle("on", isActive(el.dataset.end));
    for (const el of document.querySelectorAll(".spot-pin")) el.classList.toggle("good", el.dataset.ends.split(",").some(isActive));
  }

  // ---------- spotting locations ----------
  const SPOT_ICON = '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M9 4h6l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.5L9 4zm3 4.5A4.5 4.5 0 1 0 12 17.5 4.5 4.5 0 0 0 12 8.5zm0 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z"/></svg>';
  function drawSpots(ap) {
    spotLayer.clearLayers();
    for (const s of SPOTS[ap.code] || []) {
      const m = L.marker([s.lat, s.lon], { pane: "spots",
        icon: L.divIcon({ className: "", html: `<div class="spot-pin${s.official ? " official" : ""}" data-ends="${s.ends.join(",")}">${SPOT_ICON}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] }) });
      m.bindPopup(() => {
        const good = s.ends.some(isActive);
        return `<div class="pop spot"><h3>${esc(s.name)}</h3>
          ${s.official ? '<div class="badge">Official viewing area</div>' : ""}
          <p>${esc(s.sees)}</p>
          <dl><dt>Runways</dt><dd>${s.ends.join(", ")}</dd><dt>Spotter tip</dt><dd>${esc(s.best)}</dd>${window.R24_LIGHT ? (() => { const w = window.R24_LIGHT.windows(s, window.R24_LIGHT.target(ap, s.ends[0]), ap.tz); return `<dt>Sun behind you</dt><dd>${esc(w.text)} today, facing incoming planes</dd></dl><div class="light-now ${w.now}">${esc(w.nowText)}</div><dl hidden>`; })() : ""}</dl>
          <div class="${good ? "good-now" : "not-now"}">${state.activeEnd ? (good ? `Good right now: ${state.activeEnd} is in use` : `Less useful now: ${state.activeEnd} is in use`) : "Runway in use not known yet"}</div>
          <small>Locations via spotterguide.net. Follow airport rules and stay in public areas.</small></div>`;
      }, { maxWidth: 260 });
      m.addTo(spotLayer);
    }
  }
  $("spots-toggle").addEventListener("change", (e) => {
    e.target.checked ? map.addLayer(spotLayer) : map.removeLayer(spotLayer);
    try { localStorage.setItem("r24-spots", e.target.checked ? "1" : "0"); } catch {}
    if ($("spots-hint")) $("spots-hint").hidden = true;
  });

  // ---------- plane markers ----------
  function classOf(alt, vr) {
    if (alt == null) return "gnd";
    if (vr <= -300 && alt < 14000) return "arr";
    if (vr >= 300 && alt < 14000) return "dep";
    return "oth";
  }
  const COLORS = { arr: "#3ddc84", dep: "#ff9a3c", oth: "#f2f4f7", gnd: "#9aa3ad" };

  function pxFor(meta) {
    const span = spanFor(meta);
    const base = Math.max(14, Math.min(42, 8 + span * 0.42));
    // metres per pixel at this zoom; at close zoom draw to true scale
    const mpp = (156543.03 * Math.cos(toRad(map.getCenter().lat))) / 2 ** map.getZoom();
    return Math.round(Math.min(160, Math.max(base, span / mpp)));
  }

  // Trail thickness: Thin / Normal / Bold (asked for by a viewer, 4 Dec 2026); remembered per browser.
  const TRAIL_OP = [0.08, 0.18, 0.3, 0.45, 0.6];
  const LINES = { thin: { w: 1.1, k: 0.85 }, normal: { w: 1.6, k: 1 }, bold: { w: 3, k: 1.5 } };
  let lines = "normal";
  try { lines = LINES[localStorage.getItem("r24-lines")] ? localStorage.getItem("r24-lines") : "normal"; } catch {}
  const lineStyle = (op) => ({ weight: LINES[lines].w, opacity: Math.min(0.95, op * LINES[lines].k) });
  if ($("lines-pick")) {
    $("lines-pick").value = lines;
    $("lines-pick").addEventListener("change", (e) => {
      lines = LINES[e.target.value] ? e.target.value : "normal";
      try { localStorage.setItem("r24-lines", lines); } catch {}
      for (const m of markers.values()) m.trail.forEach((l, i) => l.setStyle(lineStyle(TRAIL_OP[i])));
      window.r24t?.("feature", "lines-" + lines);
    });
  }

  function getMarker(hex, meta) {
    let m = markers.get(hex);
    if (m) return m;
    const shape = shapeFor(meta);
    const html = `<div class="plane"><svg viewBox="0 0 32 32">${SHAPES[shape]}</svg><div class="lbl"></div></div>`;
    const icon = L.divIcon({ className: "plane-icon", html, iconSize: [0, 0] });
    const marker = L.marker([0, 0], { icon, keyboard: false, riseOnHover: true }).addTo(planeLayer);
    // Trail drawn as segments that fade in, so it doesn't start abruptly.
    const trail = TRAIL_OP.map((op) =>
      L.polyline([], { color: "#ffffff", ...lineStyle(op), interactive: false }).addTo(trailLayer));
    marker.on("click", (e) => { L.DomEvent.stopPropagation(e); selectPlane(hex); });
    const el = marker.getElement();
    m = { marker, el, plane: el.querySelector(".plane"), svg: el.querySelector("svg"), lbl: el.querySelector(".lbl"), trail, cls: "", label: "", meta, px: 0 };
    markers.set(hex, m);
    sizeMarker(m);
    return m;
  }
  function sizeMarker(m) {
    const px = pxFor(m.meta);
    if (px === m.px) return;
    m.px = px;
    m.svg.setAttribute("width", px); m.svg.setAttribute("height", px);
  }
  function resizeAllMarkers() { for (const m of markers.values()) sizeMarker(m); }

  function setTrail(m, pts) {
    const n = m.trail.length;
    if (!pts || pts.length < 2) { for (const l of m.trail) l.setLatLngs([]); return; }
    const per = Math.ceil(pts.length / n);
    for (let i = 0; i < n; i++) {
      const start = Math.max(0, pts.length - (n - i) * per);
      const end = Math.min(pts.length, pts.length - (n - i - 1) * per + 1);
      m.trail[i].setLatLngs(start < end - 1 ? pts.slice(start, end) : []);
    }
  }

  function placeMarker(hex, meta, p, trailPts) {
    const m = getMarker(hex, meta);
    if (meta && meta !== m.meta && meta[0] !== m.meta?.[0]) { m.meta = meta; sizeMarker(m); }
    m.marker.setLatLng([p.lat, p.lon]);
    m.svg.style.transform = `rotate(${p.trk}deg)`;
    const cls = classOf(p.alt, p.vr);
    if (cls !== m.cls) {
      m.cls = cls; m.svg.style.fill = COLORS[cls]; m.svg.style.stroke = COLORS[cls];
      for (const l of m.trail) l.setStyle({ color: COLORS[cls] });
      m.plane.classList.toggle("gnd", cls === "gnd");
    }
    m.plane.classList.toggle("sel", state.selected?.hex === hex);
    const tier = tierOf(rarityOf(hex, meta, p.cs).score);
    if (tier !== m.tier) { m.tier = tier; m.plane.dataset.rare = tier >= 2 ? tier : ""; }
    if (p.cs !== m.label) {
      m.label = p.cs;
      const al = R24.airline(p.cs);
      const num = String(p.cs).slice(3).replace(/^0+(?=\d)/, "");
      m.lbl.innerHTML = al && al.iata && R24.isFlightNo(p.cs) ? `${R24.badge(p.cs, true)}${esc(num)}` : al ? `${R24.badge(p.cs, true)}${esc(p.cs)}` : esc(p.cs);
    }
    setTrail(m, state.mode === "replay" && state.lightTrails ? null : trailPts);
    m.data = { ...p, meta };
    m.seen = true;
  }

  function sweepMarkers() {
    for (const [hex, m] of markers) {
      if (!m.seen) { planeLayer.removeLayer(m.marker); for (const l of m.trail) trailLayer.removeLayer(l); markers.delete(hex); }
      else m.seen = false;
    }
  }
  function clearMarkers() { planeLayer.clearLayers(); trailLayer.clearLayers(); markers.clear(); }

  // ---------- selected flight: route, full path, live stats ----------
  const routeCache = new Map();
  async function lookupRoute(cs) {
    if (!cs || /^ZK[A-Z]{3}$/.test(cs)) return null; // NZ-registered GA flying under its rego: no published route
    if (routeCache.has(cs)) return routeCache.get(cs);
    const p = fetch(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(cs)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.response?.flightroute || null)
      .then(async (fr) => {
        // our own landing records can correct a wrong published destination (ANZ240 is listed SYD-WLG, lands CHC)
        const d = fr?.destination?.iata_code;
        if (!d || !AIRPORTS[d]) return fr;
        const c = await fetch(`/api/route-check/${encodeURIComponent(cs)}?dest=${d}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (!c?.landsAt || !AIRPORTS[c.landsAt]) return fr;
        return { ...fr, destination: { ...fr.destination, iata_code: c.landsAt, icao_code: null, municipality: AIRPORTS[c.landsAt].name, name: AIRPORTS[c.landsAt].name }, learned: d };
      })
      .catch(() => null);
    routeCache.set(cs, p);
    return p;
  }

  async function loadTrace(hex) {
    try {
      const r = await fetch(`/api/trace/${hex}`);
      if (!r.ok) return null;
      const d = await r.json();
      return { desc: d.desc || "", pts: (d.trace || []).map((p) => [d.timestamp + p[0], p[1], p[2], p[3]]) };
    } catch { return null; }
  }

  // The current flight within a day's trace: from the last take-off before time T.
  function flightPathAt(pts, T) {
    let end = pts.length - 1;
    while (end > 0 && pts[end][0] > T + 30) end--;
    let start = end;
    while (start > 0) {
      const prev = pts[start - 1], cur = pts[start];
      if (cur[0] - prev[0] > 1200) break;          // long gap: a different flight
      if (prev[3] === "ground" && cur[3] !== "ground") { start--; break; } // take-off
      start--;
    }
    // if parked at the start, trim the taxi
    while (start < end && pts[start][3] === "ground" && pts[start + 1][3] === "ground") start++;
    const first = pts[start];
    const fromLow = !!first && (first[3] === "ground" || (typeof first[3] === "number" && first[3] < 3000));
    const path = pts.slice(start, end + 1).map((p) => [p[1], p[2]]);
    path.fromLow = fromLow; // true when we saw the take-off, so the first point is the departure airport
    return path;
  }

  // ---------- checking the published route against what the plane actually did ----------
  // Airlines reuse one flight number for several legs (NZ455 is AKL-WLG then WLG-CHC), and the
  // route database keeps only one of them. Where we saw the take-off, use the real departure airport.
  let airportList = null;
  const loadAirports = () => (airportList ??= fetch("/airports-min.json").then((r) => r.json()).catch(() => []));
  const aptObj = (a) => ({ iata_code: a[0], icao_code: a[1], municipality: a[2], name: a[2], latitude: a[3], longitude: a[4] });
  const sameApt = (x, y) => !!x && !!y && ((x.icao_code && x.icao_code === y.icao_code) || (x.iata_code && x.iata_code === y.iata_code));
  async function nearestAirport(lat, lon, maxNm) {
    const list = await loadAirports();
    let best = null, bestD = maxNm;
    for (const a of list) {
      if (Math.abs(a[3] - lat) > 1 || Math.abs(a[4] - lon) > 1.5) continue;
      const d = distNm(lat, lon, a[3], a[4]);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best && aptObj(best);
  }
  // No published route (private flights, Air NZ regional callsigns like ANZ186M): work it out from the plane.
  // Departure = where we saw it take off. Arrival = an airport it's descending towards (marked "probably").
  async function inferRoute(path, d) {
    let origin = null, destination = null;
    if (path?.fromLow && path.length) origin = await nearestAirport(path[0][0], path[0][1], 8);
    if (d && d.alt != null && d.vr < -250 && d.alt < 14000) {
      const list = await loadAirports();
      let best = null, bestD = Infinity;
      for (const a of list) {
        if (Math.abs(a[3] - d.lat) > 1.6 || Math.abs(a[4] - d.lon) > 2.2) continue;
        const dist = distNm(d.lat, d.lon, a[3], a[4]);
        if (dist > 90) continue;
        const off = angDiff(d.trk, bearingDeg(d.lat, d.lon, a[3], a[4]));
        // ahead of it, and the lower it is the closer the airport should be
        if ((off < 25 || dist < 6) && dist < Math.max(8, d.alt / 250) && dist < bestD) { bestD = dist; best = a; }
      }
      destination = best && aptObj(best);
    } else if (d && d.alt == null) {
      destination = await nearestAirport(d.lat, d.lon, 3); // on the ground there
    }
    if (!origin && !destination) return null;
    if (origin && destination && sameApt(origin, destination) && d?.alt != null) destination = { ...destination, local: true };
    return { origin, destination, inferred: true, destGuess: !!destination && d?.alt != null };
  }

  // A flight number can belong to two airlines in the route database (GBA101 is Barrier Air in NZ but
  // Gulf Air in the database). If neither end of the published route is anywhere near this plane, and its
  // path doesn't pass by either, the route is someone else's: drop it and work the route out instead.
  function plausible(route, pos) {
    const o = route?.origin, d = route?.destination;
    if (!o?.latitude || !d?.latitude || !pos) return route;
    const lat = pos.lat, lon = pos.lng;
    if (distNm(lat, lon, o.latitude, o.longitude) < 300 || distNm(lat, lon, d.latitude, d.longitude) < 300) return route;
    let near = Infinity; // closest the route's line comes to the plane (sampled along it)
    for (let i = 0; i <= 64; i++) {
      const f = i / 64;
      near = Math.min(near, distNm(lat, lon, o.latitude + (d.latitude - o.latitude) * f, o.longitude + (d.longitude - o.longitude) * f));
    }
    return near < 250 ? route : null;
  }

  async function checkRoute(route, path, pos) {
    if (!route?.origin || !path?.fromLow || !path.length) return route;
    const dep = await nearestAirport(path[0][0], path[0][1], 8);
    if (!dep || sameApt(dep, route.origin)) return route;
    const o = route.origin;
    // a different leg: if we're heading to the published origin, that's where this leg lands
    const towardsOrigin = pos && distNm(pos.lat, pos.lng, o.latitude, o.longitude) < distNm(dep.latitude, dep.longitude, o.latitude, o.longitude);
    const destination = !sameApt(dep, route.destination) && towardsOrigin ? o : null;
    // ...and the published route is then this aircraft's next leg under the same flight number
    const nextStop = destination ? route.destination : null;
    return { ...route, origin: dep, destination, nextStop, corrected: true };
  }

  let selToken = 0;
  async function selectPlane(hex) {
    const m = markers.get(hex);
    if (!m?.data) return;
    window.r24t?.("tap", m.data.type || "");
    const token = ++selToken;
    state.selected = { hex, cs: m.data.cs, route: undefined, desc: "", path: null };
    flightLayer.clearLayers();
    $("flight").hidden = false;
    renderFlightCard();
    const [route, trace] = await Promise.all([lookupRoute(m.data.cs), loadTrace(hex)]);
    if (token !== selToken) return;
    const sel = state.selected;
    if (trace) {
      sel.desc = trace.desc;
      const T = state.mode === "replay" ? state.playT : Date.now() / 1000;
      sel.path = flightPathAt(trace.pts, T);
    }
    sel.route = (await checkRoute(plausible(route, m.marker.getLatLng()), sel.path, m.marker.getLatLng())) || (await inferRoute(sel.path, m.data));
    if (token !== selToken) return;
    drawFlight();
    renderFlightCard();
  }
  function clearSelection() {
    selToken++;
    state.selected = null;
    flightLayer.clearLayers();
    $("flight").hidden = true;
    for (const m of markers.values()) m.plane.classList.remove("sel");
  }
  map.on("click", clearSelection);
  $("flight-close").addEventListener("click", clearSelection);
  $("flight-fit").addEventListener("click", () => {
    const sel = state.selected; if (!sel) return;
    const pts = [...(sel.path || [])];
    const r = sel.route;
    if (r?.origin) pts.push([r.origin.latitude, r.origin.longitude]);
    if (r?.destination) pts.push([r.destination.latitude, r.destination.longitude]);
    const m = markers.get(sel.hex); if (m) pts.push(m.marker.getLatLng());
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 12 });
  });

  function drawFlight() {
    flightLayer.clearLayers();
    const sel = state.selected; if (!sel) return;
    if (sel.path?.length > 1) {
      L.polyline(sel.path, { color: "#000", weight: 5, opacity: 0.35, interactive: false }).addTo(flightLayer);
      L.polyline(sel.path, { color: "#00e5f5", weight: 2.5, opacity: 0.95, interactive: false }).addTo(flightLayer);
    }
    const r = sel.route;
    const here = AIRPORTS[state.airport];
    // Parts of the flight outside receiver coverage (e.g. over the ocean): dashed great-circle guesses.
    const dashed = { color: "#00e5f5", weight: 1.5, opacity: 0.6, dashArray: "4 7", interactive: false };
    const m = markers.get(sel.hex);
    const startPt = sel.path?.[0] || (m && [m.marker.getLatLng().lat, m.marker.getLatLng().lng]);
    if (r?.origin && startPt && distNm(r.origin.latitude, r.origin.longitude, startPt[0], startPt[1]) > 30) {
      L.polyline(gcPoints([r.origin.latitude, r.origin.longitude], startPt), dashed).addTo(flightLayer);
    }
    if (r?.destination && m && m.data?.alt != null) {
      const here2 = m.marker.getLatLng();
      if (distNm(r.destination.latitude, r.destination.longitude, here2.lat, here2.lng) > 30) {
        L.polyline(gcPoints([here2.lat, here2.lng], [r.destination.latitude, r.destination.longitude]), { ...dashed, opacity: 0.35 }).addTo(flightLayer);
      }
    }
    for (const [apt, kind] of [[r?.origin, "From"], [r?.destination, "To"]]) {
      if (!apt || distNm(apt.latitude, apt.longitude, here.lat, here.lon) < 5) continue; // no pin for the airport we're looking at
      L.marker([apt.latitude, apt.longitude], { interactive: false,
        icon: L.divIcon({ className: "", html: `<div class="apt-pin"><b>${esc(apt.iata_code || apt.icao_code)}</b><span>${kind}</span></div>`, iconSize: [0, 0] }) }).addTo(flightLayer);
    }
  }

  function renderFlightCard() {
    const sel = state.selected;
    if (!sel) return;
    const m = markers.get(sel.hex);
    const d = m?.data;
    const meta = d?.meta || m?.meta || [];
    const r = sel.route;
    const card = $("flight-body");
    const routeHtml = r === undefined
      ? '<div class="route muted">Looking up route…</div>'
      : r
        ? `<div class="route"><div>${r.origin ? `<b>${esc(r.origin.iata_code || r.origin.icao_code)}</b><span>${esc(r.origin.municipality || r.origin.name)}</span>` : "<b>?</b><span>Took off out of range</span>"}</div>
             <div class="arrow">✈</div>
             ${r.destination ? `<div><b>${esc(r.destination.iata_code || r.destination.icao_code)}</b><span>${esc(r.destination.municipality || r.destination.name)}${r.destGuess ? " (probably)" : ""}</span></div>` : `<div><b>?</b><span>${r.inferred ? "Not known yet" : "Not published"}</span></div>`}</div>
           ${progressHtml(r, d)}
           ${r.nextStop ? `<div class="next-stop"><span>Next stop</span><b>${esc(r.nextStop.iata_code || r.nextStop.icao_code)}</b> ${esc(r.nextStop.municipality || r.nextStop.name)} <small>same flight number, continues after landing</small></div>` : ""}`
        : '<div class="route muted">No published route (private, training or local flight)</div>';
    const alt = !d ? "—" : d.alt == null ? "On ground" : `${d.alt.toLocaleString()} ft`;
    const vr = !d ? "—" : d.alt == null ? "—" : `${d.vr > 0 ? "+" : ""}${d.vr.toLocaleString()} ft/min`;
    const rar = rarityOf(sel.hex, meta, sel.cs);
    const rarHtml = rar.score > 0 || state.stats ? `<div class="rarity t${tierOf(rar.score)}"><b>${rar.score}</b><div><span>${esc(rar.label || "Common")}${rar.learning ? ' <i title="Still learning what is normal here">· learning</i>' : ""}</span><small>${esc(rar.reasons.join(" · ") || "an everyday visitor here")}</small></div><a class="r-help" href="/rarity.html" target="_blank" title="How rarity scores work">?</a></div>` : "";
    card.innerHTML = `
      <div class="fl-head">
        <h3>${R24.badge(sel.cs)}${esc(sel.cs)}</h3>
        <span>${esc(R24.airline(sel.cs) ? `${R24.airline(sel.cs).name}${R24.airline(sel.cs).iata && R24.isFlightNo(sel.cs) ? " · flight " + R24.ticket(sel.cs) : ""}` : r?.airline?.name || R24.operator(sel.cs, meta[1], meta[3]))}</span>
      </div>
      ${routeHtml}
      ${rarHtml}
      ${d && me.pos ? `<div class="from-me">${fromMe(d)}</div>` : ""}
      <dl class="stats-grid">
        <div><dt>Altitude</dt><dd>${alt}</dd></div>
        <div><dt>Speed</dt><dd>${d ? `${d.gs} kt <small>${Math.round(d.gs * 1.852)} km/h</small>` : "—"}</dd></div>
        <div><dt>Climb / descent</dt><dd>${vr}</dd></div>
        <div><dt>Heading</dt><dd>${d ? `${d.trk}°` : "—"}</dd></div>
        <div class="wide"><dt>Aircraft</dt><dd>${esc(R24.TYPES[meta[0]] || sel.desc || meta[0] || "Unknown")}${meta[1] ? ` · ${esc(meta[1])}` : ""}</dd></div>
      </dl>
      ${d ? "" : '<p class="muted">Out of range now.</p>'}
      ${d ? `<button class="saw-it" id="saw-it">✓ I saw it <small>add to My Hangar</small></button>` : ""}
      <button class="more-btn" id="fl-more" type="button">${$("flight").classList.contains("expanded") ? "Fewer details ▴" : "More details ▾"}</button>
      <div class="links">
        ${d && d.alt != null && /^[0-9a-f]{6}$/.test(sel.hex) ? `<a href="/follow/${sel.hex}?from=${state.airport.toLowerCase()}" class="follow-link">Follow this flight</a>` : ""}
        <a href="/aircraft/${encodeURIComponent(meta[1] || sel.hex)}">Aircraft DNA</a>
        ${R24.SPECS?.[meta[0]] ? `<a href="/compare/${meta[0]}-vs-${R24.RIVAL[meta[0]] || "A320"}">Compare size</a>` : ""}
        ${meta[1] ? `<a href="https://www.jetphotos.com/registration/${encodeURIComponent(meta[1])}" target="_blank" rel="noopener">Photos of ${esc(meta[1])}</a>` : ""}
        <a href="https://globe.adsb.lol/?icao=${encodeURIComponent(sel.hex)}" target="_blank" rel="noopener">Full history</a>
        <a href="#" id="fl-report" class="report-link">Report a problem</a>
      </div>
      <p class="fine">${r?.inferred ? "No published route for this callsign, so we worked it out from where it took off and where it's descending to." : r?.learned ? `Destination from our own landing records (the published route says ${esc(r.learned)}).` : r?.corrected ? "This flight number covers more than one leg: departure taken from the flight's actual path." : "Route from adsbdb.com (scheduled route; may differ on the day)."}</p>`;
  }
  // "3.4 km from you, to the north-east" (straight-line, ground distance)
  function fromMe(d) {
    const km = distNm(me.pos.lat, me.pos.lon, d.lat, d.lon) * 1.852;
    const dirs = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
    const dir = dirs[Math.round(bearingDeg(me.pos.lat, me.pos.lon, d.lat, d.lon) / 45) % 8];
    return km < 0.3 ? "<b>Right above you</b>" : `<b>${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString()} km</b> from you, to the ${dir}`;
  }
  function progressHtml(r, d) {
    if (!d || !r.origin?.latitude || !r.destination?.latitude) return "";
    const total = distNm(r.origin.latitude, r.origin.longitude, r.destination.latitude, r.destination.longitude);
    const left = distNm(d.lat, d.lon, r.destination.latitude, r.destination.longitude);
    if (!total) return "";
    const pct = Math.max(0, Math.min(100, (1 - left / total) * 100));
    const eta = d.gs > 60 && d.alt != null && left > 1 ? Math.round((left / d.gs) * 60) : null;
    const hm = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m` : `${m} min`);
    // whole trip, estimated from the route's length (typical airliner cruise plus climb and descent)
    const trip = total > 60 ? Math.round(((total / 470) + 0.4) * 60 / 5) * 5 : null;
    const near = left < 40;
    return `<div class="progress"><i style="width:${pct.toFixed(1)}%"></i></div>
      <div class="prog-txt"><span>${Math.round(left).toLocaleString()} nm ${near ? "to landing" : "to go"}</span><span>${eta != null ? `${near ? "lands in" : "arrives in"} ~${hm(eta)}` : ""}</span></div>
      ${trip ? `<div class="prog-txt"><span></span><span title="Estimated from the route's length">~${hm(trip)} flight</span></div>` : ""}`;
  }
  setInterval(() => state.selected && !document.activeElement?.closest?.("#flight") && renderFlightCard(), 1000);

  // "I saw it": add the selected plane to My Hangar (checked against our recordings server-side).
  $("flight").addEventListener("click", async (e) => {
    // Share: a link that opens the map on this exact plane
    if (e.target.closest("#flight-share")) {
      const sel = state.selected; if (!sel) return;
      const url = `${location.origin}/live?f=${encodeURIComponent(sel.hex)}#${state.airport.toLowerCase()}`;
      const text = `${sel.cs || "This plane"} at ${AIRPORTS[state.airport]?.name || state.airport}, live on Runway 24 Live`;
      window.r24t?.("feature", "share-flight");
      try { if (navigator.share) { await navigator.share({ title: text, url }); return; } } catch { return; }
      try { await navigator.clipboard.writeText(url); showNotice("Link copied: paste it anywhere to share this plane."); setTimeout(hideNotice, 3000); } catch { prompt("Copy this link:", url); }
      return;
    }
    // Report a problem: an email to us with the flight's details already filled in
    if (e.target.closest("#fl-report")) {
      e.preventDefault();
      const sel = state.selected; if (!sel) return;
      const cur = state.live?.get?.(sel.hex);
      const live = cur?.row, meta = cur?.meta || [];
      const routeShown = $("flight").querySelector(".route")?.innerText.replace(/\s+/g, " ").trim() || "";
      const lines = [
        "What looks wrong?", "", "",
        "---- details (please keep) ----",
        `Flight: ${sel.cs || "?"}  ·  hex ${sel.hex}  ·  ${meta[0] || ""} ${meta[1] || ""}`,
        `Airport: ${state.airport}  ·  ${new Date().toLocaleString("en-NZ", { timeZone: AIRPORTS[state.airport]?.tz })} local`,
        routeShown ? `Route shown: ${routeShown}` : "",
        live ? `Position: ${live[2]?.toFixed(3)}, ${live[3]?.toFixed(3)}  ·  ${live[4] ?? "ground"} ft  ·  ${live[5]} kt` : "",
        `Page: ${location.href}`,
        `Device: ${navigator.userAgent}`,
      ].filter((l) => l !== null);
      window.r24t?.("feature", "report-problem");
      location.href = `mailto:runway24livehq@gmail.com?subject=${encodeURIComponent(`Problem with ${sel.cs || sel.hex} at ${state.airport}`)}&body=${encodeURIComponent(lines.join("\n"))}`;
      return;
    }
    // phones: the card starts compact; "More details" shows everything (and stays open for the next plane)
    if (e.target.closest("#fl-more")) {
      $("flight").classList.toggle("expanded");
      e.target.closest("#fl-more").blur();
      renderFlightCard();
      return;
    }
    const btn = e.target.closest("#saw-it");
    if (!btn || !state.selected) return;
    const t = Math.round(state.mode === "replay" ? state.playT : Date.now() / 1000);
    const body = { hex: state.selected.hex, airport: state.airport, t };
    btn.disabled = true;
    try {
      const r = await fetch("/api/hangar/sightings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) {
        location.href = `/hangar.html?collect=${body.hex}&ap=${body.airport}&t=${t}`;
        return;
      }
      if (r.ok) showNotice(`✈ Added to My Hangar${j.points ? `: +${j.points} points` : ""}. Rarity ${j.sighting.rarity} (${j.sighting.rarity_label}).`);
      else if (r.status === 422 && state.mode === "live") showNotice("Our recorder hasn't caught this plane yet (it checks once a minute). Try again in a minute.");
      else showNotice(j.error || "Couldn't add it. Try again.");
    } catch { showNotice("Couldn't add it. Check your connection."); }
    btn.disabled = false;
    setTimeout(hideNotice, 6000);
  });

  // ---------- history ----------
  async function loadHistory(code, onlyRecent = false) {
    const idx = await fetch(`/api/replay/${code}`).then((r) => (r.ok ? r.json() : { hours: [] })).catch(() => ({ hours: [] }));
    let hours = idx.hours || [];
    const current = hours[hours.length - 1];
    if (onlyRecent) hours = hours.filter((h) => !state.hoursLoaded.has(h) || h === current || h === hours[hours.length - 2]);
    const blobs = await Promise.all(
      hours.map((h) => fetch(`/api/replay/${code}/${h}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)),
    );
    if (code !== state.airport) return;
    for (const b of blobs) if (b) state.hoursLoaded.set(b.hour, b);
    const cutoff = (idx.now || Date.now() / 1000) - 24 * 3600;
    rebuildTracks(cutoff);
  }

  function rebuildTracks(cutoff) {
    const tracks = new Map();
    const hours = [...state.hoursLoaded.keys()].sort();
    for (const h of hours) {
      const b = state.hoursLoaded.get(h);
      for (const [t, rows] of b.frames) {
        if (t < cutoff) continue;
        for (const r of rows) {
          const [hex, cs, lat, lon, alt, gs, trk, vr] = r;
          let tr = tracks.get(hex);
          if (!tr) { tr = { meta: b.meta[hex] || ["", "", "", 0], pts: [] }; tracks.set(hex, tr); }
          else if (b.meta[hex]) tr.meta = b.meta[hex];
          // a blank callsign was recorded as "@@@@@@@@" before 3 Dec 2026: fall back to the registration
          const cs2 = String(cs || "").replace(/@/g, "").trim() || (tr.meta[1] || "").replace("-", "") || hex.toUpperCase();
          tr.pts.push([t, lat, lon, alt, gs, trk, vr, cs2]);
        }
      }
    }
    let tMin = Infinity, tMax = 0;
    for (const tr of tracks.values()) {
      tr.pts.sort((a, b) => a[0] - b[0]);
      tMin = Math.min(tMin, tr.pts[0][0]);
      tMax = Math.max(tMax, tr.pts[tr.pts.length - 1][0]);
    }
    state.tracks = tracks;
    state.tMin = tracks.size ? tMin : 0;
    state.tMax = tMax;
    state.movements = detectMovements(tracks, AIRPORTS[state.airport]);
    lightTrails.reset();
    drawHistogram();
    drawTicks();
    renderPanels();
  }

  // ---------- arrivals / departures ----------
  // Pick the runway whose direction matches the track; with parallel runways, the one nearest the plane.
  function runwayFor(ap, trk, lat, lon) {
    let best = null, bestScore = Infinity;
    for (const rw of ap.runways) {
      const off = Math.min(angDiff(trk, rw.hdg), angDiff(trk, (rw.hdg + 180) % 360));
      if (off > 30) continue;
      const mid = [(rw.a[0] + rw.b[0]) / 2, (rw.a[1] + rw.b[1]) / 2];
      const across = lat == null ? 0 : crossTrackNm(lat, lon, mid, rw.hdg);
      const score = off / 10 + across;
      if (score < bestScore) { bestScore = score; best = rw; }
    }
    if (!best) best = ap.runways[0];
    return angDiff(trk, best.hdg) < 90 ? best.ends[0] : best.ends[1];
  }
  function crossTrackNm(lat, lon, mid, hdg) {
    const d = distNm(mid[0], mid[1], lat, lon);
    const brg = bearingDeg(mid[0], mid[1], lat, lon);
    return Math.abs(d * Math.sin(toRad(brg - hdg)));
  }
  function bearingDeg(lat1, lon1, lat2, lon2) {
    const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function detectMovements(tracks, ap) {
    const out = [];
    for (const [hex, tr] of tracks) {
      const meta = tr.meta;
      if (shapeFor(meta) === "heli") continue;
      let phase = null, lastLow = null, prevT = -Infinity;
      const pts = tr.pts;
      for (let i = 0; i < pts.length; i++) {
        const [t, lat, lon, alt] = pts[i];
        if (t - prevT > SEGMENT_GAP_SECONDS) { phase = null; lastLow = null; }
        prevT = t;
        const near = distNm(lat, lon, ap.lat, ap.lon) < NEAR_NM;
        const low = near && (alt == null || alt < LOW_FT);
        const high = alt != null && alt > HIGH_FT;
        if (low) {
          if (phase === "high") out.push(makeMove("ARR", hex, meta, pts, i, ap));
          phase = "low"; lastLow = i;
        } else if (high) {
          if (phase === "low" && lastLow != null) out.push(makeMove("DEP", hex, meta, pts, lastLow, ap));
          phase = "high";
        }
      }
    }
    return out.sort((a, b) => b.t - a.t);
  }

  function makeMove(kind, hex, meta, pts, i, ap) {
    const t = pts[i][0];
    let sx = 0, sy = 0;
    for (const p of pts) {
      const dt = p[0] - t;
      const inWindow = kind === "ARR" ? dt <= 0 && dt > -180 : dt >= 0 && dt < 180;
      if (!inWindow || p[3] == null || p[3] > 3000 || p[4] < 60) continue;
      sx += Math.sin(toRad(p[5])); sy += Math.cos(toRad(p[5]));
    }
    const trk = (sx || sy) ? (toDeg(Math.atan2(sx, sy)) + 360) % 360 : null;
    const type = meta[0] || "";
    return {
      kind, hex, t, cs: pts[i][7], type, reg: meta[1] || "",
      rwy: trk == null ? "" : runwayFor(ap, trk, pts[i][1], pts[i][2]),
      notable: RARE_TYPES.has(type) || meta[2] === HEAVY_CAT || !!meta[3],
      mil: !!meta[3],
      small: meta[2] === "A1" || meta[2] === "B1",
      meta,
    };
  }

  // ---------- side panels ----------
  function renderPanels() {
    const upTo = state.mode === "replay" ? state.playT : Infinity;
    const moves = state.movements.filter((m) => m.t <= upTo && passes(m.meta, m.cs, m.hex));
    $("n-arr").textContent = moves.filter((m) => m.kind === "ARR").length;
    $("n-dep").textContent = moves.filter((m) => m.kind === "DEP").length;
    const ref = upTo === Infinity ? Date.now() / 1000 : upTo;
    const votes = {};
    for (const m of state.movements) {
      if (m.t > upTo || !m.rwy || ref - m.t > 3600) continue;
      votes[m.rwy] = (votes[m.rwy] || 0) + (m.small ? 0.25 : 1);
    }
    // busy airports land on several runways at once: count every end with a fair share of the top one's traffic
    const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
    const ends = ranked.filter(([, v]) => v >= Math.max(1, ranked[0]?.[1] * 0.3)).map(([e]) => e).sort();
    const active = ends.length ? ends.join(" / ") : null;
    $("rwy").textContent = active || "—";
    if (active !== state.activeEnd) { state.activeEnd = active; state.activeEnds = new Set(ends); styleApproaches(); if (wxData) renderWeather(); }
    const span = state.tMax - state.tMin;
    $("stats-note").textContent = (filtering() ? "Filtered · " : "") + (state.mode === "replay"
      ? `Up to ${hhmm(state.playT || state.tMax)} in the replay`
      : span > 23 * 3600 ? "Last 24 hours" : span > 0 ? `Since ${hhmm(state.tMin)} (recording ${Math.round(span / 3600 * 10) / 10} h so far)` : "Recording just started");

    const board = $("board");
    if (!moves.length) {
      board.innerHTML = `<tr><td colspan="5" class="empty">Waiting for the first movement…</td></tr>`;
    } else {
      // two lines per movement: the board, then who / what / where in plain English for newcomers
      board.innerHTML = moves.slice(0, 80).map((m, i) => {
        const al = R24.airline(m.cs);
        const who = al ? `${al.name} <span class="cs">${esc(m.cs)}</span>` : esc(R24.operator(m.cs, m.meta?.[1], m.meta?.[3]) || (m.meta?.[1] || "Private or local flight"));
        const what = R24.typeName(m.type);
        return `<tr data-hex="${esc(m.hex)}" data-t="${m.t}" class="mv"><td>${hhmm(m.t)}</td><td class="fl">${rarePill(m)}${flightLabel(m.cs)}</td><td>${esc(m.type)}</td><td><span class="tag ${m.kind === "ARR" ? "arr" : "dep"}">${m.kind}</span></td><td>${esc(m.rwy)}</td></tr>
          <tr data-hex="${esc(m.hex)}" data-t="${m.t}" class="mv-sub"><td></td><td colspan="4">${who}${what ? ` · ${esc(what)}` : ""}<span class="rt" data-rt="${esc(m.cs)}" data-kind="${m.kind}">${i < 30 ? routeText(m.cs, m.kind) : ""}</span></td></tr>`;
      }).join("");
    }
    renderRarest();
  }

  // [NZ] 104 – the airline's colour badge plus the number on the ticket; anything else shows its callsign
  function flightLabel(cs) {
    const al = R24.airline(cs);
    return al && al.iata && R24.isFlightNo(cs) ? `${R24.badge(cs, true)}<span>${esc(String(cs).slice(3).replace(/^0+(?=\d)/, ""))}</span>` : al ? `${R24.badge(cs, true)}<span>${esc(cs)}</span>` : `<span>${esc(cs)}</span>`;
  }
  // " · from Sydney" / " · to Sydney" when the published route involves this airport
  const routeKnown = new Map(), routeQueue = [];
  let routeBusy = 0;
  function routeText(cs, kind) {
    if (!R24.airline(cs)) return "";
    if (!routeKnown.has(cs)) { if (!routeQueue.includes(cs)) routeQueue.push(cs); pumpRoutes(); return ""; }
    const r = routeKnown.get(cs);
    const here = (a) => a && (a.iata_code === state.airport);
    const city = (a) => esc(a.municipality || a.name || a.iata_code);
    if (!r) return "";
    if (kind === "ARR" && here(r.destination) && r.origin) return ` · from ${city(r.origin)}`;
    if (kind === "DEP" && here(r.origin) && r.destination) return ` · to ${city(r.destination)}`;
    return "";
  }
  function pumpRoutes() {
    while (routeBusy < 4 && routeQueue.length) {
      const cs = routeQueue.shift();
      routeBusy++;
      lookupRoute(cs).then((r) => {
        routeKnown.set(cs, r || null);
        for (const el of document.querySelectorAll(`[data-rt="${CSS.escape(cs)}"]`)) el.innerHTML = routeText(cs, el.dataset.kind);
      }).finally(() => { routeBusy--; pumpRoutes(); });
    }
  }

  function rarePill(m) {
    const r = rarityOf(m.hex, m.meta, m.cs);
    return r.score >= 40 ? `<span class="rpill t${tierOf(r.score)}" title="${esc(r.label)}">${r.score}</span> ` : "";
  }
  // "Rarest this week": the server's leaderboard (scored at arrival), plus anything rare right now.
  function renderRarest() {
    const el = $("notable");
    const top = (state.stats?.top || []).filter((v) => passes([v.type, v.reg, v.cat, v.mil ? 1 : 0], v.cs, v.hex));
    if (!top.length) { el.innerHTML = `<li class="empty">${state.stats ? "Nothing rare yet. The engine learns as it records." : "Loading…"}</li>`; return; }
    el.innerHTML = top.slice(0, 10).map((v) =>
      `<li data-hex="${esc(v.hex)}" data-t="${v.t}" title="${esc((v.why || []).join("; "))}"><span class="rpill t${tierOf(v.score)}">${v.score}</span><span><b>${esc(R24.typeName(v.type) || "?")}</b> ${R24.badge(v.cs, true)}${esc(v.cs)} <small>${esc(v.reg)}</small><br>${R24.operator(v.cs, v.reg, v.mil) ? `<small class="who">${esc(R24.operator(v.cs, v.reg, v.mil))}</small> · ` : ""}<small class="why">${esc((v.why || [])[0] || v.label)}</small></span><span class="when">${fmtWhen.format(new Date(v.t * 1000))}</span></li>`).join("");
  }

  function jumpTo(hex, t) {
    if (state.mode === "live" && markers.has(hex)) return selectPlane(hex);
    if (!state.tMin || t < state.tMin) return showNotice("That visit is older than the 24-hour replay.");
    if (state.mode !== "replay") setMode("replay");
    state.playing = false; updatePlayButton();
    state.playT = Math.max(state.tMin, t - 90);
    renderReplay(true);
    setTimeout(() => selectPlane(hex), 50);
  }
  // ---------- go-arounds and diversions (found by the server every 5 minutes) ----------
  let evTimer = null;
  async function loadEvents(code) {
    clearTimeout(evTimer);
    evTimer = setTimeout(() => loadEvents(state.airport), 2 * 60 * 1000);
    let d = null;
    try { const r = await fetch(`/api/events/${code}`); if (r.ok) d = await r.json(); } catch {}
    if (code !== state.airport) return;
    const el = $("events");
    if (!d) { el.innerHTML = `<li class="empty">Couldn't load just now.</li>`; return; }
    const tz = AIRPORTS[code].tz || DEFAULT_TZ;
    const dayOf = (t) => new Date(t * 1000).toLocaleDateString("en-CA", { timeZone: tz });
    const today = dayOf(Date.now() / 1000);
    const items = [
      ...d.goarounds.map((g) => ({ ...g, kind: "ga" })),
      ...d.diversions.map((v) => ({ ...v, kind: "dv" })),
    ].sort((a, b) => b.t - a.t);
    const nToday = items.filter((i) => dayOf(i.t) === today);
    if (!items.length) { el.innerHTML = `<li class="empty">No go-arounds in the last 7 days. They show up here within a few minutes.</li>`; return; }
    const nGa = nToday.filter((i) => i.kind === "ga").length, nDv = nToday.filter((i) => i.kind === "dv").length;
    const head = `<li class="ev-sum"><b>${nGa}</b> go-around${nGa === 1 ? "" : "s"}${nDv ? ` and <b>${nDv}</b> diversion${nDv === 1 ? "" : "s"}` : ""} today</li>`;
    el.innerHTML = head + items.slice(0, 8).map((i) => `<li data-hex="${esc(i.hex)}" data-t="${i.t}"><span class="ev-ico ${i.kind}">${i.kind === "ga" ? "↻" : "↪"}</span><span><b>${esc(i.cs)}</b> ${R24.badge(i.cs, true)}<small>${esc(R24.typeName(i.type) || i.type || "")}</small><br><small class="why">${i.kind === "ga" ? `Go-around, runway ${esc(i.rwy)}${i.low ? `, down to ~${i.low} ft` : ""}` : `Diverted here, was going to ${esc(i.toCity || i.to)}`}</small></span><span class="when">${dayOf(i.t) === today ? "" : new Date(i.t * 1000).toLocaleDateString("en-NZ", { weekday: "short", timeZone: tz }) + " "}${new Date(i.t * 1000).toLocaleTimeString("en-NZ", { hour: "numeric", minute: "2-digit", timeZone: tz })}</span></li>`).join("");
  }

  for (const id of ["board", "notable", "events"]) {
    $(id).addEventListener("click", (e) => {
      const row = e.target.closest("[data-hex]");
      if (row) jumpTo(row.dataset.hex, Number(row.dataset.t));
    });
  }

  // ---------- live mode ----------
  // The free feed has the odd slow or failed request. Planes keep gliding on their last course meanwhile,
  // so retry quickly and only say something if it keeps failing for ~20 seconds.
  let liveFails = 0, liveBusy = false;
  // ---------- Listen mode (#83): speaks landings and take-offs out loud ----------
  // For people with low vision, kids, or the site left running on a TV. Uses the browser's own speech; nothing is sent anywhere.
  let listenOn = false, listenAudio = null;
  const sayQueue = [];
  let saying = false;
  const DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "niner"];
  const rwySay = (end) => end ? "runway " + String(end).replace(/\d/g, (d) => DIGITS[d] + " ").replace(/L/, "left").replace(/R/, "right").replace(/C/, "centre").trim() : "";
  function say(text) {
    if (sayQueue.length > 3) sayQueue.shift(); // busy airport: drop the oldest rather than fall behind
    sayQueue.push(text);
    if (!saying) next();
    function next() {
      const t = sayQueue.shift();
      if (!t) { saying = false; return; }
      saying = true;
      const done = () => setTimeout(next, 600);
      if (useSiteVoice()) {
        // the same natural NZ voice on every device, made once on our server and cached; device voice if it fails
        const b64 = btoa(unescape(encodeURIComponent(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        // one audio element, reused: phones only let a page play sound after a tap, and the Listen tap unlocks it
        const a = listenAudio || (listenAudio = new Audio());
        a.src = `/api/voice/${b64}.mp3`;
        let fell = false;
        const fallback = () => { if (fell) return; fell = true; deviceSay(t, done); };
        a.onended = done; a.onerror = fallback;
        a.play().catch(fallback);
        return;
      }
      deviceSay(t, done);
    }
  }
  window.R24_SAY = (t) => { if (listenOn) say(t); };
  function deviceSay(t, done) {
      if (!("speechSynthesis" in window)) return done();
      const u = new SpeechSynthesisUtterance(t);
      const v = pickVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-NZ";
      u.rate = 0.95; u.pitch = 1;
      u.onend = u.onerror = done;
      speechSynthesis.speak(u);
  }
  // The browser's default voice is often the robotic one. Pick the most natural English voice this device has
  // (Edge "Natural", Google, Apple Siri/Enhanced/Premium voices), preferring NZ, Australian or British accents,
  // unless the listener has chosen one from the list.
  const VOICE_KEY = "r24-voice";
  const ROBOTIC = /espeak|zarvox|trinoids|whisper|bad news|bells|boing|bubbles|cellos|wobble|organ|jester|superstar|bahh|albert|fred|junior|ralph|kathy|good news|hysterical|deranged|pipe/i;
  function voiceScore(v) {
    if (!/^en/i.test(v.lang) || ROBOTIC.test(v.name)) return -1;
    let sc = 0;
    if (/natural|neural|premium|enhanced|siri/i.test(v.name)) sc += 50;
    if (/google/i.test(v.name)) sc += 30;
    if (/online/i.test(v.name)) sc += 10;
    if (/en[-_]NZ/i.test(v.lang)) sc += 12; else if (/en[-_]AU/i.test(v.lang)) sc += 10; else if (/en[-_]GB/i.test(v.lang)) sc += 8; else if (/en[-_]US/i.test(v.lang)) sc += 4;
    if (!v.localService) sc += 3; // cloud voices tend to sound better
    return sc;
  }
  function englishVoices() {
    return (speechSynthesis.getVoices?.() || []).filter((v) => voiceScore(v) >= 0).sort((a, b) => voiceScore(b) - voiceScore(a));
  }
  const SITE_VOICE = "__r24";
  function savedVoice() { try { return localStorage.getItem(VOICE_KEY); } catch { return null; } }
  function useSiteVoice() { const w = savedVoice(); return !w || w === SITE_VOICE; }
  function pickVoice() {
    const vs = englishVoices(), want = savedVoice();
    return vs.find((v) => v.name === want) || vs[0] || null;
  }
  function fillVoices() {
    const sel = document.getElementById("listen-voice"); if (!sel) return;
    const vs = englishVoices(), cur = useSiteVoice() ? null : pickVoice();
    sel.innerHTML = `<option value="${SITE_VOICE}"${cur ? "" : " selected"}>Runway 24 voice (NZ)</option>` + vs.map((v) => `<option value="${esc(v.name)}"${cur && v.name === cur.name ? " selected" : ""}>${esc(v.name.replace(/^(Microsoft|Google)\s+/, "").replace(/\s*\(.*\)$/, "").replace(/ Online$/, ""))} (${esc(v.lang)})</option>`).join("");
    sel.hidden = !listenOn;
  }
  if ("speechSynthesis" in window) { speechSynthesis.addEventListener?.("voiceschanged", fillVoices); setTimeout(fillVoices, 500); }
  document.getElementById("listen-voice")?.addEventListener("change", (e) => {
    try { localStorage.setItem(VOICE_KEY, e.target.value); } catch {}
    sayQueue.length = 0; speechSynthesis?.cancel(); say("This is how I'll sound.");
  });

  function spoken(meta, cs) {
    const al = R24.airline(cs);
    const who = al?.name || R24.operator(cs, meta?.[1], meta?.[3]) || "";
    const type = R24.typeName ? R24.typeName(meta?.[0]) : meta?.[0];
    return [who, type].filter(Boolean).join(" ") || "An aircraft";
  }
  function announceChanges(before, after, ap) {
    const rwy = rwySay(state.activeEnd);
    for (const [hex, n] of after) {
      const o = before.get(hex);
      if (!o) continue;
      const wasAir = o.row[4] != null, isAir = n.row[4] != null;
      if (wasAir && !isAir && o.row[4] < 3000) say(`${spoken(n.meta, n.row[1])} just landed${rwy ? " on " + rwy : ""}.`);
      else if (!wasAir && isAir && n.row[7] > 0) say(`${spoken(n.meta, n.row[1])} is taking off${rwy ? " from " + rwy : ""}.`);
    }
  }
  const lt = document.getElementById("listen-toggle");
  if (lt) lt.addEventListener("change", (e) => {
    listenOn = e.target.checked;
    fillVoices();
    if (listenOn) say(`Listening at ${AIRPORTS[state.airport]?.name || "the airport"}. We'll tell you about every landing and take-off.`);
    else { sayQueue.length = 0; speechSynthesis?.cancel(); listenAudio?.pause(); }
  });

  async function pollLive() {
    if (liveBusy) return;
    liveBusy = true;
    try { await pollLiveOnce(); } finally { liveBusy = false; }
  }
  async function pollLiveOnce() {
    const code = state.airport;
    const ap = AIRPORTS[code];
    if (document.hidden) return;
    try {
      // shared, CDN-cached feed: every viewer of this airport gets the same answer for a few seconds
      const res = await fetch(`/api/live/${code}`, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error(res.status);
      const d = await res.json();
      if (code !== state.airport) return;
      // both live sources are down and the server sent its last recorded frame (up to a minute old):
      // only worth showing on an empty map, otherwise keep the planes we have gliding
      if (d.stale && state.live.size) throw new Error("stale");
      const now = performance.now();
      const fresh = new Map();
      for (const r of d.rows) {
        fresh.set(r[0], { row: r, meta: d.meta[r[0]], at: now });
        const tr = state.liveTrail.get(r[0]) || [];
        tr.push([d.t, r[2], r[3]]);
        while (tr.length && d.t - tr[0][0] > TRAIL_SECONDS) tr.shift();
        state.liveTrail.set(r[0], tr);
      }
      if (listenOn) announceChanges(state.live, fresh, ap);
      state.live = fresh;
      $("n-air").textContent = d.rows.filter((r) => r[4] != null).length;
      liveFails = 0;
      if (d.stale) showNotice("The live feed is down for a moment. Showing the last recorded positions…");
      else hideNotice();
    } catch (e) {
      liveFails++;
      if (liveFails >= 3) showNotice("The live feed is slow right now. Still trying…");
      if (liveFails === 1) setTimeout(() => state.mode === "live" && code === state.airport && pollLive(), 2000);
    }
  }

  function renderLive() {
    const now = performance.now();
    const nowS = Date.now() / 1000;
    for (const [hex, { row, meta, at }] of state.live) {
      const [, cs, lat, lon, alt, gs, trk, vr] = row;
      if (!passes(meta, cs, hex)) continue;
      const dt = Math.min((now - at) / 1000, 25); // keep gliding through a missed update or two
      let plat = lat, plon = lon;
      if (alt != null && gs > 30) {
        const dnm = (gs * dt) / 3600;
        plat = lat + (dnm * Math.cos(toRad(trk))) / 60;
        plon = lon + (dnm * Math.sin(toRad(trk))) / (60 * Math.cos(toRad(lat)));
      }
      const trailPts = [];
      const live = state.liveTrail.get(hex) || [];
      const firstLive = live.length ? live[0][0] : Infinity;
      const hist = state.tracks.get(hex);
      if (hist) for (const p of hist.pts) if (p[0] > nowS - TRAIL_SECONDS && p[0] < firstLive) trailPts.push([p[1], p[2]]);
      for (const p of live) trailPts.push([p[1], p[2]]);
      trailPts.push([plat, plon]);
      placeMarker(hex, meta, { lat: plat, lon: plon, alt, gs, trk, vr, cs }, trailPts);
      if (state.selected?.hex === hex && state.selected.path?.length) extendSelectedPath(plat, plon);
    }
    sweepMarkers();
  }
  let lastPathExtend = 0;
  function extendSelectedPath(lat, lon) {
    const t = performance.now();
    if (t - lastPathExtend < 2000) return;
    lastPathExtend = t;
    const p = state.selected.path;
    const last = p[p.length - 1];
    if (!last || distNm(last[0], last[1], lat, lon) > 0.2) { p.push([lat, lon]); drawFlight(); }
  }

  // ---------- replay mode ----------
  function sampleAt(pts, t) {
    let lo = 0, hi = pts.length - 1;
    if (t < pts[0][0] || t > pts[hi][0] + 30) return null;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (pts[mid][0] <= t) lo = mid; else hi = mid - 1; }
    const a = pts[lo], b = pts[lo + 1];
    if (!b) return { idx: lo, p: a, f: 0 };
    if (b[0] - a[0] > GAP_SECONDS) return t - a[0] < 30 ? { idx: lo, p: a, f: 0 } : null;
    const f = (t - a[0]) / (b[0] - a[0]);
    return {
      idx: lo, f,
      p: [t, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f,
        a[3] == null || b[3] == null ? (f < 0.5 ? a[3] : b[3]) : Math.round(a[3] + (b[3] - a[3]) * f),
        Math.round(a[4] + (b[4] - a[4]) * f), Math.round(lerpAngle(a[5], b[5], f)), a[6], a[7]],
    };
  }

  // Timelapse "light trails": every path flown so far, painted with additive glow on a canvas.
  const lightTrails = (() => {
    const canvas = L.DomUtil.create("canvas", "light-canvas", map.getPane("light"));
    const ctx = canvas.getContext("2d");
    let drawnTo = 0;
    function place() {
      const size = map.getSize(), dpr = window.devicePixelRatio || 1;
      canvas.width = size.x * dpr; canvas.height = size.y * dpr;
      canvas.style.width = size.x + "px"; canvas.style.height = size.y + "px";
      L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function segs(from, to) {
      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = 1.4; ctx.lineCap = "round";
      for (const [hex, tr] of state.tracks) {
        const pts = tr.pts;
        if (!passes(tr.meta, pts[pts.length - 1][7], hex)) continue;
        for (let i = 1; i < pts.length; i++) {
          const b = pts[i];
          if (b[0] <= from) continue;
          if (pts[i - 1][0] > to) break;
          const a = pts[i - 1];
          if (b[0] - a[0] > GAP_SECONDS) continue;
          let bx = b;
          if (b[0] > to) { // partial segment up to the playhead
            const f = (to - a[0]) / (b[0] - a[0]);
            bx = [to, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, b[3], b[4], b[5], b[6]];
          }
          const cls = classOf(b[3], b[6]);
          if (cls === "gnd") continue;
          const p1 = map.latLngToContainerPoint([a[1], a[2]]), p2 = map.latLngToContainerPoint([bx[1], bx[2]]);
          ctx.strokeStyle = cls === "arr" ? "rgba(61,220,132,0.3)" : cls === "dep" ? "rgba(255,140,40,0.28)" : "rgba(255,255,255,0.13)";
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
      }
    }
    function full() {
      place(); ctx.clearRect(0, 0, canvas.width, canvas.height); drawnTo = state.tMin;
      if (on()) { segs(state.tMin - 1, state.playT); drawnTo = state.playT; }
    }
    const on = () => state.mode === "replay" && state.lightTrails && state.tMax > 0;
    map.on("moveend zoomend resize", () => full());
    map.on("zoomstart", () => (canvas.style.opacity = 0));
    map.on("zoomend", () => (canvas.style.opacity = 1));
    return {
      update(t) {
        if (!on()) { if (drawnTo) { ctx.clearRect(0, 0, canvas.width, canvas.height); drawnTo = 0; } return; }
        if (!drawnTo || t < drawnTo || t - drawnTo > 7200) return full();
        if (t > drawnTo) { segs(drawnTo, t); drawnTo = t; }
      },
      reset: () => { drawnTo = 0; full(); },
    };
  })();

  let lastPanelT = 0;
  function renderReplay(force) {
    const t = state.playT;
    let inAir = 0;
    for (const [hex, tr] of state.tracks) {
      const s = sampleAt(tr.pts, t);
      if (!s) continue;
      const p = s.p;
      if (!passes(tr.meta, p[7], hex)) continue;
      const trailPts = [];
      for (let i = s.idx; i >= 0 && t - tr.pts[i][0] < TRAIL_SECONDS; i--) {
        if (i < s.idx && tr.pts[i + 1][0] - tr.pts[i][0] > GAP_SECONDS) break;
        trailPts.push([tr.pts[i][1], tr.pts[i][2]]);
      }
      trailPts.reverse(); trailPts.push([p[1], p[2]]);
      if (p[3] != null) inAir++;
      placeMarker(hex, tr.meta, { lat: p[1], lon: p[2], alt: p[3], gs: p[4], trk: p[5], vr: p[6], cs: p[7] }, trailPts);
    }
    sweepMarkers();
    lightTrails.update(t);
    $("n-air").textContent = inAir;
    $("replay-time").textContent = t ? hhmm(t) : "--:--";
    $("replay-day").textContent = t ? fmtDay.format(new Date(t * 1000)) : "";
    const span = state.tMax - state.tMin || 1;
    $("scrub").value = Math.round(((t - state.tMin) / span) * 1000);
    if (force || Math.abs(t - lastPanelT) > 60) { lastPanelT = t; renderPanels(); }
    drawHistogram();
  }

  function drawTicks() {
    const el = $("ticks");
    el.innerHTML = "";
    if (!state.tMax) return;
    const span = state.tMax - state.tMin;
    const step = span > 12 * 3600 ? 3 * 3600 : span > 4 * 3600 ? 3600 : 1800;
    for (let t = Math.ceil(state.tMin / step) * step; t <= state.tMax; t += step) {
      const s = document.createElement("span");
      s.style.left = `${((t - state.tMin) / span) * 100}%`;
      s.textContent = hhmm(t);
      el.appendChild(s);
    }
  }

  function drawHistogram() {
    const c = $("histo");
    if (!c || $("replay-bar").hidden) return;
    const w = (c.width = c.clientWidth * devicePixelRatio), h = (c.height = 34 * devicePixelRatio);
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    const span = state.tMax - state.tMin;
    if (span <= 0) return;
    const bins = Math.max(12, Math.min(96, Math.round(span / 900)));
    const arr = new Array(bins).fill(0), dep = new Array(bins).fill(0);
    for (const m of state.movements) {
      const b = Math.min(bins - 1, Math.floor(((m.t - state.tMin) / span) * bins));
      if (b < 0) continue;
      (m.kind === "ARR" ? arr : dep)[b]++;
    }
    const max = Math.max(1, ...arr.map((a, i) => a + dep[i]));
    const bw = w / bins;
    const playX = ((state.playT - state.tMin) / span) * w;
    for (let i = 0; i < bins; i++) {
      const x = i * bw, past = x + bw <= playX + bw;
      const ha = (arr[i] / max) * (h - 2), hd = (dep[i] / max) * (h - 2);
      ctx.globalAlpha = past ? 1 : 0.35;
      ctx.fillStyle = "#3ddc84"; ctx.fillRect(x + 1, h - ha, bw - 2, ha);
      ctx.fillStyle = "#ff9a3c"; ctx.fillRect(x + 1, h - ha - hd, bw - 2, hd);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#00e5f5"; ctx.fillRect(playX - 1, 0, 2 * devicePixelRatio, h);
  }

  function tick(ts) {
    const dt = state.lastFrame ? (ts - state.lastFrame) / 1000 : 0;
    state.lastFrame = ts;
    if (state.mode === "live") {
      renderLive();
    } else if (state.tMax) {
      if (state.playing) {
        state.playT += dt * state.speed;
        if (state.playT >= state.tMax) { state.playT = state.tMax; state.playing = false; updatePlayButton(); }
      }
      renderReplay(false);
    }
    requestAnimationFrame(tick);
  }

  // ---------- UI wiring ----------
  function showNotice(msg) { const n = $("notice"); n.textContent = msg; n.hidden = false; }
  function hideNotice() { $("notice").hidden = true; }

  function updatePlayButton() { $("play").textContent = state.playing ? "❚❚" : "▶"; $("play").setAttribute("aria-label", state.playing ? "Pause" : "Play"); }
  $("play").addEventListener("click", () => {
    if (!state.tMax) return;
    if (!state.playing && state.playT >= state.tMax) state.playT = state.tMin;
    state.playing = !state.playing; updatePlayButton();
  });
  $("scrub").addEventListener("input", (e) => {
    state.playT = state.tMin + (Number(e.target.value) / 1000) * (state.tMax - state.tMin);
    renderReplay(true);
  });
  $("speeds").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-speed]"); if (!b) return;
    state.speed = Number(b.dataset.speed);
    for (const x of $("speeds").querySelectorAll("button[data-speed]")) x.classList.toggle("on", x === b);
  });
  $("light-toggle").addEventListener("click", (e) => {
    state.lightTrails = !state.lightTrails;
    e.currentTarget.classList.toggle("on", state.lightTrails);
    lightTrails.reset();
    renderReplay(true);
  });
  function applyFilter() {
    clearMarkers();
    if (state.selected) clearSelection();
    lightTrails.reset();
    if (state.mode === "replay") renderReplay(true); else renderPanels();
  }
  $("filters").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    filter.kind = b.dataset.f;
    for (const x of $("filters").children) x.classList.toggle("on", x === b);
    applyFilter();
  });
  let searchTimer;
  $("search").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { filter.q = e.target.value.trim().toUpperCase(); applyFilter(); }, 200);
  });
  $("labels").addEventListener("change", (e) => document.body.classList.toggle("no-labels", !e.target.checked));

  function setMode(mode) {
    state.mode = mode;
    window.r24t?.("feature", mode);
    for (const b of document.querySelectorAll(".mode")) b.classList.toggle("on", b.dataset.mode === mode);
    $("replay-bar").hidden = mode !== "replay";
    document.body.classList.toggle("mode-replay", mode === "replay");
    clearMarkers(); clearSelection();
    if (mode === "replay") {
      const span = state.tMax - state.tMin;
      if (!state.tMax) showNotice("No recorded data yet. The collector saves a snapshot every minute; check back shortly.");
      else if (span < 23 * 3600) showNotice(`Recording started ${hhmm(state.tMin)}. The replay grows until it covers a full 24 hours.`);
      else hideNotice();
      if (!state.playT || state.playT > state.tMax) state.playT = state.tMin;
      state.playing = !!state.tMax; updatePlayButton();
      drawTicks(); lightTrails.reset(); renderReplay(true);
    } else {
      hideNotice(); state.playing = false; lightTrails.update(0); renderPanels();
    }
    history.replaceState(null, "", `#${state.airport.toLowerCase()}${mode === "replay" ? "/replay" : ""}`);
  }
  for (const b of document.querySelectorAll(".mode")) b.addEventListener("click", () => setMode(b.dataset.mode));

  // Airport picker: the current airport, and a menu grouped by country (too many airports for a row of buttons)
  // Country for grouping: an airport's own "country" if set (add it for new countries), else from its time zone.
  const TZ_COUNTRY = { "Pacific/Auckland": "New Zealand", "Europe/London": "United Kingdom", "Europe/Amsterdam": "Netherlands" };
  const countryOf = (a) => a.country || (!a.tz ? "New Zealand" : TZ_COUNTRY[a.tz] || (a.tz.startsWith("Australia/") ? "Australia" : a.tz.startsWith("America/") ? "United States" : a.tz.split("/")[0]));
  function buildAirportButtons() {
    $("airports").innerHTML = `<button type="button" class="ap-current" aria-haspopup="dialog"><b></b><span></span><i>▾</i></button>`;
    $("airports").querySelector(".ap-current").addEventListener("click", () => openBoard(true));
  }

  // ---------- airport board: pick an airport (scales to any number of airports) ----------
  // Shown to first-time visitors on runway24.live, and from the airport button. Search, country filters,
  // "Near you" from the browser's time zone (no location permission), live counts from /api/now (one shared,
  // cached request for every airport), and the preview picture of a real day of traffic at each.
  const LAST_KEY = "r24-last-airport";
  const board = { built: false, filter: "all", q: "", now: null, timer: null };
  const myTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })();
  // Airports near the visitor, from their time zone only: same zone, else same country, else same region.
  const nearYou = () => {
    if (!myTz) return [];
    const list = Object.values(AIRPORTS), tzOf = (a) => a.tz || DEFAULT_TZ;
    const exact = list.filter((a) => tzOf(a) === myTz);
    if (exact.length) return exact;
    const mine = countryOf({ tz: myTz });
    const sameCountry = list.filter((a) => countryOf(a) === mine);
    if (sameCountry.length) return sameCountry;
    return list.filter((a) => tzOf(a).split("/")[0] === myTz.split("/")[0]);
  };
  const localTime = (a) => new Intl.DateTimeFormat("en-NZ", { hour: "numeric", minute: "2-digit", timeZone: a.tz || DEFAULT_TZ }).format(new Date());
  const isNight = (a) => { const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: a.tz || DEFAULT_TZ }).format(new Date())); return h < 6 || h >= 20; };
  const card = (a) => {
    const n = board.now?.airports?.[a.code];
    return `<button type="button" class="ap-card" data-code="${a.code}">
      <span class="ap-img" style="background-image:url(/og/${a.code.toLowerCase()}.png)"></span>
      <span class="ap-info"><b>${a.code}</b><span class="ap-name">${esc(a.name)}</span>
        <span class="ap-meta"><span>${isNight(a) ? "🌙" : "☀️"} ${localTime(a)}</span>${n ? `<span class="ap-live"><i></i>${n.air} in the air</span>` : ""}</span></span>
    </button>`;
  };
  function renderBoard() {
    const all = Object.values(AIRPORTS);
    const q = board.q.trim().toLowerCase();
    const match = (a) => !q || [a.code, a.name, countryOf(a)].some((t) => t.toLowerCase().includes(q));
    const near = nearYou();
    const countries = [...new Set(all.map(countryOf))];
    $("apb-filters").innerHTML = ["all", ...(near.length ? ["near"] : []), "busy", ...countries].map((f) =>
      `<button type="button" data-f="${esc(f)}" class="${board.filter === f ? "on" : ""}">${f === "all" ? "All airports" : f === "near" ? "Near you" : f === "busy" ? "Busiest now" : esc(f)}</button>`).join("");
    let html = "";
    if (q || board.filter === "busy") {
      let list = all.filter(match);
      if (board.filter === "busy") list = list.sort((x, y) => (board.now?.airports?.[y.code]?.air ?? 0) - (board.now?.airports?.[x.code]?.air ?? 0));
      html = list.length ? `<div class="ap-grid">${list.map(card).join("")}</div>` : `<p class="apb-none">No airport matches “${esc(board.q)}” yet. More are on the way.</p>`;
    } else if (board.filter === "near") {
      html = `<div class="ap-grid">${near.map(card).join("")}</div>`;
    } else {
      const groups = board.filter === "all" ? countries : [board.filter];
      if (board.filter === "all" && near.length) html += `<h3>Near you</h3><div class="ap-grid">${near.map(card).join("")}</div>`;
      for (const c of groups) {
        const list = all.filter((a) => countryOf(a) === c && !(board.filter === "all" && near.includes(a)));
        if (list.length) html += `<h3>${esc(c)}</h3><div class="ap-grid">${list.map(card).join("")}</div>`;
      }
    }
    $("apb-list").innerHTML = html;
  }
  async function loadNow() {
    try { board.now = await (await fetch("/api/now")).json(); } catch {}
    if (!$("apb").hidden) renderBoard();
  }
  function buildBoard() {
    if (board.built) return;
    board.built = true;
    $("apb-count").textContent = Object.keys(AIRPORTS).length;
    $("apb-filters").addEventListener("click", (e) => { const b = e.target.closest("button[data-f]"); if (!b) return; board.filter = b.dataset.f; renderBoard(); });
    $("apb-search").addEventListener("input", (e) => { board.q = e.target.value; renderBoard(); });
    $("apb-list").addEventListener("click", (e) => {
      const b = e.target.closest(".ap-card"); if (!b) return;
      closeBoard();
      if (b.dataset.code !== state.airport) selectAirport(b.dataset.code, state.mode || "live");
    });
    $("apb-close").addEventListener("click", closeBoard);
    $("apb").addEventListener("click", (e) => { if (e.target.id === "apb") closeBoard(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("apb").hidden) closeBoard(); });
  }
  function openBoard(canClose) {
    buildBoard();
    $("apb-close").hidden = !canClose;
    board.filter = "all"; board.q = ""; $("apb-search").value = "";
    renderBoard();
    $("apb").hidden = false;
    document.body.classList.add("apb-open");
    loadNow();
    clearInterval(board.timer); board.timer = setInterval(loadNow, 60000);
  }
  function closeBoard() {
    $("apb").hidden = true;
    document.body.classList.remove("apb-open");
    clearInterval(board.timer);
  }

  // ---------- weather now: the airport's METAR, with crosswind on the runway in use ----------
  var wxData = null, wxTimer = null;
  // Radio: tower, ground, approach and ATIS frequencies (a static file built from OurAirports by video/radio.mjs)
  let radioData = null;
  async function loadRadio(code) {
    try { radioData ??= await (await fetch("/data/radio.json")).json(); } catch { radioData = null; }
    if (code !== state.airport) return;
    const a = radioData?.airports?.[code];
    $("radio").hidden = !a || !a.freqs.length;
    // Live ATC button by the map key: hidden in New Zealand (LiveATC has no NZ feeds) and where we know no frequencies
    if ($("atc-btn")) { $("atc-btn").hidden = !a?.icao || /^NZ/.test(a.icao) || !a.freqs?.length; if (a?.icao) $("atc-btn").href = `https://www.liveatc.net/search/?icao=${encodeURIComponent(a.icao)}`; }
    if (!a) return;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    $("radio-list").innerHTML = a.freqs.map((f) => `<li><span>${esc(f.role)}${f.name ? ` <i>· ${esc(f.name)}</i>` : ""}</span><b>${esc(f.mhz)}</b></li>`).join("");
    // checked against the official AIP, or the community list (which can be years out of date)
    const when = a.checked ? new Date(a.checked + "T12:00:00Z").toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
    $("radio-note").innerHTML = a.checked
      ? `Checked against the official ${esc(a.source)} on ${esc(when)}. For listening only: always use current official charts to fly.`
      : `From <a href="https://ourairports.com" target="_blank" rel="noopener">OurAirports</a>, a community list that can be out of date. Not yet checked against official charts.`;
    $("radio-live").href = `https://www.liveatc.net/search/?icao=${encodeURIComponent(a.icao)}`;
    $("radio-live").onclick = () => window.r24t?.("feature", "liveatc");
  }
  async function loadWeather(code) {
    clearTimeout(wxTimer);
    wxTimer = setTimeout(() => loadWeather(state.airport), 10 * 60 * 1000);
    try {
      const r = await fetch(`/api/weather/${code}`);
      const d = await r.json();
      if (code !== state.airport) return;
      wxData = d.missing || d.error || !d.icao ? null : d;
    } catch { wxData = null; }
    renderWeather();
  }
  function renderWeather() {
    const d = wxData, ap = AIRPORTS[state.airport];
    $("wx").hidden = !d;
    if (!d) return;
    const kt = (n) => `${Math.round(n)} kt`;
    const num = (n) => Math.round(n).toLocaleString("en-NZ");
    const calm = !d.wspd;
    const dir = d.wdir === "VRB" || typeof d.wdir !== "number" ? "Variable" : `${String(Math.round(d.wdir)).padStart(3, "0")}°`;
    $("wx-wind").textContent = calm ? "Calm" : `${dir} ${kt(d.wspd)}${d.wgst ? ` G${d.wgst}` : ""}`;
    // runway ends: the first end of each strip points along hdg (true), the second the opposite way
    const ends = [];
    for (const rw of ap.runways || []) if (rw.hdg != null) { ends.push({ name: rw.ends[0], hdg: rw.hdg }); ends.push({ name: rw.ends[1], hdg: (rw.hdg + 180) % 360 }); }
    let xw = null, which = null;
    if (!calm && typeof d.wdir === "number" && ends.length) {
      const comp = (e) => { const a = ((d.wdir - e.hdg) * Math.PI) / 180; return { head: d.wspd * Math.cos(a), cross: Math.abs(d.wspd * Math.sin(a)), gcross: Math.abs((d.wgst || d.wspd) * Math.sin(a)) }; };
      const inUse = [...(state.activeEnds || [])][0];
      const e = (inUse && ends.find((x) => x.name === inUse)) || ends.map((x) => ({ ...x, ...comp(x) })).sort((a, b) => b.head - a.head)[0];
      const c = comp(e); xw = c; which = e.name + (inUse ? "" : " (likely)");
    }
    $("wx-xw-lbl").textContent = which ? `Crosswind · ${which}` : "Crosswind";
    $("wx-xw").textContent = xw ? `${Math.round(xw.cross)}${d.wgst ? ` G${Math.round(xw.gcross)}` : ""} kt` : calm ? "None" : "—";
    $("wx-xw").className = xw ? (xw.gcross >= 30 ? "bad" : xw.gcross >= 20 ? "warn" : "") : "";
    const vis = String(d.visib ?? "");
    const km = vis.endsWith("+") ? null : Number(vis) * 1.609;
    $("wx-vis").textContent = vis.endsWith("+") ? "10 km +" : Number.isFinite(km) ? (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 5 ? 1 : 0)} km`) : "—";
    const ceil = (d.clouds || []).filter((c) => /BKN|OVC|VV/.test(c.cover) && c.base != null).sort((a, b) => a.base - b.base)[0];
    const few = (d.clouds || []).filter((c) => c.base != null).sort((a, b) => a.base - b.base)[0];
    $("wx-cloud").textContent = ceil ? `${num(ceil.base)} ft` : few ? `${num(few.base)} ft (patchy)` : "Clear";
    $("wx-cloud").className = ceil ? (ceil.base < 500 ? "bad" : ceil.base < 1000 ? "warn" : "") : "";
    const CAT = { VFR: ["good", "Good"], MVFR: ["marg", "Marginal"], IFR: ["poor", "Poor"], LIFR: ["vpoor", "Very poor"] };
    const [cls, word] = CAT[d.cat] || ["", ""];
    const why = d.wx ? ` (${d.wx})` : ceil && ceil.base < 1000 ? " (low cloud)" : km != null && km < 5 ? " (low visibility)" : "";
    const stormy = (d.wgst || 0) >= 35 || d.wspd >= 25 || (xw && xw.gcross >= 30);
    $("wx-flag").hidden = !stormy; $("wx-flag").textContent = "WINDY";
    const odds = stormy ? "Strong, gusty wind: go-arounds are more likely." : cls === "vpoor" || cls === "poor" ? "Low cloud or poor visibility: delays and diversions are more likely." : "";
    const when = d.time ? new Date(d.time).toLocaleTimeString("en-NZ", { hour: "numeric", minute: "2-digit", timeZone: ap.tz || DEFAULT_TZ }) : "";
    $("wx-cat").innerHTML = `${word ? `Conditions: <b class="${cls}">${word}${esc(why)}</b>` : ""}${odds ? ` · ${esc(odds)}` : ""}${when ? ` <small>· report ${when}</small>` : ""}`;
    $("wx-raw").textContent = d.raw || "";
  }
  $("wx-raw-btn")?.addEventListener("click", (e) => { e.preventDefault(); $("wx-raw").hidden = !$("wx-raw").hidden; window.r24t?.("feature", "metar"); });

  async function selectAirport(code, mode) {
    state.airport = code;
    window.R24AIRPORT = AIRPORTS[code];
    document.dispatchEvent(new CustomEvent("r24:airport", { detail: AIRPORTS[code] }));
    window.r24t?.("airport", code);
    loadWeather(code);
    loadRadio(code);
    if ($("guide-link")) $("guide-link").href = `/guide/${code.toLowerCase()}/`;
    loadEvents(code);
    try { localStorage.setItem(LAST_KEY, code); } catch {}
    const curBtn = $("airports").querySelector(".ap-current");
    if (curBtn) { curBtn.querySelector("b").textContent = code; curBtn.querySelector("span").textContent = AIRPORTS[code].name; }
    const ap = AIRPORTS[code];
    setTimeZone(ap.tz || DEFAULT_TZ);
    if (then.on) toggleThen(false);
    setBase(wantBase, false);
    $("clock").textContent = fmtTime.format(new Date());
    $("clock-label").textContent = ap.tz ? `${ap.code} time` : "NZ time";
    map.setView([ap.lat, ap.lon], ap.zoom);
    document.title = `Runway 24 Live – ${ap.name} Airport live and 24-hour replay`;
    $("alerts-airport").value = code;
    $("alerts-ap-name").textContent = ap.name;
    state.tracks = new Map(); state.hoursLoaded = new Map(); state.movements = []; state.activeEnd = null; state.activeEnds = new Set();
    state.live = new Map(); state.liveTrail = new Map(); state.tMin = state.tMax = 0; state.playT = 0;
    clearMarkers(); clearSelection(); drawAirport(ap); renderPanels();
    state.stats = null; renderRarest();
    await Promise.all([pollLive(), loadHistory(code), rarityReady.then(() => loadStats(code))]);
    setMode(mode);
  }

  $("alerts-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, ok = $("alerts-ok");
    const fd = new FormData(f);
    const body = Object.fromEntries(["email", "airport", "custom", "company"].map((k) => [k, fd.get(k) || ""]));
    for (const k of ["rare", "quad", "wide", "mil"]) body[k] = fd.get(k) === "on";
    const btn = f.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const r = await fetch("/api/alerts/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Couldn't sign you up. Please try again.");
      ok.textContent = j.confirmed ? "Updated. Your alert choices are saved. ✈" : "Nearly there: check your email and click the confirm link. ✈";
      ok.classList.remove("err"); ok.hidden = false;
      f.querySelector(".row").hidden = true; f.querySelector("fieldset").disabled = true;
    } catch (err) {
      ok.textContent = err.message; ok.classList.add("err"); ok.hidden = false; btn.disabled = false;
    }
  });

  setInterval(() => ($("clock").textContent = fmtTime.format(new Date())), 1000);
  $("clock").textContent = fmtTime.format(new Date());

  // ---------- start ----------
  const params = new URLSearchParams(location.search);
  let pendingFocus = params.get("f");
  if (params.get("alerts") === "confirmed") setTimeout(() => showNotice("You're all set: alerts confirmed. We'll email you when something rare is inbound. ✈"), 1500);
  if (params.size) history.replaceState(null, "", location.pathname + location.hash);
  // follow a plane from an alert link once it shows up
  const focusTimer = setInterval(() => {
    if (!pendingFocus) return clearInterval(focusTimer);
    const m = markers.get(pendingFocus.toLowerCase());
    if (m?.data) { selectPlane(pendingFocus.toLowerCase()); $("flight-fit").click(); pendingFocus = null; }
  }, 1000);
  setTimeout(() => (pendingFocus = null), 60000);
  // links like runway24.live/#lax switch airport even when the page is already open
  window.addEventListener("hashchange", () => {
    const [h, m] = location.hash.replace("#", "").split("/");
    const c = (h || "").toUpperCase();
    if (AIRPORTS[c] && c !== state.airport) selectAirport(c, m === "replay" ? "replay" : "live");
  });
  const [hashAp, hashMode] = location.hash.replace("#", "").split("/");
  let lastAp = null;
  try { lastAp = localStorage.getItem(LAST_KEY); } catch {}
  const fromHash = AIRPORTS[(hashAp || "").toUpperCase()] ? hashAp.toUpperCase() : null;
  const startAp = fromHash || (AIRPORTS[lastAp] ? lastAp : null) || nearYou()[0]?.code || "AKL";
  buildAirportButtons();
  selectAirport(startAp, hashMode === "replay" ? "replay" : "live");
  // first visit with no airport in the link: let them choose (the nearest airport loads behind the board)
  // runway24.live/live#alerts (from the home page): straight to the rare-plane alert sign-up
  const wantsAlerts = (hashAp || "").toLowerCase() === "alerts";
  if (wantsAlerts) setTimeout(() => { $("alerts-form").scrollIntoView({ behavior: "smooth", block: "center" }); $("alerts-form").querySelector("input[type=email]")?.focus({ preventScroll: true }); }, 900);
  if (!fromHash && !AIRPORTS[lastAp] && !pendingFocus && !wantsAlerts) openBoard(true);
  setInterval(() => state.mode === "live" && pollLive(), LIVE_POLL_MS);
  setInterval(() => loadHistory(state.airport, true), HISTORY_REFRESH_MS);
  setInterval(() => loadStats(state.airport), 5 * 60000);
  window.addEventListener("resize", () => { drawHistogram(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && state.mode === "live") pollLive(); });
  requestAnimationFrame(tick);
})();

// Keep the Satellite/Map switch just below the legend, however many lines the legend wraps to on a phone
(() => {
  const lg = document.querySelector(".legend"), bm = document.getElementById("basemap");
  if (!lg || !bm) return;
  const place = () => { bm.style.top = `${lg.offsetTop + lg.offsetHeight + 6}px`; };
  place(); addEventListener("resize", place);
  if (window.ResizeObserver) new ResizeObserver(place).observe(lg);
})();

// Map key: folded on phones so the map gets the room; the Listen switch stays out
(() => {
  const lg = document.querySelector(".legend"), btn = lg && lg.querySelector(".legend-key");
  if (!btn) return;
  const set = (open) => { lg.classList.toggle("folded", !open); btn.setAttribute("aria-expanded", String(open)); btn.textContent = open ? "Key ▴" : "Key ▾"; };
  set(!matchMedia("(max-width: 600px)").matches);
  btn.addEventListener("click", () => set(lg.classList.contains("folded")));
})();
