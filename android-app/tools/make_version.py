"""Writes version.json, which easyTrack on the phone reads from GitHub to see whether there's a newer version. build.sh runs this.

news.txt says what's new, for the person who uses the app: the version on its first line, then one line for each thing."""
import hashlib, json, pathlib, re, sys

here = pathlib.Path(__file__).resolve().parent.parent
manifest = (here / "android/AndroidManifest.xml").read_text("utf-8")
code, name = re.search(r'versionCode="(\d+)"', manifest)[1], re.search(r'versionName="([^"]+)"', manifest)[1]
first, *news = [line.strip() for line in (here / "news.txt").read_text("utf-8").splitlines() if line.strip()]
if first != name or not news:
    sys.exit(f"news.txt is about version {first}. Write what's new in {name} first.")
if len(sys.argv) > 1 and sys.argv[1] == "--look":
    sys.exit()
app = (here / "easyTrack.apk").read_bytes()
version = {"code": int(code), "name": name, "size": len(app), "sha256": hashlib.sha256(app).hexdigest(), "news": news}
(here / "version.json").write_text(json.dumps(version, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
print("version.json:", name, version["sha256"][:12])
