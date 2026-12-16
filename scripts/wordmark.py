"""Schriftzug FLYINGSTΛRS aus dem Original-Logo (tools/og-brand/logo.svg, gestapelte Fassung) für Website-Kopf, Fußzeile
und Mail-Logo. Die zehn weißen Buchstabenpfade und das I-Rechteck werden in einen Pfad zusammengezogen, links oben auf 0
verschoben; Laufweite und Kerning bleiben so, wie sie im Logo gezeichnet sind. Ausgabe: src/data/wordmark.json
(width/height = Rahmen inkl. Überhang von S und G, cap = Versalhöhe). Aufruf: python3 scripts/wordmark.py"""
import json, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
svg = (root / 'tools/og-brand/logo.svg').read_text()
letters = re.findall(r'<g transform="matrix\(1,0,0,1,([-\d.]+),([-\d.]+)\)">\s*<path d="([^"]*)" style="fill:white', svg)
assert len(letters) == 10, 'Logo hat sich geändert: erwartet zehn weiße Buchstabenpfade (F L Y N G S T Λ R S)'
i_bar = re.search(r'<g transform="matrix\(1,0,0,1,0,([-\d.]+)\)">\s*<rect x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)" style="fill:white', svg)
iy, ix, iy0, iw, ih = map(float, i_bar.groups())
paths, xs, ys = [], [ix, ix + iw], [iy + iy0, iy + iy0 + ih]
for tx, ty, d in letters:
    tx, ty, out = float(tx), float(ty), []
    toks = re.findall(r'[MLCZ]|-?\d*\.?\d+', d)
    assert set(t for t in toks if t.isalpha()) <= set('MLCZ'), 'nur absolute M/L/C/Z erwartet'
    k = 0
    while k < len(toks):
        if toks[k].isalpha(): out.append(toks[k]); k += 1; continue
        x, y = float(toks[k]) + tx, float(toks[k + 1]) + ty; k += 2
        xs.append(x); ys.append(y); out.append((x, y))
    paths.append(out)
x0, y0 = min(xs), min(ys)
num = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.') if abs(v) >= .005 else '0'
d = ''
for out in paths:
    for t in out: d += t if isinstance(t, str) else f' {num(t[0] - x0)},{num(t[1] - y0)}'
d = re.sub(r' ?([MLCZ]) ?', r'\1', d)
d += f'M{num(ix - x0)},{num(iy + iy0 - y0)}h{num(iw)}v{num(ih)}h-{num(iw)}Z'
cap_top, base = iy + iy0, iy + iy0 + ih  # das I steht genau von Versalhöhe bis Grundlinie
result = {'width': round(max(xs) - x0, 2), 'height': round(max(ys) - y0, 2), 'capTop': round(cap_top - y0, 2), 'cap': round(base - cap_top, 3), 'd': d}
(root / 'src/data/wordmark.json').write_text(json.dumps(result) + '\n')
print(result['width'], result['height'], result['cap'], len(d))
