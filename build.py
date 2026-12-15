"""Bundle the web editor into a portable offline HTML file."""
from pathlib import Path
import sys

root = Path(__file__).resolve().parent
target = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "RoadCanvas-TW-v2.html"
html = (root / "index.html").read_text(encoding="utf8")
css = (root / "style.css").read_text(encoding="utf8")
html = html.replace('<link rel="stylesheet" href="style.css">', f"<style>{css}</style>")
for name in ("geometry.js", "markings.js", "advanced.js", "app.js"):
    js = (root / name).read_text(encoding="utf8")
    if "</script" in js.lower():
        raise ValueError(f"Unescaped script terminator in {name}")
    html = html.replace(f'<script src="{name}"></script>', f"<script>{js}</script>")
assert '<script src=' not in html and html.count("</script>") == 4
target.write_text(html, encoding="utf8")
print(target.resolve().as_uri())
