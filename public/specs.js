/* Runway 24 Live – aircraft specs for the Comparison lab.
   Published manufacturer figures, rounded. Range and seats vary by version, engines and airline layout.
   len/span/height in metres, mtow in tonnes, range in km, ff = first flight year.
   Planform hints for the true-scale drawing: sweep (degrees), eng = engine layout, wing = "high" for high-wing types. */
(() => {
  const S = {
    A388: { len: 72.7, span: 79.8, height: 24.1, mtow: 575, range: 15200, seats: "about 500–575", engines: "4 × turbofan", ff: 2005, cruise: "Mach 0.85", sweep: 33, eng: "jet4", note: "The world's largest airliner, with two full-length passenger decks." },
    B748: { len: 76.3, span: 68.4, height: 19.4, mtow: 448, range: 14300, seats: "about 410", engines: "4 × turbofan", ff: 2010, cruise: "Mach 0.855", sweep: 37, eng: "jet4", note: "The longest airliner of its day and the last of the 747 line." },
    B744: { len: 70.6, span: 64.4, height: 19.4, mtow: 413, range: 13450, seats: "about 416", engines: "4 × turbofan", ff: 1988, cruise: "Mach 0.855", sweep: 37, eng: "jet4", note: "The classic 'Queen of the Skies', now mostly flying freight." },
    B77W: { len: 73.9, span: 64.8, height: 18.5, mtow: 352, range: 13650, seats: "about 396", engines: "2 × turbofan", ff: 2003, cruise: "Mach 0.84", sweep: 32, eng: "jet2", note: "Long-haul workhorse with the largest engines on any airliner of its time." },
    B77L: { len: 63.7, span: 64.8, height: 18.6, mtow: 348, range: 15840, seats: "about 317", engines: "2 × turbofan", ff: 2005, cruise: "Mach 0.84", sweep: 32, eng: "jet2", note: "The ultra-long-range 777, built for the longest routes." },
    B772: { len: 63.7, span: 60.9, height: 18.5, mtow: 298, range: 13080, seats: "about 313", engines: "2 × turbofan", ff: 1994, cruise: "Mach 0.84", sweep: 32, eng: "jet2", note: "The original 777, the first airliner designed entirely on computer." },
    B789: { len: 62.8, span: 60.1, height: 17.0, mtow: 254, range: 14010, seats: "about 290", engines: "2 × turbofan", ff: 2013, cruise: "Mach 0.85", sweep: 32, eng: "jet2", note: "Carbon-composite Dreamliner, mainstay of Air New Zealand's long-haul fleet." },
    B788: { len: 56.7, span: 60.1, height: 17.0, mtow: 228, range: 13530, seats: "about 248", engines: "2 × turbofan", ff: 2009, cruise: "Mach 0.85", sweep: 32, eng: "jet2", note: "The first Dreamliner, shorter than the 787-9 with the same wing." },
    B78X: { len: 68.3, span: 60.1, height: 17.0, mtow: 254, range: 11730, seats: "about 336", engines: "2 × turbofan", ff: 2017, cruise: "Mach 0.85", sweep: 32, eng: "jet2", note: "The stretched Dreamliner: more seats, less range." },
    A359: { len: 66.8, span: 64.75, height: 17.1, mtow: 283, range: 15000, seats: "about 300–350", engines: "2 × turbofan", ff: 2013, cruise: "Mach 0.85", sweep: 32, eng: "jet2", note: "Airbus's carbon-composite long-hauler, rival to the 787." },
    A35K: { len: 73.8, span: 64.75, height: 17.1, mtow: 319, range: 16100, seats: "about 350–410", engines: "2 × turbofan", ff: 2016, cruise: "Mach 0.85", sweep: 32, eng: "jet2", note: "The stretched A350, chosen by Qantas for its non-stop Sydney–London flights." },
    A333: { len: 63.7, span: 60.3, height: 16.8, mtow: 242, range: 11750, seats: "about 300", engines: "2 × turbofan", ff: 1992, cruise: "Mach 0.82", sweep: 30, eng: "jet2", note: "Long-serving twin used on long-haul and busy regional routes." },
    A332: { len: 58.8, span: 60.3, height: 17.4, mtow: 242, range: 13450, seats: "about 250", engines: "2 × turbofan", ff: 1997, cruise: "Mach 0.82", sweep: 30, eng: "jet2", note: "Shorter, longer-range A330; also the base of the KC-30A tanker." },
    A339: { len: 63.7, span: 64.0, height: 16.8, mtow: 251, range: 13300, seats: "about 290", engines: "2 × turbofan", ff: 2017, cruise: "Mach 0.82", sweep: 30, eng: "jet2", note: "The A330neo: new engines and a longer wing." },
    B763: { len: 54.9, span: 47.6, height: 15.9, mtow: 187, range: 11070, seats: "about 218", engines: "2 × turbofan", ff: 1986, cruise: "Mach 0.80", sweep: 31, eng: "jet2", note: "Smaller widebody, now a common sight as a freighter." },
    B752: { len: 47.3, span: 38.1, height: 13.6, mtow: 116, range: 7250, seats: "about 200", engines: "2 × turbofan", ff: 1982, cruise: "Mach 0.80", sweep: 25, eng: "jet2", note: "Long, powerful single-aisle, famous for steep climbs." },
    B738: { len: 39.5, span: 35.8, height: 12.5, mtow: 79, range: 5440, seats: "about 162–189", engines: "2 × turbofan", ff: 1997, cruise: "Mach 0.785", sweep: 25, eng: "jet2", note: "One of the most-built airliners ever; the Qantas and Virgin Australia domestic workhorse." },
    B38M: { len: 39.5, span: 35.9, height: 12.3, mtow: 82, range: 6570, seats: "about 162–178", engines: "2 × turbofan", ff: 2016, cruise: "Mach 0.79", sweep: 25, eng: "jet2", note: "The 737 MAX 8: new engines and split-tip winglets." },
    B39M: { len: 42.2, span: 35.9, height: 12.3, mtow: 88, range: 6570, seats: "about 178–193", engines: "2 × turbofan", ff: 2017, cruise: "Mach 0.79", sweep: 25, eng: "jet2", note: "The stretched 737 MAX 9." },
    A320: { len: 37.6, span: 35.8, height: 11.8, mtow: 78, range: 6150, seats: "about 150–180", engines: "2 × turbofan", ff: 1987, cruise: "Mach 0.78", sweep: 25, eng: "jet2", note: "The first fly-by-wire airliner and Air New Zealand's domestic jet." },
    A20N: { len: 37.6, span: 35.8, height: 11.8, mtow: 79, range: 6300, seats: "about 150–180", engines: "2 × turbofan", ff: 2014, cruise: "Mach 0.78", sweep: 25, eng: "jet2", note: "The A320neo: bigger, quieter, more efficient engines." },
    A21N: { len: 44.5, span: 35.8, height: 11.8, mtow: 97, range: 7400, seats: "about 180–220", engines: "2 × turbofan", ff: 2016, cruise: "Mach 0.78", sweep: 25, eng: "jet2", note: "The stretched A320neo, Jetstar's main jet across the Tasman." },
    A321: { len: 44.5, span: 35.8, height: 11.8, mtow: 93.5, range: 5950, seats: "about 185–220", engines: "2 × turbofan", ff: 1993, cruise: "Mach 0.78", sweep: 25, eng: "jet2", note: "The original stretched A320." },
    BCS3: { len: 38.7, span: 35.1, height: 11.5, mtow: 70.9, range: 6300, seats: "about 130–160", engines: "2 × turbofan", ff: 2015, cruise: "Mach 0.78", sweep: 25, eng: "jet2", note: "Designed by Bombardier as the C Series, now the Airbus A220." },
    E190: { len: 36.2, span: 28.7, height: 10.6, mtow: 51.8, range: 4540, seats: "about 96–114", engines: "2 × turbofan", ff: 2004, cruise: "Mach 0.78", sweep: 23, eng: "jet2", note: "Brazilian regional jet, used on QantasLink routes." },
    AT76: { len: 27.2, span: 27.1, height: 7.7, mtow: 23, range: 1530, seats: "about 68–78", engines: "2 × turboprop", ff: 1988, cruise: "510 km/h", sweep: 3, eng: "prop2", wing: "high", note: "The backbone of Air New Zealand's regional network." },
    DH8C: { len: 25.7, span: 27.4, height: 7.5, mtow: 19.5, range: 1560, seats: "about 50", engines: "2 × turboprop", ff: 1987, cruise: "530 km/h", sweep: 3, eng: "prop2", wing: "high", note: "Rugged regional turboprop flown by Air New Zealand for decades." },
    DH8D: { len: 32.8, span: 28.4, height: 8.3, mtow: 29.6, range: 2040, seats: "about 78–90", engines: "2 × turboprop", ff: 1998, cruise: "667 km/h", sweep: 3, eng: "prop2", wing: "high", note: "The Q400: one of the fastest turboprop airliners." },
    SF34: { len: 19.7, span: 21.4, height: 6.9, mtow: 13.2, range: 1730, seats: "about 34", engines: "2 × turboprop", ff: 1983, cruise: "520 km/h", sweep: 3, eng: "prop2", note: "Small regional turboprop, flown by Rex in Australia." },
    B190: { len: 17.6, span: 17.7, height: 4.7, mtow: 7.8, range: 700, seats: "19", engines: "2 × turboprop", ff: 1982, cruise: "520 km/h", sweep: 3, eng: "prop2", note: "Tough 19-seater for short regional hops." },
    C208: { len: 11.5, span: 15.9, height: 4.5, mtow: 3.6, range: 1980, seats: "9–13", engines: "1 × turboprop", ff: 1982, cruise: "340 km/h", sweep: 0, eng: "prop1", wing: "high", note: "The Caravan: a flying ute for short strips, skydiving and freight." },
    BE20: { len: 13.3, span: 16.6, height: 4.6, mtow: 5.7, range: 2800, seats: "7–13", engines: "2 × turboprop", ff: 1972, cruise: "530 km/h", sweep: 0, eng: "prop2", note: "The King Air 200, a favourite for air ambulance and charter work." },
    C172: { len: 8.3, span: 11.0, height: 2.7, mtow: 1.1, range: 1185, seats: "4", engines: "1 × piston", ff: 1955, cruise: "226 km/h", sweep: 0, eng: "prop1", wing: "high", note: "The most-produced aircraft in history; where many pilots learn to fly." },
    P8: { len: 39.5, span: 37.6, height: 12.8, mtow: 85.8, range: 7500, seats: "crew of 9", engines: "2 × turbofan", ff: 2009, cruise: "Mach 0.79", sweep: 25, eng: "jet2", note: "Maritime patrol aircraft based on the 737-800, flown by the RNZAF and RAAF." },
    C30J: { len: 29.8, span: 40.4, height: 11.8, mtow: 74.4, range: 5000, seats: "up to 92 troops", engines: "4 × turboprop", ff: 1996, cruise: "640 km/h", sweep: 0, eng: "prop4", wing: "high", note: "The modern Hercules, the RNZAF's new tactical airlifter." },
    C17: { len: 53.0, span: 51.75, height: 16.8, mtow: 265, range: 4480, seats: "up to 102 troops", engines: "4 × turbofan", ff: 1991, cruise: "Mach 0.74", sweep: 25, eng: "jet4", wing: "high", note: "Heavy military transport; regular visitor on Antarctic flights from Christchurch." },
    A400: { len: 45.1, span: 42.4, height: 14.7, mtow: 141, range: 6400, seats: "up to 116 troops", engines: "4 × turboprop", ff: 2009, cruise: "780 km/h", sweep: 15, eng: "prop4", wing: "high", note: "Europe's big turboprop airlifter, with counter-rotating propellers." },
  };
  // a natural rival for the "Compare" link
  const RIVAL = {
    A388: "B748", B748: "A388", B744: "A388", B77W: "A35K", B77L: "A359", B772: "A333", B789: "A359", B788: "A332", B78X: "A35K",
    A359: "B789", A35K: "B77W", A333: "B789", A332: "B788", A339: "B789", B763: "A332", B752: "A21N", B738: "A320", B38M: "A20N",
    B39M: "A21N", A320: "B738", A20N: "B38M", A21N: "B39M", A321: "B39M", BCS3: "E190", E190: "BCS3", AT76: "DH8D", DH8C: "AT76",
    DH8D: "AT76", SF34: "B190", B190: "SF34", C208: "BE20", BE20: "C208", C172: "C208", P8: "B738", C30J: "A400", C17: "A400", A400: "C17",
  };
  window.R24 = Object.assign(window.R24 || {}, { SPECS: S, RIVAL: RIVAL });
})();
