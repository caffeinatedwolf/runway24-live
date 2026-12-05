/* Spotting locations, shared by the live map and the airport guides.
   Spotting locations. "ends" = runway ends whose traffic you see well from here.
   Auckland Airport only permits spotting at its designated locations (Carpark R/M and
   Puhinui Lookout) on the airport precinct. Positions via spotterguide.net.
*/
window.R24_SPOTS = {
  AKL: [
    { name: "Puhinui Lookout", official: true, lat: -37.001319, lon: 174.811528, ends: ["23L"],
      sees: "Arrivals onto 23L, plus aircraft lining up. Works best when the wind is from the west or south-west.",
      best: "Late morning to afternoon" },
    { name: "Carpark R / M (top floor)", official: true, lat: -37.005877, lon: 174.790463, ends: ["05R", "23L"],
      sees: "Clear view of the main runway in both directions. Hi-vis vest required; stay within the building.",
      best: "Late morning to afternoon" },
    { name: "Colin Dale Park", lat: -37.006237, lon: 174.836033, ends: ["23L"],
      sees: "Aircraft on final approach to 23L passing overhead. Off-airport, park on the kerb.",
      best: "Early morning" },
  ],
  WLG: [
    { name: "Stewart Duff Drive (south end)", lat: -41.336342, lon: 174.809152, ends: ["34"],
      sees: "Runway 34 arrivals over the water with clear sky behind.", best: "Mornings until ~1pm" },
    { name: "Moa Point Road", lat: -41.335549, lon: 174.804947, ends: ["34"],
      sees: "All runway 34 landings and departures. Limited parking.", best: "Afternoons from ~3pm" },
    { name: "Kekerenga Street lookout", lat: -41.335748, lon: 174.813211, ends: ["34", "16"],
      sees: "Hilltop view: mostly 34 arrivals and departures, some 16 departures.", best: "Mornings until ~1pm" },
    { name: "Tirangi Road", lat: -41.319893, lon: 174.804498, ends: ["16", "34"],
      sees: "Runway 16 arrivals and 34 departures.", best: "Midday to sunset" },
    { name: "Broadway roundabout", lat: -41.325121, lon: 174.808843, ends: ["16", "34"],
      sees: "All runway traffic from a small field by the fence.", best: "Mornings until ~1pm" },
    { name: "George Bolt St viewing area", official: true, lat: -41.326798, lon: 174.804711, ends: ["16", "34"],
      sees: "Signposted public viewing area beside the fence. All runway and taxiway movements.", best: "Afternoons from ~3pm" },
    { name: "Wexford Road vista", lat: -41.318029, lon: 174.809731, ends: ["16"],
      sees: "Runway 16 arrivals and departures from above.", best: "Mornings until ~1pm" },
    { name: "Evans Bay beach", lat: -41.316326, lon: 174.80271, ends: ["16"],
      sees: "Runway 16 arrivals low over the bay.", best: "Afternoons from ~3pm" },
  ],
  // Christchurch Airport's planespotter guide; positions approximate.
  CHC: [
    { name: "Pound Road", lat: -43.5062, lon: 172.5085, ends: ["02"],
      sees: "Runway 02 arrivals on short final.", best: "1pm until sunset" },
    { name: "Harewood Road (western end)", lat: -43.4790, lon: 172.5530, ends: ["02", "20"],
      sees: "Main runway and taxiway from the east side. Closed to cars at the end: walk the last bit.", best: "Sunrise to ~11am" },
  ],
  // Local tip from Dave.
  PMR: [
    { name: "Airport observation point", official: true, lat: -40.3199, lon: 175.6018, ends: ["07", "25"],
      sees: "Corner of Milson Line and Richardsons Line, right at the western end of the runway. Runway 07 arrivals low overhead and 25 departures lifting off towards you.",
      best: "Afternoon to sunset (sun behind you)" },
    { name: "Airport Drive (parking lane)", lat: -40.3251, lon: 175.6230, ends: ["07", "25"],
      sees: "Park in the parking lane on either side of Airport Drive, near the Railway Road roundabout. Side-on view across the field to the runway: all arrivals and departures, both directions.",
      best: "Early morning and evening (you look north, so midday is into the sun)" },
  ],
  // Positions approximate, from the airports' own and spotters' guides.
  SYD: [
    { name: "Shep's Mound", official: true, lat: -33.9486, lon: 151.1687, ends: ["16R", "34L", "07", "25"],
      sees: "Sydney Airport's official spotters' lookout under the control tower, off Ross Smith Ave. All three runways in view, closest to 16R/34L.", best: "Morning to early afternoon" },
    { name: "Lady Robinsons Beach (Kyeemagh)", lat: -33.9545, lon: 151.1625, ends: ["34L", "16R", "07"],
      sees: "Beach on Botany Bay beside the main runway, with heavies lining up and departing.", best: "Afternoon" },
  ],
  MEL: [
    { name: "Sunbury Road viewing area", official: true, lat: -37.6397, lon: 144.8327, ends: ["16", "34"],
      sees: "Official viewing area at Sunbury Rd and Oaklands Rd, directly under the runway 16 approach. Food vans on busy days.", best: "Morning" },
    { name: "Operations Road viewing area", official: true, lat: -37.6830, lon: 144.8335, ends: ["34", "16"],
      sees: "Official car park on the southern perimeter: runway 34 arrivals and aircraft lining up.", best: "Morning (sun behind you)" },
  ],
  BNE: [
    { name: "Fellowship Place (Acacia St)", official: true, lat: -27.3935, lon: 153.1155, ends: ["19L", "01R"],
      sees: "Brisbane Airport's new official spotting area (opened July 2026) with a raised platform and a Fokker F28 tail. Runway 19 landings and taxiing traffic.", best: "Afternoon. Open 6am to sunset" },
  ],
  PER: [
    { name: "Airport Viewing Area (Dunreath Dr)", official: true, lat: -31.9560, lon: 115.9565, ends: ["03", "21"],
      sees: "Official elevated platform 320 m from the main runway: runway 03 arrivals and line-ups, heavy departures off 21.", best: "Afternoon. Open 6:30am–7pm in summer" },
  ],
  SFO: [
    { name: "Bayfront Park (Millbrae)", lat: 37.5995, lon: -122.3790, ends: ["28L", "28R", "01L", "01R"],
      sees: "SFO's most famous spot, at the end of Millbrae Ave: departures off the 1s and views across to runways 28L/R.", best: "Afternoon and evening" },
    { name: "Coyote Point", lat: 37.5895, lon: -122.3255, ends: ["28L", "28R"],
      sees: "Park on the bay: arrivals to the 28s pass right overhead. Small entry fee before 6pm.", best: "Golden hour" },
  ],
  LAX: [
    { name: "In-N-Out Burger & Landing View Park", lat: 33.9533, lon: -118.3964, ends: ["24R", "24L"],
      sees: "Heavies low overhead on final for 24R. Sepulveda Blvd & 92nd St. Park across the street.", best: "Summer evenings" },
    { name: "Imperial Hill (Clutter's Park)", lat: 33.9297, lon: -118.4095, ends: ["25L", "25R", "07L", "07R"],
      sees: "Hilltop view over the south runways: 25R departures and 25L arrivals. Benches and coin binoculars.", best: "Good all day" },
    { name: "Proud Bird restaurant", lat: 33.9345, lon: -118.3786, ends: ["25L"],
      sees: "Runway 25L arrivals passing close by. 11022 Aviation Blvd.", best: "Good all day" },
    { name: "Dockweiler Beach (Vista del Mar)", lat: 33.9330, lon: -118.4440, ends: ["24L", "24R", "25L", "25R"],
      sees: "Departures climbing out over the ocean.", best: "Afternoon" },
  ],
};
