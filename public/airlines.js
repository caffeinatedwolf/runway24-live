/* Runway 24 Live – plain-English names for airlines and aircraft types, shared by every page.
   Airline badges use the airline's brand colour and its two-letter code (not its logo). */
(() => {
  "use strict";
  // ICAO code: [IATA code, name, badge colour, text colour]
  const A = {
    ANZ: ["NZ", "Air New Zealand", "#111111", "#ffffff"], NZM: ["NZ", "Air New Zealand Link", "#111111", "#ffffff"],
    JST: ["JQ", "Jetstar", "#ff5a00", "#ffffff"], QFA: ["QF", "Qantas", "#e0001b", "#ffffff"], QLK: ["QF", "QantasLink", "#e0001b", "#ffffff"],
    VOZ: ["VA", "Virgin Australia", "#cc0f2c", "#ffffff"], SDA: ["S8", "Sounds Air", "#0b5aa8", "#ffffff"], CVA: ["3C", "Air Chathams", "#0a3a6e", "#ffffff"],
    GBA: ["", "Golden Bay Air", "#2a6e3f", "#ffffff"], RXA: ["ZL", "Rex", "#d71920", "#ffffff"], FJI: ["FJ", "Fiji Airways", "#1d8fb0", "#ffffff"],
    ANG: ["PX", "Air Niugini", "#e31b23", "#ffffff"], ACI: ["SB", "Aircalin", "#0b3d7c", "#ffffff"], THT: ["TN", "Air Tahiti Nui", "#00a3b4", "#ffffff"],
    SIA: ["SQ", "Singapore Airlines", "#1d2856", "#f2b33d"], CPA: ["CX", "Cathay Pacific", "#006564", "#ffffff"], UAE: ["EK", "Emirates", "#d71921", "#ffffff"],
    QTR: ["QR", "Qatar Airways", "#5c0632", "#ffffff"], ETD: ["EY", "Etihad", "#bd8b13", "#ffffff"], CES: ["MU", "China Eastern", "#1d3e8a", "#ffffff"],
    CSN: ["CZ", "China Southern", "#0a6dbd", "#ffffff"], CCA: ["CA", "Air China", "#d71921", "#ffffff"], CAL: ["CI", "China Airlines", "#c41e6c", "#ffffff"],
    EVA: ["BR", "EVA Air", "#00713c", "#ffffff"], SJX: ["JX", "Starlux", "#8a7350", "#ffffff"], KAL: ["KE", "Korean Air", "#3d9ad1", "#ffffff"],
    AAR: ["OZ", "Asiana", "#5b4a42", "#ffffff"], JAL: ["JL", "Japan Airlines", "#cc0000", "#ffffff"], ANA: ["NH", "ANA", "#13448f", "#ffffff"],
    MAS: ["MH", "Malaysia Airlines", "#0a2f6b", "#ffffff"], THA: ["TG", "Thai Airways", "#5c2d91", "#ffffff"], GIA: ["GA", "Garuda Indonesia", "#00a3a1", "#ffffff"],
    PAL: ["PR", "Philippine Airlines", "#00205b", "#ffffff"], VNA: ["VN", "Vietnam Airlines", "#00616f", "#ffffff"], ALK: ["UL", "SriLankan", "#003a7d", "#ffffff"],
    AIC: ["AI", "Air India", "#d71920", "#ffffff"], HAL: ["HA", "Hawaiian Airlines", "#6c2a6a", "#ffffff"], UAL: ["UA", "United Airlines", "#0033a0", "#ffffff"],
    AAL: ["AA", "American Airlines", "#0078d2", "#ffffff"], DAL: ["DL", "Delta Air Lines", "#003268", "#ffffff"], SWA: ["WN", "Southwest", "#304cb2", "#ffc72c"],
    ASA: ["AS", "Alaska Airlines", "#01426a", "#ffffff"], JBU: ["B6", "JetBlue", "#003876", "#ffffff"], NKS: ["NK", "Spirit", "#ffec00", "#000000"],
    FFT: ["F9", "Frontier", "#006747", "#ffffff"], MXY: ["MX", "Breeze", "#00a1e0", "#ffffff"], SKW: ["OO", "SkyWest", "#0f2b5b", "#ffffff"],
    ENY: ["MQ", "Envoy", "#0078d2", "#ffffff"], RPA: ["YX", "Republic", "#0b2a5b", "#ffffff"], ASH: ["YV", "Mesa", "#1d3c6e", "#ffffff"],
    ACA: ["AC", "Air Canada", "#d22630", "#ffffff"], WJA: ["WS", "WestJet", "#00aaa5", "#ffffff"], AMX: ["AM", "Aeroméxico", "#0b2343", "#ffffff"],
    VOI: ["Y4", "Volaris", "#6c0f80", "#ffffff"], VIV: ["VB", "Viva Aerobus", "#00a650", "#ffffff"], LAN: ["LA", "LATAM", "#1b0088", "#ffffff"],
    AVA: ["AV", "Avianca", "#d4002a", "#ffffff"], CMP: ["CM", "Copa Airlines", "#0032a0", "#ffffff"], AFR: ["AF", "Air France", "#002157", "#ffffff"],
    BAW: ["BA", "British Airways", "#075aaa", "#ffffff"], VIR: ["VS", "Virgin Atlantic", "#da0530", "#ffffff"], DLH: ["LH", "Lufthansa", "#05164d", "#ffad00"],
    KLM: ["KL", "KLM", "#00a1de", "#ffffff"], SWR: ["LX", "Swiss", "#e2001a", "#ffffff"], THY: ["TK", "Turkish Airlines", "#c70a0c", "#ffffff"],
    ELY: ["LY", "El Al", "#00247d", "#ffffff"], IBE: ["IB", "Iberia", "#d7192d", "#ffd000"], FIN: ["AY", "Finnair", "#0b1560", "#ffffff"],
    SAS: ["SK", "SAS", "#000a5e", "#ffffff"], KZR: ["KC", "Air Astana", "#8a6d3b", "#ffffff"], TAI: ["TA", "Avianca El Salvador", "#d4002a", "#ffffff"],
    FDX: ["FX", "FedEx", "#4d148c", "#ffffff"], UPS: ["5X", "UPS", "#351c15", "#ffb500"], GTI: ["5Y", "Atlas Air", "#00205b", "#ffffff"],
    CLX: ["CV", "Cargolux", "#d71920", "#ffffff"], ABX: ["GB", "ABX Air", "#273a8a", "#ffffff"], PAC: ["PO", "Polar Air Cargo", "#0b2a5b", "#ffffff"],
    CKS: ["K4", "Kalitta Air", "#a6192e", "#ffffff"], NCA: ["KZ", "Nippon Cargo", "#003d7d", "#ffffff"], GEC: ["LH", "Lufthansa Cargo", "#05164d", "#ffad00"],
    SOO: ["", "Southern Air", "#0b2a5b", "#ffffff"], PCO: ["", "Pacific Coastal", "#00609c", "#ffffff"], NJE: ["", "NetJets", "#1d1d1d", "#d4af37"],
    EJA: ["", "NetJets", "#1d1d1d", "#d4af37"], LFT: ["", "Life Flight", "#e31b23", "#ffffff"], RNZ: ["", "Royal NZ Air Force", "#3a4a33", "#ffffff"],
    KIW: ["", "Royal NZ Air Force", "#3a4a33", "#ffffff"], TMN: ["", "Tasman Cargo Airlines", "#0b4f8a", "#ffffff"],
    PAL: ["PR", "Philippine Airlines", "#00205b", "#ffffff"], CRK: ["HX", "Hong Kong Airlines", "#c8102e", "#ffffff"], XAX: ["D7", "AirAsia X", "#e1261c", "#ffffff"],
    SKU: ["H2", "Sky Airline", "#4b2b82", "#ffffff"], CXA: ["MF", "Xiamen Airlines", "#0c5aa6", "#ffffff"], HVN: ["VN", "Vietnam Airlines", "#00616f", "#ffffff"],
  };
  // ICAO type designator: plain-English name
  const T = {
    A388: "Airbus A380", A359: "Airbus A350-900", A35K: "Airbus A350-1000", A332: "Airbus A330-200", A333: "Airbus A330-300", A339: "Airbus A330neo",
    A338: "Airbus A330-800neo", A343: "Airbus A340-300", A346: "Airbus A340-600", A306: "Airbus A300", A310: "Airbus A310",
    A318: "Airbus A318", A319: "Airbus A319", A320: "Airbus A320", A321: "Airbus A321", A19N: "Airbus A319neo", A20N: "Airbus A320neo",
    A21N: "Airbus A321neo", BCS1: "Airbus A220-100", BCS3: "Airbus A220-300",
    B712: "Boeing 717", B732: "Boeing 737-200", B733: "Boeing 737-300", B734: "Boeing 737-400", B737: "Boeing 737-700", B738: "Boeing 737-800",
    B739: "Boeing 737-900", B37M: "Boeing 737 MAX 7", B38M: "Boeing 737 MAX 8", B39M: "Boeing 737 MAX 9", B3XM: "Boeing 737 MAX 10",
    B744: "Boeing 747-400", B748: "Boeing 747-8", B74F: "Boeing 747 Freighter", B752: "Boeing 757-200", B753: "Boeing 757-300",
    B762: "Boeing 767-200", B763: "Boeing 767-300", B764: "Boeing 767-400", B772: "Boeing 777-200", B77L: "Boeing 777-200LR",
    B77W: "Boeing 777-300ER", B773: "Boeing 777-300", B778: "Boeing 777-8", B779: "Boeing 777-9", B788: "Boeing 787-8 Dreamliner",
    B789: "Boeing 787-9 Dreamliner", B78X: "Boeing 787-10 Dreamliner", MD11: "McDonnell Douglas MD-11",
    AT72: "ATR 72", AT75: "ATR 72-500", AT76: "ATR 72-600", AT43: "ATR 42", AT45: "ATR 42-500", AT46: "ATR 42-600",
    DH8A: "Dash 8-100", DH8B: "Dash 8-200", DH8C: "Dash 8-300", DH8D: "Dash 8 Q400", SF34: "Saab 340", SB20: "Saab 2000",
    E170: "Embraer 170", E75L: "Embraer 175", E75S: "Embraer 175", E190: "Embraer 190", E195: "Embraer 195", E290: "Embraer E190-E2",
    E295: "Embraer E195-E2", E135: "Embraer ERJ-135", E145: "Embraer ERJ-145", CRJ2: "Bombardier CRJ-200", CRJ7: "Bombardier CRJ-700",
    CRJ9: "Bombardier CRJ-900", B190: "Beechcraft 1900", J32: "Jetstream 32", JS32: "Jetstream 32", SW4: "Fairchild Metro",
    BE20: "Beechcraft King Air 200", BE30: "Beechcraft King Air 300", BE35: "Beechcraft Bonanza", BE36: "Beechcraft Bonanza", BE58: "Beechcraft Baron",
    BE9L: "Beechcraft King Air 90", B350: "Beechcraft King Air 350", C208: "Cessna Caravan", C150: "Cessna 150", C152: "Cessna 152",
    C172: "Cessna 172 Skyhawk", C182: "Cessna 182 Skylane", C206: "Cessna 206", C210: "Cessna 210", C310: "Cessna 310", C414: "Cessna 414",
    C421: "Cessna 421", C525: "Cessna Citation CJ", C56X: "Cessna Citation Excel", C68A: "Cessna Citation Latitude", C700: "Cessna Citation Longitude",
    PA28: "Piper Cherokee", P28A: "Piper Cherokee", P28B: "Piper Cherokee", P28R: "Piper Arrow", PA31: "Piper Navajo", PA34: "Piper Seneca",
    PA44: "Piper Seminole", PA46: "Piper Malibu", PA18: "Piper Super Cub", SR20: "Cirrus SR20", SR22: "Cirrus SR22", SF50: "Cirrus Vision Jet",
    DA40: "Diamond DA40", DA42: "Diamond DA42", DA62: "Diamond DA62", HR20: "Robin HR200", DR40: "Robin DR400", TB20: "Socata Trinidad",
    TBM7: "TBM 700", TBM8: "TBM 850", TBM9: "TBM 900", PC12: "Pilatus PC-12", PC24: "Pilatus PC-24", PC6T: "Pilatus Porter",
    BN2P: "Britten-Norman Islander", DHC2: "de Havilland Beaver", DHC3: "de Havilland Otter", DHC6: "Twin Otter", GA8: "GippsAero Airvan",
    P750: "Pacific Aerospace 750XL", CT4: "Pacific Aerospace CT/4", ULAC: "Microlight", GLID: "Glider", BALL: "Balloon",
    GLF4: "Gulfstream IV", GLF5: "Gulfstream V", GLF6: "Gulfstream G650", GL5T: "Bombardier Global 5000", GLEX: "Bombardier Global Express",
    GL7T: "Bombardier Global 7500", CL35: "Bombardier Challenger 350", CL60: "Bombardier Challenger 600", F2TH: "Dassault Falcon 2000",
    FA7X: "Dassault Falcon 7X", FA8X: "Dassault Falcon 8X", LJ45: "Learjet 45", LJ60: "Learjet 60", E55P: "Embraer Phenom 300", E50P: "Embraer Phenom 100",
    H25B: "Hawker 800", PRM1: "Beechcraft Premier",
    P8: "Boeing P-8A Poseidon", C130: "Lockheed C-130 Hercules", C30J: "Lockheed C-130J Hercules", C17: "Boeing C-17 Globemaster", C5M: "Lockheed C-5M Super Galaxy", C5: "Lockheed C-5 Galaxy", KC46: "Boeing KC-46 Pegasus", K35R: "Boeing KC-135 Stratotanker",
    A400: "Airbus A400M Atlas", K35R: "Boeing KC-135 Stratotanker", KC2: "Kawasaki C-2", A332M: "Airbus KC-30A tanker", MRTT: "Airbus A330 MRTT",
    E3TF: "Boeing E-3 Sentry", B752M: "Boeing 757 (military)", NH90: "NH90 helicopter", A109: "Leonardo AW109", AW09: "AW09 helicopter",
    T6: "Beechcraft T-6 Texan II", C295: "Airbus C295", P3: "Lockheed P-3 Orion", F18S: "F/A-18 Super Hornet", F35: "F-35 Lightning II",
    R22: "Robinson R22 helicopter", R44: "Robinson R44 helicopter", R66: "Robinson R66 helicopter", AS50: "Airbus H125 Squirrel helicopter",
    AS55: "Airbus AS355 helicopter", AS65: "Airbus Dauphin helicopter", EC20: "Airbus H120 helicopter", EC30: "Airbus H130 helicopter",
    EC35: "Airbus H135 helicopter", EC45: "Airbus H145 helicopter", EC55: "Airbus H155 helicopter", B06: "Bell JetRanger helicopter",
    B407: "Bell 407 helicopter", B412: "Bell 412 helicopter", B429: "Bell 429 helicopter", S76: "Sikorsky S-76 helicopter", H60: "Black Hawk helicopter",
    BK17: "BK 117 helicopter", A139: "AW139 helicopter", A169: "AW169 helicopter", MD52: "MD 520 helicopter", H500: "Hughes 500 helicopter",
  };
  const airline = (cs) => {
    const code = String(cs || "").slice(0, 3).toUpperCase();
    return /^[A-Z]{3}$/.test(code) && /\d/.test(String(cs).slice(3, 4) || "") ? A[code] && { icao: code, iata: A[code][0], name: A[code][1], bg: A[code][2], fg: A[code][3] } : null;
  };
  // "ANZ104" -> "NZ104", the number on the passenger's ticket
  // Alphanumeric callsigns (ANZ186M) are air-traffic-control codes, not ticket numbers: no ticket number for those.
  const isFlightNo = (cs) => /^[A-Z]{3}\d{1,4}$/.test(String(cs || ""));
  const ticket = (cs) => {
    const a = airline(cs);
    return a && a.iata && isFlightNo(cs) ? a.iata + String(cs).slice(3).replace(/^0+(?=\d)/, "") : String(cs || "");
  };
  // who flies it, when it isn't an airline: RNZAF regs are NZ + 4 digits
  const operator = (cs, reg, mil) => {
    const a = airline(cs);
    if (a) return a.name;
    if (/^NZ\d{4}$/.test(reg || "")) return "Royal NZ Air Force";
    if (/^A\d{2}-/.test(reg || "")) return "Royal Australian Air Force";
    if (mil) return "Military";
    return "";
  };
  const typeName = (t) => T[t] || t || "";
  const badge = (cs, small) => {
    const a = airline(cs);
    if (!a) return "";
    return `<span class="al-badge${small ? " sm" : ""}" style="background:${a.bg};color:${a.fg}" title="${a.name}">${a.iata || a.icao}</span>`;
  };
  window.R24 = Object.assign(window.R24 || {}, { AIRLINES: A, TYPES: T, airline, ticket, isFlightNo, operator, typeName, badge });
})();
