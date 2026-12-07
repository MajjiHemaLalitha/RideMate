#!/usr/bin/env python3
"""Bundle src/ into web/index.html (CSS + JS inlined). Run after editing anything in src/."""
from pathlib import Path
ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
CSS = ["styles.css", "styles2.css", "styles3.css", "styles4.css"]
JS = ["icons.js", "core.js", "ui.js", "map.js", "shell.js", "screens-public.js", "screens-cinema.js", "screens-home.js",
      "app-screens.js", "admin.js", "motion.js", "main.js"]
css = "\n".join((SRC / f).read_text(encoding="utf-8") for f in CSS)
js = "\n;\n".join((SRC / f).read_text(encoding="utf-8") for f in JS)
html = (SRC / "index.template.html").read_text(encoding="utf-8").replace("/*__CSS__*/", css).replace("/*__JS__*/", js.replace("</script", "<\\/script"))
out = ROOT / "web" / "index.html"
out.write_text(html, encoding="utf-8")
print(f"built {out} — {out.stat().st_size/1024:.1f} KB")
