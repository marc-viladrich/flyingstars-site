"""Vergleich zweier measure.cjs-Läufe. Text (HTML/CSS/JS/JSON) zählt mit seiner gzip-Größe aus dem jeweiligen dist, weil der Host
komprimiert (public/.htaccess); Antworten aus dem Cache (0 Byte) zählen nicht. DUP = dasselbe Quellbild (64-stelliger Hash) in
mehreren Dateien auf einer Seite geladen.
python3 tools/perf/compare.py vorher.json vorher-dist nachher.json nachher-dist [desktop|mobile]"""
import json, gzip, re, sys
from collections import defaultdict
TEXT = {'Document', 'Stylesheet', 'Script', 'Fetch', 'XHR'}
def load(path, root):
    cache, out = {}, {}
    def gz(u):
        p = u.split('?')[0].split('#')[0]
        if p.endswith('/'): p += 'index.html'
        if p not in cache:
            try: cache[p] = len(gzip.compress(open(root + p, 'rb').read(), 6))
            except Exception: cache[p] = None
        return cache[p]
    for x in json.load(open(path)):
        tot = img = vid = txt = 0; seen = defaultdict(set)
        for r in x['res']:
            b = r['b']
            if b == 0: continue
            if r['t'] in TEXT:
                g = gz(r['u']); b = g if g is not None else b; txt += b
            elif r['t'] == 'Image': img += b
            elif r['t'] == 'Media': vid += b
            tot += b
            m = re.search(r'([a-f0-9]{64})', r['u'])
            if r['t'] == 'Image' and m: seen[m.group(1)].add(r['u'].split('?')[0])
        out[(x['label'], x['path'])] = dict(tot=tot, img=img, vid=vid, txt=txt, dups=[sorted(v) for v in seen.values() if len(v) > 1])
    return out
a, b = load(sys.argv[1], sys.argv[2]), load(sys.argv[3], sys.argv[4])
view = sys.argv[5] if len(sys.argv) > 5 else 'desktop'
keys = [k for k in a if k in b]
for lab in ('desktop', 'mobile'):
    ks = [k for k in keys if k[0] == lab]
    if not ks: continue
    s = lambda d, f: sum(d[k][f] for k in ks)
    print(f"{lab}: {len(ks)} Seiten  gesamt {s(a,'tot')/1e6:.1f}→{s(b,'tot')/1e6:.1f} MB ({(1-s(b,'tot')/s(a,'tot'))*100:.0f} %)  Bilder {s(a,'img')/1e6:.2f}→{s(b,'img')/1e6:.2f} MB  Video {s(a,'vid')/1e6:.1f}→{s(b,'vid')/1e6:.1f} MB  Text {s(a,'txt')/1e6:.2f}→{s(b,'txt')/1e6:.2f} MB")
print()
for k in sorted((k for k in keys if k[0] == view), key=lambda k: -a[k]['tot']):
    x, y = a[k], b[k]
    print(f"{k[1][:52]:52} {x['tot']//1024:5}→{y['tot']//1024:5}K  img {x['img']//1024:4}→{y['img']//1024:4}K  vid {x['vid']//1024:5}→{y['vid']//1024:5}K  txt {x['txt']//1024:4}→{y['txt']//1024:4}K" + (f"  DUP {len(y['dups'])}" if y['dups'] else ''))
for k in keys:
    for d in b[k]['dups']: print('DUP', k[0], k[1], d)
