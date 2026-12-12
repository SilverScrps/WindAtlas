"""Inline all local assets for an offline, single-file page."""
from pathlib import Path
root = Path(__file__).resolve().parent
html = (root/'index.html').read_text(encoding='utf-8')
license_text = (root.parent / 'LICENSE').read_text(encoding='utf-8')
html = html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- WindAtlas\n' + license_text + '-->', 1)
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n'+(root/'style.css').read_text(encoding='utf-8')+'\n</style>')
for name in ['earth.js','weather.js','pressure.js','vertical.js','volume.js','app.js']:
    text = (root/name).read_text(encoding='utf-8')
    assert '</script' not in text.lower()
    html = html.replace(f'<script src="{name}"></script>','<script>\n'+text+'\n</script>')
(root/'WindAtlas.html').write_text(html, encoding='utf-8')
