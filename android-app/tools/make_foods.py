"""Turn the hackathon app's food.db into app/foods.js. Run: python3 make_foods.py <folder with food.py and data/food.db>"""
import json
import sys
from pathlib import Path

sys.path.insert(0, sys.argv[1])
import food  # noqa: E402  the hackathon app's own file, so both apps know the same foods

COLUMNS = ["name", "brand", "category", "serving_unit", "serving_g", "piece_g", "pack_g", "price_inr", *food.NUTRIENTS,
           "source", "confidence", "version_of"]
everything, aliases, portions = food._load()
place = {f["id"]: n for n, f in enumerate(everything)}
sources = sorted({f["source"] for f in everything})


def short(value):
    return int(value) if isinstance(value, float) and value == int(value) else value


rows = [[sources.index(f[c]) if c == "source" else short(f[c]) for c in COLUMNS] for f in everything]
data = {"columns": COLUMNS, "sources": sources, "rows": rows, "aliases": {a: place[f["id"]] for a, f in aliases.items()},
        "portions": [[word, unit, short(grams)] for (word, unit), grams in portions.items()]}
out = Path(__file__).parent.parent / "app" / "foods.js"
out.write_text("const FOOD_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print(len(rows), "foods,", len(aliases), "names,", out.stat().st_size // 1024, "KB")
