"""Space Grotesk für die Kontaktmails: Instanz der variablen Schrift bei Stärke 500, als woff2 base64 in
src/server/mail-font.mjs. Apple Mail, iOS Mail, Outlook für Mac, Thunderbird und Samsung Mail zeigen sie; Gmail und
Outlook für Windows laden grundsätzlich keine Webfonts (auch eingebettete nicht) und fallen auf die Systemschrift zurück.
Eingebettet statt verlinkt: kein Abruf beim Öffnen, keine Blockiermeldung für externe Inhalte.
Aufruf: ~/opt/miniconda3/bin/python3 scripts/mail-font.py  (braucht fontTools + brotli)"""
import base64, io, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

root = pathlib.Path(__file__).resolve().parent.parent
font = TTFont(root / 'public/fonts/space-grotesk-0.woff2')
font = instantiateVariableFont(font, {'wght': 500})
options = subset.Options(); options.flavor = 'woff2'; options.layout_features = ['kern', 'liga', 'zero', 'tnum']; options.name_IDs = ['*']
sub = subset.Subsetter(options); sub.populate(unicodes=list(font.getBestCmap().keys())); sub.subset(font)
buf = io.BytesIO(); font.flavor = 'woff2'; font.save(buf)
data = base64.b64encode(buf.getvalue()).decode()
(root / 'src/server/mail-font.mjs').write_text(
    '// Erzeugt von scripts/mail-font.py – nicht von Hand ändern. Space Grotesk 500 (OFL, public/fonts/space-grotesk-OFL.txt).\n'
    f'export const SPACE_GROTESK_500 = \'{data}\';\n')
print(len(buf.getvalue()), 'bytes woff2,', len(data), 'base64')
