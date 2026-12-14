"""Rebuild the continuous wind and the full title reveal from the two FlyingStars archives."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile


def module(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def main(archive, corrected):
    root = Path(__file__).resolve().parents[2]
    export = module(archive / 'showfolge-export.py')
    codec = module(root / 'scripts/showdaten-pack-v2.py')
    slug, ids, opt = export.SHOWS['bokkenrijders']
    show = export.lesen.Show(slug)
    order = sorted(json.loads((archive / slug / 'szenen.json').read_text())['scenes'], key=lambda s: s['start_s'])
    windows = [w for sid in ids for w in export.parts(order, sid, set(ids), opt)]
    frame = export.clips.frame_of(show, windows, 'persp')
    target = root / 'public/media/projekte' / slug / 'showfolge'
    index = json.loads(target.with_suffix('.json').read_text())

    # BR 114 omits the earlier wind effect. Only the title comes from that version.
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp) / 'quellen'
        base.mkdir()
        (base / slug).symlink_to(corrected.resolve(), target_is_directory=True)
        export.lesen.ROOT = Path(tmp)
        title = export.lesen.Show(slug)
        title.meta = show.meta
        title.center = show.center  # same audience projection as the adjacent scenes
        for key, source, fps in [('b09-2', show, 8), ('b19', title, 24)]:
            scene = next(s for s in index['scenes'] if s['id'] == key)
            data = export.clips.export(source, scene['from'], scene['to'], frame=frame, col_fps=fps)
            assert data['duration'] == scene['duration']
            sample = Path(tmp) / (key + '.json')
            sample.write_text(json.dumps({'id': key, **data}, separators=(',', ':')))
            subprocess.run(['node', 'scripts/showdaten-pack.mjs', sample], cwd=root, check=True)
            print(codec.pack_clip(str(sample.with_suffix('.fsb')), str(target / (key + '.fsb')), index, scene))


if __name__ == '__main__':
    main(*map(Path, sys.argv[1:]))
