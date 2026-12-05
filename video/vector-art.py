"""Vector (SVG) print artwork, solid colours only (no transparency), text turned into shapes.
   python3 video/vector-art.py globe LHR out.svg [hours]
   python3 video/vector-art.py caption in.svg out.svg CODE NAME "DATE" "STATS"
   python3 video/vector-art.py logo out-circle.svg out-full.svg"""
import json, math, sys, urllib.request
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.varLib.instancer import instantiateVariableFont

SITE = "https://runway24.live"
def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={"user-agent": "runway24-live"}), timeout=30) as r: return json.load(r)

def text_path(font, text, size, x, y, anchor="start", letter=0.0):
    """Outline of text as one SVG path; (x, y) = baseline point; anchor start|end."""
    cmap, gs = font.getBestCmap(), font.getGlyphSet()
    upm = font["head"].unitsPerEm; s = size / upm
    names = [cmap.get(ord(c)) or ".notdef" for c in text]
    width = sum(gs[n].width for n in names) * s + letter * size * (len(text) - 1)
    cx = x - width if anchor == "end" else x
    pen = SVGPathPen(gs)
    for n in names:
        gs[n].draw(TransformPen(pen, (s, 0, 0, -s, cx, y)))
        cx += gs[n].width * s + letter * size
    return pen.getCommands(), width

def globe(code, out, hours=24, S=4000):
    A = json.load(open("/tmp/airports.json")); ap = A[code]
    idx = get(f"{SITE}/api/replay/{code}")
    tracks = {}
    for h in (idx.get("hours") or [])[-hours:]:
        try: b = get(f"{SITE}/api/replay/{code}/{h}")
        except Exception: continue
        for _, rows in b["frames"]:
            for r in rows: tracks.setdefault(r[0], []).append((r[2], r[3], r[4]))
    R = ap.get("radiusNm") or 15; cx = cy = S / 2; ppn = S * 0.48 / R; k = math.cos(math.radians(ap["lat"]))
    P = lambda la, lo: (cx + (lo - ap["lon"]) * 60 * k * ppn, cy - (la - ap["lat"]) * 60 * ppn)
    flights = [p for p in tracks.values() if len(p) >= 3]
    boost = min(3, max(1, math.sqrt(900 / max(1, len(flights)))))
    lw = S / 630 * 0.55
    buckets = {}  # (colour, width) -> path data; colours pre-mixed over black, so no transparency
    for pts in flights:
        for (la0, lo0, a0), (la1, lo1, a1) in zip(pts, pts[1:]):
            low = 1 - min(1, min(a0 or 0, a1 or 0) / 12000)
            x0, y0 = P(la0, lo0); x1, y1 = P(la1, lo1)
            if math.hypot(x1 - x0, y1 - y0) > S * 0.35: continue
            q = round(low * 8) / 8  # 9 shades
            # one line can't add up with its neighbours as see-through ones do, so each is drawn brighter
            alpha = min(1.0, (0.38 + 0.62 * q) * (0.75 + 0.25 * boost))
            col = "#%02x%02x%02x" % (round((60 + 60 * q) * alpha), round((170 + 60 * q) * alpha), round(255 * alpha))
            w = round((0.8 + 1.4 * q) * lw, 1)
            buckets.setdefault((col, w), []).append(f"M{x0:.1f} {y0:.1f}L{x1:.1f} {y1:.1f}")
    rw = "".join(f'<path d="M{P(*r["a"])[0]:.1f} {P(*r["a"])[1]:.1f}L{P(*r["b"])[0]:.1f} {P(*r["b"])[1]:.1f}" stroke="#ffffff" stroke-width="{5*lw*1.4:.1f}"/>' for r in ap.get("runways", []))
    order = sorted(buckets, key=lambda cw: cw[0])  # dark first, bright on top
    body = "".join(f'<path d="{"".join(d)}" stroke="{c}" stroke-width="{w}"/>' for (c, w) in order for d in [buckets[(c, w)]])
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}">
<title>{ap["name"]} ({code}): every flight, {hours} hours, Runway 24 Live</title>
<defs><clipPath id="c"><circle cx="{cx}" cy="{cy}" r="{R*ppn:.1f}"/></clipPath></defs>
<g clip-path="url(#c)" fill="none" stroke-linecap="round" stroke-linejoin="round">{body}</g>
<g fill="none">{rw}</g>
</svg>'''
    open(out, "w").write(svg); print(code, len(flights), "flights ->", out, round(len(svg) / 1e6, 1), "MB")

def caption(src, out, code, name, date, stats, S=4000):
    bold = TTFont("/home/claude/fonts-b612/B612-Bold.ttf"); reg = TTFont("/home/claude/fonts-b612/B612-Regular.ttf")
    svg = open(src).read()
    right, y = S - 40, S - 40
    lines = [(reg, stats.upper(), 96, "#ffffff", 30), (reg, date.upper(), 96, "#ffffff", 70), (bold, name.upper(), 104, "#00e5f5", 40), (bold, code, 300, "#ffffff", 0)]
    cut, words = [], []
    for font, t, size, col, gap in lines:
        d, w = text_path(font, t, size, right, y, "end")
        h = size * 0.72
        cut.append(f"M{right-w-50:.0f} {y-h-34:.0f}h{w+90:.0f}v{h+68:.0f}h{-(w+90):.0f}Z")
        words.append(f'<path d="{d}" fill="{col}"/>')
        y -= h + gap
    # cut the flight lines away behind the words (a hole in a clip path: no black ink, no transparency)
    hole = f'<clipPath id="txt"><path clip-rule="evenodd" d="M0 0H{S}V{S}H0Z{"".join(cut)}"/></clipPath>'
    head, rest = svg.split("<defs>", 1)
    svg = head + "<defs>" + hole + rest
    body_start = svg.index("<g clip-path")
    svg = svg[:body_start] + '<g clip-path="url(#txt)">' + svg[body_start:].replace("</svg>", "</g><g>" + "".join(words) + "</g>\n</svg>")
    open(out, "w").write(svg); print("caption ->", out)

def logo(out_circle, out_full):
    em = open("/tmp/logo/emblem.svg").read()
    # solid version: fading gradients end in black instead of see-through (identical on a black shirt)
    em = em.replace('stop-color="#00e5f5" stop-opacity="0"', 'stop-color="#000000"').replace('stop-color="#1aa9c9" stop-opacity="0"', 'stop-color="#000000"')
    em = em.replace('<stop offset=".45" stop-color="#00e5f5" stop-opacity=".25"/>', '<stop offset=".45" stop-color="#003a3e"/>').replace('<stop offset=".8" stop-color="#00e5f5" stop-opacity=".85"/>', '<stop offset=".8" stop-color="#00c3d0"/>')
    em = em.replace(' opacity=".95"', '')
    open(out_circle, "w").write(em)
    vf = TTFont("/home/claude/runway24-live/video/fonts/DMSans.ttf")
    font = instantiateVariableFont(vf, {a.axisTag: (700 if a.axisTag == "wght" else a.maxValue if a.axisTag == "opsz" else a.defaultValue) for a in vf["fvar"].axes}) if "fvar" in vf else vf
    d1, w1 = text_path(font, "runway", 212, 545, 328, letter=-6/212)
    d2, w2 = text_path(font, "24", 212, 545 + w1 - 6, 328, letter=-6/212)
    d3, w3 = text_path(font, ".live", 212, 545 + w1 + w2 - 12, 328, letter=-6/212)
    inner = em[em.index(">") + 1: em.rindex("</svg>")]
    W = int(545 + w1 + w2 + w3 - 12 + 40)
    full = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} 500" width="{W}" height="500">
<g transform="translate(10,-6)">{inner}</g>
<path d="{d1}" fill="#ffffff"/><path d="{d2}" fill="#00e5f5"/><path d="{d3}" fill="#ffffff"/>
</svg>'''
    open(out_full, "w").write(full); print("logos ->", out_circle, out_full)

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "globe": globe(a[1].upper(), a[2], int(a[3]) if len(a) > 3 else 24)
    elif a[0] == "caption": caption(*a[1:])
    elif a[0] == "logo": logo(a[1], a[2])
