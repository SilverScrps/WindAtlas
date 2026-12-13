"""Inline all local assets for an offline, single-file page."""
import argparse
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--zip', action='store_true', help='Also rebuild dist/WindAtlas.zip')
args = parser.parse_args()

root = Path(__file__).resolve().parent
html = (root/'index.html').read_text(encoding='utf-8')
license_text = (root.parent / 'LICENSE').read_text(encoding='utf-8')
html = html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- WindAtlas\n' + license_text + '-->', 1)
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n'+(root/'style.css').read_text(encoding='utf-8')+'\n</style>')
html = html.replace('<script async src="low-grid.js" onerror="lowUnavailable()">','<script src="low-grid.js">')
for name in ['earth.js','weather.js','pressure.js','vertical.js','webgl.js','terrain.js','volume.js','probe.js','section.js','resolution.js','app.js','low-grid.js']:
    text = (root/name).read_text(encoding='utf-8')
    assert '</script' not in text.lower()
    html = html.replace(f'<script src="{name}"></script>','<script>\n'+text+'\n</script>')
payload = html.encode('utf-8')
(root/'WindAtlas.html').write_bytes(payload)
if args.zip:
    dest = root.parent / 'dist' / 'WindAtlas.zip'
    dest.parent.mkdir(exist_ok=True)
    with ZipFile(dest, 'w') as archive:
        # Use stable metadata so rebuilding unchanged inputs keeps the same archive.
        entry = ZipInfo('WindAtlas.html')
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, payload, compress_type=ZIP_DEFLATED, compresslevel=9)
