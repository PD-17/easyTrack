"""Draws the app icon, a fork and a rupee sign: python3 tools/make_icon.py, then copy res/mipmap-xxxhdpi/icon.png to web/site/icon.png
Needs Playwright with Chromium. LOGO in app/app.js, the small one beside the app's name, has the same two shapes."""
from pathlib import Path
from playwright.sync_api import sync_playwright

BACK, FORK, RUPEE = "#000000", "#ffffff", "#ffb82e"
RES = Path(__file__).resolve().parent.parent / "android/res"
FORK_SHAPE = "M28 37.6a2.4 2.4 0 0 1 2.4 2.4v10.5H25.6V40a2.4 2.4 0 0 1 2.4-2.4ZM35.4 37.6a2.4 2.4 0 0 1 2.4 2.4v10.5H33V40a2.4 2.4 0 0 1 2.4-2.4ZM42.8 37.6a2.4 2.4 0 0 1 2.4 2.4v10.5H40.4V40a2.4 2.4 0 0 1 2.4-2.4ZM25.6 50.5H45.2C45.2 55.8 42.6 58.4 38.6 59.3L39.4 66.2A3.4 3.4 0 0 1 36 69.9H34.8A3.4 3.4 0 0 1 31.4 66.2L32.2 59.3C28.2 58.4 25.6 55.8 25.6 50.5Z"
RUPEE_SHAPE = "M74.35 37.55H50.92L51.35 43.08H74.78ZM71.5 69.17 67.7 64.78Q66.6 63.5 65.65 62.42Q64.7 61.35 63.61 60.36Q62.52 59.38 61 58.4L60.95 56.1L51.23 53.58V60.15L54.42 60.62L60.98 69.5H71.5ZM60 42.35Q61.35 43.55 61.89 44.81Q62.42 46.08 62.42 47.67V49.25Q62.42 51.38 61.15 52.48Q59.88 53.58 56.6 53.58H51.23L56.95 60L59.27 59.9Q65.35 59.62 68.17 57.11Q71 54.6 71 50.08V48.97Q71 46.95 70.45 45.31Q69.9 43.67 68.65 42.35ZM74.35 45.47H50.92L51.35 51H74.78Z"  # from the app's font, Anek


def drawing(size, view, fork, rupee, back=""):  # Android's icon square is 108 wide and shows the middle 72
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="{view}" style="display:block">{back}
      <g transform="translate(3.8 .3)"><path d="{FORK_SHAPE}" fill="{fork}"/><path d="{RUPEE_SHAPE}" fill="{rupee}"/></g></svg>'''


pictures = {
    RES / "drawable-xxxhdpi/icon_front.png": drawing(432, "0 0 108 108", FORK, RUPEE),
    RES / "drawable-xxxhdpi/icon_mono.png": drawing(432, "0 0 108 108", "#fff", "#fff"),  # Android colours this one to match the wallpaper
    RES / "mipmap-xxxhdpi/icon.png": drawing(192, "18 18 72 72", FORK, RUPEE, back=f'<rect x="18" y="18" width="72" height="72" rx="16" fill="{BACK}"/>')}
with sync_playwright() as p:
    browser = p.chromium.launch(**({"executable_path": "/opt/pw-browsers/chromium"} if Path("/opt/pw-browsers/chromium").exists() else {}))
    page = browser.new_page()
    for path, svg in pictures.items():
        page.set_content(f"<style>body{{margin:0;background:transparent}}</style>{svg}")
        page.locator("svg").screenshot(path=path, omit_background=True)
    browser.close()
