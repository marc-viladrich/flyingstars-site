"""Das A ohne Querstrich aus dem FlyingStars-Logo („FLYINGSTΛRS“) für den Schriftzug der Website und der Mails.
Inter 600 (Schrift des Schriftzugs im Kopf, global.css .logo span); Inter zeichnet den Querstrich des A als eigene Kontur,
das Λ ist also das A ohne diese Kontur. Ausgabe: src/data/wordmark-lambda.json (Pfad in Schrifteinheiten, y nach unten).
Aufruf: ~/opt/miniconda3/bin/python3 scripts/wordmark.py  (braucht fontTools + brotli)"""
import json, pathlib, re
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.transformPen import TransformPen

root = pathlib.Path(__file__).resolve().parent.parent
font = instantiateVariableFont(TTFont(root / 'public/fonts/inter-latin-400-700-v1.woff2'), {'wght': 600})
glyphs, upm = font.getGlyphSet(), font['head'].unitsPerEm
a = glyphs[font.getBestCmap()[ord('A')]]
rec = RecordingPen(); a.draw(rec)
contours, cur = [], []
for op, args in rec.value:
    cur.append((op, args))
    if op in ('closePath', 'endPath'): contours.append(cur); cur = []
assert len(contours) == 2, 'Inter-A hat sich geändert: Querstrich nicht mehr als eigene Kontur'
outer = max(contours, key=lambda c: max(p[1] for _, args in c for p in args))  # die Kontur, die bis zur Spitze reicht
cap = max(p[1] for _, args in outer for p in args)
svg = SVGPathPen(glyphs)
pen = TransformPen(svg, (1, 0, 0, -1, 0, 0))
for op, args in outer: getattr(pen, op)(*args)
out = {'upm': upm, 'advance': round(a.width, 2), 'cap': round(cap, 2), 'd': re.sub(r'-?\d+\.\d+', lambda m: f'{float(m.group()):.0f}', svg.getCommands())}
(root / 'src/data/wordmark-lambda.json').write_text(json.dumps(out) + '\n')
print(out['advance'], out['cap'], len(out['d']))
