"""Puts the website together in web/_site: the Android app's screens, and what only the web has on top.
    python web/build.py            GitHub does this by itself after every push
    python web/build.py --serve    also opens it on this computer, at http://localhost:8000"""
import functools
import http.server
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE / "_site"

if SITE.exists():
    shutil.rmtree(SITE)
shutil.copytree(HERE.parent / "android-app" / "app", SITE)
shutil.copytree(HERE / "site", SITE, dirs_exist_ok=True)
(SITE / ".gitignore").write_text("*\n")
print("Built", SITE)

if "--serve" in sys.argv:
    class Files(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"}  # Windows can have these wrong

        def end_headers(self):
            self.send_header("Cache-Control", "no-cache")
            super().end_headers()

    print("Open http://localhost:8000, and press Ctrl+C here to stop it")
    http.server.ThreadingHTTPServer(("127.0.0.1", 8000), functools.partial(Files, directory=SITE)).serve_forever()
