"""Export the real skull for the configurator. Input is the FlyingStars archive directory containing clips-export.py."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np


def main():
    root = Path(__file__).resolve().parents[2]
    spec = importlib.util.spec_from_file_location('clips', Path(sys.argv[1]) / 'clips-export.py')
    clips = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(clips)
    show = clips.lesen.Show('bokkenrijders')

    # Keep every position track and the original projection. Condense the blackout
    # between the tears and the embers, carrying the light across it for the morph.
    class Excerpt:
        meta, center, tracks = show.meta, show.center, show.tracks

        def samples(self, t):
            u = np.clip((t - 14) / 2, 0, 1)
            w = (u * u * (3 - 2 * u))[:, None, None]
            pos, col = show.samples(80 + t + 7 * w[:, 0, 0])
            _, edges = show.samples(np.array([94., 103.]))
            between = (t > 14) & (t < 16)
            col[between] = edges[0] * (1 - w[between]) + edges[1] * w[between]
            return pos, col

    with tempfile.TemporaryDirectory() as tmp:
        sample = Path(tmp) / 'bk-totenkopf.json'
        data = {'id': sample.stem, **clips.export(Excerpt(), 0, 20.6)}
        sample.write_text(json.dumps(data, separators=(',', ':')))
        subprocess.run(['node', 'scripts/showdaten-pack.mjs', sample], cwd=root, check=True)
        # The default encoder drops knots while lights are dark. Reassembly uses
        # the physical positions of those drones too, so fit every sample here.
        spec = importlib.util.spec_from_file_location('fsb', root / 'scripts/showdaten-pack-v2.py')
        fsb = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(fsb)
        fit = fsb.encode_positions_mode
        fsb.encode_positions_mode = lambda xyz, lit, **kw: fit(xyz, np.ones_like(lit), **kw)
        dest = root / 'public/media/szenen/showclips/bk-totenkopf.fsb'
        print(fsb.pack_clip(str(sample.with_suffix('.fsb')), str(dest), {}, {}, dims=3))


if __name__ == '__main__':
    main()
