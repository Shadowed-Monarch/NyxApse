#!/usr/bin/env python3
"""Draw the NyxApse game icons (one matching set, works on the dark AND light theme).

Every icon is a self-contained coloured tile with a bold white glyph, so it never depends
on the page background (the old white/dark-only icons vanished on one theme or the other).

Usage (from the project folder):   python3 tools/gen_game_icons.py
Needs:  pip install cairosvg       (and the DejaVu Sans Bold font for the letters/numbers)
Writes the PNGs next to index.html using the file names index.html already uses.
"""
import math, os
import cairosvg

OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = "font-family=\"DejaVu Sans, Verdana, sans-serif\" font-weight=\"700\""
W = "#ffffff"


def wrap(c1, c2, body):
    """512x512 canvas: gradient rounded tile + soft top sheen + hairline rim + glyph."""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient>
  <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
<rect x="10" y="10" width="492" height="492" rx="116" fill="url(#bg)"/>
<rect x="10" y="10" width="492" height="492" rx="116" fill="url(#sheen)"/>
<rect x="11.5" y="11.5" width="489" height="489" rx="114.5" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="3"/>
{body}
</svg>'''


def arc(cx, cy, r_in, r_out, a0, a1):
    """Filled ring sector between two angles (degrees, 0 = right, clockwise)."""
    p = lambda r, a: (cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
    x0, y0 = p(r_out, a0); x1, y1 = p(r_out, a1); x2, y2 = p(r_in, a1); x3, y3 = p(r_in, a0)
    big = 1 if (a1 - a0) % 360 > 180 else 0
    return (f"M{x0:.1f} {y0:.1f} A{r_out} {r_out} 0 {big} 1 {x1:.1f} {y1:.1f} "
            f"L{x2:.1f} {y2:.1f} A{r_in} {r_in} 0 {big} 0 {x3:.1f} {y3:.1f} Z")


def star(cx, cy, ro, ri):
    pts = []
    for i in range(10):
        r = ro if i % 2 == 0 else ri
        a = math.radians(-90 + i * 36)
        pts.append(f"{cx + r * math.cos(a):.1f},{cy + r * math.sin(a):.1f}")
    return " ".join(pts)


def grid3(x0, y0, size, gap):
    return [[(x0 + c * (size + gap), y0 + r * (size + gap)) for c in range(3)] for r in range(3)]


ICONS = {}

# ---------------------------------------------------------------- GRAMMAR
ICONS["grammar.png"] = wrap("#d946ef", "#86198f", f'''
<text x="256" y="292" text-anchor="middle" font-size="215" {FONT} fill="{W}" letter-spacing="-6">Aa</text>
<path d="M118 392 l34 34 l66 -70" fill="none" stroke="#a7f3d0" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M262 364 H392 M262 414 H350" stroke="#fff" stroke-opacity=".7" stroke-width="24" stroke-linecap="round"/>
''')

# ---------------------------------------------------------------- MATHS
ICONS["maths.png"] = wrap("#0ea5e9", "#0c4a6e", f'''
<g stroke-width="34" stroke-linecap="round" fill="none">
  <path d="M178 118 V238 M118 178 H238" stroke="#ffffff"/>
  <path d="M290 178 H398" stroke="#fde68a"/>
  <path d="M126 290 L230 394 M230 290 L126 394" stroke="#fda4af"/>
  <path d="M290 342 H398" stroke="#a7f3d0"/>
</g>
<circle cx="344" cy="290" r="19" fill="#a7f3d0"/><circle cx="344" cy="394" r="19" fill="#a7f3d0"/>
''')

# ---------------------------------------------------------------- DOTS
ICONS["Dots.png"] = wrap("#3b82f6", "#1e3a8a", f'''
<path d="M138 372 L256 252 L374 140" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="22" stroke-linecap="round"/>
<g fill="{W}"><circle cx="138" cy="372" r="68"/><circle cx="256" cy="252" r="68"/><circle cx="374" cy="140" r="68"/></g>
<g {FONT} font-size="84" fill="#1e3a8a" text-anchor="middle">
  <text x="138" y="402">1</text><text x="256" y="282">2</text><text x="374" y="170">3</text></g>
''')

# ---------------------------------------------------------------- MEMORY
cells = grid3(86, 86, 100, 20)
lit = {(0, 0), (0, 2), (1, 1), (2, 0), (2, 2)}
mem = "".join(
    f'<rect x="{x}" y="{y}" width="100" height="100" rx="24" fill="#fff" fill-opacity="{1 if (r, c) in lit else .22}"/>'
    for r, row in enumerate(cells) for c, (x, y) in enumerate(row))
ICONS["memory.png"] = wrap("#a855f7", "#581c87", mem)

# ---------------------------------------------------------------- FOCUS (stroop)
ring = "".join(f'<path d="{arc(256, 256, 118, 176, a, a + 78)}" fill="{col}"/>'
               for a, col in [(-129, "#22d3ee"), (-39, "#4ade80"), (51, "#facc15"), (141, "#f472b6")])
ICONS["Focus.png"] = wrap("#334155", "#0b1220", ring + f'''
<text x="256" y="320" text-anchor="middle" font-size="190" {FONT} fill="{W}">A</text>
''')

# ---------------------------------------------------------------- AIM
ICONS["Aim.png"] = wrap("#ef4444", "#7f1d1d", f'''
<circle cx="256" cy="256" r="128" fill="none" stroke="{W}" stroke-width="28"/>
<circle cx="256" cy="256" r="40" fill="{W}"/>
<g stroke="{W}" stroke-width="26" stroke-linecap="round">
  <path d="M256 66 V150 M256 362 V446 M66 256 H150 M362 256 H446"/></g>
''')

# ---------------------------------------------------------------- REFLEX
ICONS["Reflex.png"] = wrap("#10b981", "#064e3b", f'''
<defs><linearGradient id="bolt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fef9c3"/><stop offset="1" stop-color="#facc15"/></linearGradient></defs>
<path d="M304 54 L136 292 H236 L202 460 L376 206 H274 Z" fill="url(#bolt)" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>
<g fill="#fff" fill-opacity=".7"><circle cx="118" cy="140" r="14"/><circle cx="410" cy="342" r="14"/><circle cx="410" cy="126" r="9"/></g>
''')

# ---------------------------------------------------------------- ODD ONE OUT
odd = ""
for r in range(3):
    for c in range(3):
        isodd = (r, c) == (1, 2)
        odd += f'<circle cx="{144 + c * 112}" cy="{144 + r * 112}" r="42" fill="{"#fde047" if isodd else "#fff"}"/>'
ICONS["oddout.png"] = wrap("#14b8a6", "#134e4a", odd)

# ---------------------------------------------------------------- N-BACK
cells = grid3(86, 86, 100, 20)
nb = ""
for r, row in enumerate(cells):
    for c, (x, y) in enumerate(row):
        if (r, c) == (1, 1):
            nb += f'<rect x="{x}" y="{y}" width="100" height="100" rx="24" fill="#fff"/>'
        elif (r, c) == (0, 0):
            nb += f'<rect x="{x}" y="{y}" width="100" height="100" rx="24" fill="#fff" fill-opacity=".38"/>'
        else:
            nb += f'<rect x="{x + 7}" y="{y + 7}" width="86" height="86" rx="20" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="14"/>'
ICONS["nback.png"] = wrap("#6366f1", "#312e81", nb)

# ---------------------------------------------------------------- SEQUENCE
nodes = [(r, c) for r in range(3) for c in range(3)]
pos = lambda r, c: (136 + c * 120, 136 + r * 120)
path = [(0, 0), (0, 1), (1, 1), (1, 2), (2, 2)]
pts = " ".join(f"{pos(r, c)[0]},{pos(r, c)[1]}" for r, c in path)
seq = f'<polyline points="{pts}" fill="none" stroke="#fff" stroke-width="24" stroke-linejoin="round" stroke-linecap="round"/>'
for r, c in nodes:
    x, y = pos(r, c)
    seq += f'<circle cx="{x}" cy="{y}" r="{40 if (r, c) in path else 30}" fill="#fff" fill-opacity="{1 if (r, c) in path else .3}"/>'
ICONS["sequence.png"] = wrap("#06b6d4", "#164e63", seq)

# ---------------------------------------------------------------- REACTION (stopwatch)
ticks = "".join(
    f'<path d="M{256 + 118 * math.cos(math.radians(a)):.1f} {290 + 118 * math.sin(math.radians(a)):.1f} L{256 + 138 * math.cos(math.radians(a)):.1f} {290 + 138 * math.sin(math.radians(a)):.1f}" '
    f'stroke="#fff" stroke-width="14" stroke-linecap="round"/>' for a in (0, 90, 180, 270))
ICONS["react.png"] = wrap("#f59e0b", "#78350f", f'''
<rect x="216" y="48" width="80" height="34" rx="14" fill="{W}"/>
<rect x="240" y="76" width="32" height="44" fill="{W}"/>
<path d="M256 290 L256 152 A138 138 0 0 1 394 290 Z" fill="#fff" fill-opacity=".3"/>
<circle cx="256" cy="290" r="156" fill="none" stroke="{W}" stroke-width="30"/>
{ticks}
<path d="M256 290 L338 208" stroke="#fff" stroke-width="22" stroke-linecap="round"/>
<circle cx="256" cy="290" r="26" fill="{W}"/><circle cx="256" cy="290" r="10" fill="#b45309"/>
''')

# ---------------------------------------------------------------- SIMON
pads = "".join(f'<path d="{arc(256, 256, 64, 196, a, a + 84)}" fill="{col}"/>'
               for a, col in [(183, "#22c55e"), (273, "#ef4444"), (3, "#facc15"), (93, "#3b82f6")])
ICONS["simon.png"] = wrap("#334155", "#0b1220", pads + '<circle cx="256" cy="256" r="46" fill="#0b1220" stroke="#475569" stroke-width="8"/>')

# ---------------------------------------------------------------- ANAGRAM
def block(cx, cy, rot, letter, col):
    return (f'<g transform="translate({cx} {cy}) rotate({rot})"><rect x="-76" y="-76" width="152" height="152" rx="30" fill="#fff"/>'
            f'<rect x="-76" y="48" width="152" height="28" rx="14" fill="#000" fill-opacity=".1"/>'
            f'<text x="0" y="36" text-anchor="middle" font-size="108" {FONT} fill="{col}">{letter}</text></g>')
ICONS["anagram.png"] = wrap("#ec4899", "#831843", block(172, 188, -12, "C", "#db2777") + block(344, 168, 10, "A", "#7c3aed") + block(256, 350, -4, "B", "#0891b2"))

# ---------------------------------------------------------------- TYPING SPRINT
def key(x, y, w, h, letter=""):
    t = f'<text x="{x + w / 2}" y="{y + h / 2 + 30}" text-anchor="middle" font-size="86" {FONT} fill="#9a3412">{letter}</text>' if letter else ""
    return (f'<rect x="{x}" y="{y + 12}" width="{w}" height="{h}" rx="26" fill="#000" fill-opacity=".22"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="26" fill="#fff"/>{t}')
ICONS["typing.png"] = wrap("#f97316", "#7c2d12",
    key(60, 92, 120, 120, "T") + key(196, 92, 120, 120, "Y") + key(332, 92, 120, 120, "P")
    + key(60, 250, 392, 100) + '<rect x="96" y="408" width="320" height="22" rx="11" fill="#fff" fill-opacity=".0"/>'
    + '<path d="M150 300 H362" stroke="#fdba74" stroke-width="18" stroke-linecap="round"/>')

# ---------------------------------------------------------------- NUMBER SORT
bars = ""
for i, h in enumerate((110, 170, 230, 290)):
    x = 79 + i * 92
    top = 424 - h
    bars += (f'<rect x="{x}" y="{top}" width="78" height="{h}" rx="22" fill="{"#fef08a" if i == 3 else "#fff"}"/>'
             f'<text x="{x + 39}" y="{top + 68}" text-anchor="middle" font-size="58" {FONT} fill="#365314">{i + 1}</text>')
ICONS["sort.png"] = wrap("#65a30d", "#1a2e05", bars)

# ---------------------------------------------------------------- COLOR RUSH
circ = [(256, 190, "#fb3a5d"), (186, 308, "#22d37a"), (326, 308, "#3b82f6")]
c = "".join(f'<circle cx="{x}" cy="{y}" r="108" fill="{col}" fill-opacity=".92"/>' for x, y, col in circ)
c += ('<defs><clipPath id="a"><circle cx="256" cy="190" r="108"/></clipPath><clipPath id="b"><circle cx="186" cy="308" r="108"/></clipPath></defs>'
      '<g clip-path="url(#a)"><g clip-path="url(#b)"><circle cx="326" cy="308" r="108" fill="#fff"/></g></g>')
ICONS["color.png"] = wrap("#312e81", "#0b1020", c)

# ---------------------------------------------------------------- WORD CHAIN
link = lambda cx, cy: (f'<rect x="-66" y="-122" width="132" height="244" rx="66" transform="translate({cx} {cy}) rotate(-45)" '
                       f'fill="none" stroke="{W}" stroke-width="34"/>')
ICONS["chain.png"] = wrap("#fb7185", "#9f1239",
    link(196, 196) + link(316, 316)
    + f'<g transform="translate(256 256) rotate(-45)"><rect x="-130" y="-17" width="130" height="34" fill="none"/></g>')

# ---------------------------------------------------------------- IMAGE MATCH
def card(cx, cy, rot):
    return (f'<g transform="translate({cx} {cy}) rotate({rot})"><rect x="-84" y="-112" width="168" height="224" rx="32" fill="#fff"/>'
            f'<polygon points="{star(0, 6, 62, 26)}" fill="#f59e0b" stroke="#f59e0b" stroke-width="10" stroke-linejoin="round"/></g>')
ICONS["image.png"] = wrap("#8b5cf6", "#3b0764", card(170, 262, -9) + card(342, 250, 9)
    + '<circle cx="256" cy="108" r="34" fill="#a7f3d0"/><path d="M240 108 l12 13 l22 -26" fill="none" stroke="#065f46" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>')

# ---------------------------------------------------------------- PATTERN RECALL
cells = grid3(86, 86, 100, 20)
order = {(0, 0): 1, (1, 1): 2, (1, 2): 3, (2, 2): 4}
rc = ""
for r, row in enumerate(cells):
    for cc, (x, y) in enumerate(row):
        if (r, cc) in order:
            rc += (f'<rect x="{x}" y="{y}" width="100" height="100" rx="24" fill="#fff"/>'
                   f'<text x="{x + 50}" y="{y + 70}" text-anchor="middle" font-size="62" {FONT} fill="#854d0e">{order[(r, cc)]}</text>')
        else:
            rc += f'<rect x="{x}" y="{y}" width="100" height="100" rx="24" fill="#fff" fill-opacity=".24"/>'
ICONS["recall.png"] = wrap("#ca8a04", "#5c2d06", rc)


if __name__ == "__main__":
    for name, svg in ICONS.items():
        cairosvg.svg2png(bytestring=svg.encode(), write_to=os.path.join(OUT, name), output_width=512, output_height=512)
        print("wrote", name)
