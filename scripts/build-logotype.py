"""The Frankston Street Art Walking Tours logotype, drawn as vector outlines.

    npm run logotype        (needs: pip install fonttools brotli)

Type treatment after the Frankston Street Art Festival posters: tall condensed
capitals stacked in three lines, the first solid and the rest outlined, with
the middle line stepped in.

    FRANKSTON            solid
       STREET ART        outline, indented
    WALKING TOURS        outline

Set in League Gothic (SIL OFL, The League of Moveable Type) and converted to
paths, so it renders the same everywhere (app header, splash, icons) without
loading a font. Writes:

    src/brand/logotype.json      path data the app and icon builder draw from
    public/brand/logotype.svg    ink on transparent
    public/brand/logotype-paper.svg  paper on transparent (for dark grounds)
"""
import json
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'node_modules/@fontsource/league-gothic/files/league-gothic-latin-400-normal.woff2'

CAP = 100          # cap height, in logotype units
LEADING = 1.12     # baseline to baseline, in caps (the posters set lines nearly touching)
STROKE = 0.042     # outline weight, in caps
INDENT = 0.78      # the stepped-in middle line, in caps

LINES = [
    ('FRANKSTON', 0, 'solid'),
    ('STREET ART', INDENT, 'outline'),
    ('WALKING TOURS', 0, 'outline'),
]

font = TTFont(FONT)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
scale = CAP / font['OS/2'].sCapHeight


def set_line(text, x, baseline):
    """Path data for one line of caps, and its advance width."""
    pen = SVGPathPen(glyphs, ntos=lambda n: f'{n:.2f}'.rstrip('0').rstrip('.'))
    cursor = 0.0
    for ch in text:
        name = cmap[ord(ch)]
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x + cursor, baseline)))
        cursor += glyphs[name].width * scale
    return pen.getCommands(), cursor


lines, width = [], 0.0
for i, (text, indent, style) in enumerate(LINES):
    baseline = CAP + i * CAP * LEADING
    d, advance = set_line(text, indent * CAP, baseline)
    width = max(width, indent * CAP + advance)
    lines.append({'text': text, 'style': style, 'd': d})

pad = STROKE * CAP  # room for the outline's outer half
height = CAP + (len(LINES) - 1) * CAP * LEADING
view_box = [round(-pad, 2), round(-pad, 2), round(width + 2 * pad, 2), round(height + 2 * pad, 2)]

data = {
    'name': 'Frankston Street Art Walking Tours',
    'viewBox': view_box,
    'stroke': round(STROKE * CAP, 2),
    'lines': lines,
    'font': 'League Gothic (SIL Open Font License 1.1)',
}
(ROOT / 'src/brand').mkdir(exist_ok=True)
(ROOT / 'src/brand/logotype.json').write_text(json.dumps(data, separators=(',', ':')) + '\n')


def svg(color):
    parts = []
    for line in lines:
        paint = (
            f'fill="{color}"'
            if line['style'] == 'solid'
            else f'fill="none" stroke="{color}" stroke-width="{data["stroke"]}" stroke-linejoin="miter"'
        )
        parts.append(f'  <path {paint} d="{line["d"]}"/>')
    vb = ' '.join(str(v) for v in view_box)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" role="img" aria-label="{data["name"]}">\n'
        f'  <title>{data["name"]}</title>\n' + '\n'.join(parts) + '\n</svg>\n'
    )


(ROOT / 'public/brand').mkdir(exist_ok=True)
(ROOT / 'public/brand/logotype.svg').write_text(svg('#0f0f0f'))
(ROOT / 'public/brand/logotype-paper.svg').write_text(svg('#f6f4ef'))
print(f'logotype {width:.0f} x {height:.0f} units, {sum(len(l["d"]) for l in lines)} bytes of path data')
