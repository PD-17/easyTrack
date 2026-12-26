"""Find foods in the databases and do the arithmetic. No AI in this file."""
import re
import sqlite3
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path

DB = Path(__file__).parent / "data" / "food.db"
SKIP_WORDS = {"ki", "ka", "ke", "and", "aur", "with", "the", "of", "a", "in"}


@lru_cache(maxsize=1)
def _load():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    foods = {r["id"]: dict(r) for r in con.execute("select * from foods where flagged = 0")}
    aliases = {r["alias"]: foods[r["food_id"]] for r in con.execute("select * from aliases")}
    portions = {(r["food_word"], r["unit"]): r["grams"] for r in con.execute("select * from portions")}
    indb_aliases = {r["alias"]: r["food_name"] for r in con.execute("select * from indb_aliases")}
    con.close()
    return list(foods.values()), aliases, portions, indb_aliases


def from_indb(row):
    """Give a Supabase indb_dishes row the same shape as a food.db row."""
    return {"name": row["name"], "brand": None, "category": "DISH", "serving_g": None,
            "piece_g": None, "kcal_100g": row["kcal_100g"], "protein_100g": row["protein_100g"],
            "source": "INDB", "confidence": "low"}


def exact(name, indb_foods=()):
    """The food with this name or alias, or None."""
    name = name.strip().lower()
    _, aliases, _, indb_aliases = _load()
    if name in aliases:
        return aliases[name]
    target = indb_aliases.get(name, name).lower()
    return next((f for f in indb_foods if f["name"].lower() == target), None)


def _words(text):
    words = re.findall(r"\w+", text.lower())
    return [w for w in words if w not in SKIP_WORDS]


def _same(a, b):
    return a == b or (min(len(a), len(b)) > 3 and SequenceMatcher(None, a, b).ratio() >= 0.85)


def candidates(name, indb_foods=(), limit=15):
    """Foods sharing at least half the words in name, best first."""
    wanted = _words(name)
    if not wanted:
        return []
    found = []
    for food in [*_load()[0], *indb_foods]:
        words = _words(f"{food['brand'] or ''} {food['name']}")
        if "zero sugar" in food["name"].lower() and "zero" not in wanted:
            continue  # someone who says "coke" doesn't mean the zero-calorie one
        hits = sum(any(_same(w, other) for other in words) for w in wanted)
        if hits * 2 >= len(wanted):
            spelled_same = sum(w in words for w in wanted)
            found.append((-hits, -spelled_same, len(words), food["name"], food))
    found.sort(key=lambda f: f[:4])
    return [f[4] for f in found[:limit]]


def grams_for(food, quantity, unit):
    """Total grams, or None when we don't know what one of this unit weighs."""
    if unit == "gram":
        return quantity
    each = food["piece_g"] if unit in ("piece", "pack") else food["serving_g"]
    if each is None and food["category"] in ("DISH", "JUICE"):
        portions = _load()[2]
        words = _words(food["name"])
        each = next((g for (word, u), g in portions.items()
                     if word and u == unit and any(_same(word, w) for w in words)),
                    portions.get(("", unit)))
    return quantity * each if each else None


def log_row(name, quantity, unit, food, grams):
    """One row for the logs. kcal is None when the food or its weight is unknown."""
    row = {"name": food["name"] if food else name, "quantity": quantity, "unit": unit,
           "grams": None, "kcal": None, "protein_g": None, "source": None, "confidence": None}
    if food and grams:
        row.update(grams=round(grams, 1), kcal=round(grams * food["kcal_100g"] / 100),
                   source=food["source"], confidence=food["confidence"])
        if food["protein_100g"] is not None:
            row["protein_g"] = round(grams * food["protein_100g"] / 100, 1)
    return row
