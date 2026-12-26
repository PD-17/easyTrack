"""Find foods in the databases and do the arithmetic. No AI in this file."""
import re
import sqlite3
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path

DB = Path(__file__).parent / "data" / "food.db"
SKIP_WORDS = {"ki", "ka", "ke", "and", "aur", "with", "the", "of", "a", "in"}
NUTRIENTS = {"kcal": "kcal_100g", "protein_g": "protein_100g", "carbs_g": "carbs_100g", "fat_g": "fat_100g"}


@lru_cache(maxsize=1)
def _load():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    foods = {r["id"]: dict(r) for r in con.execute("select * from foods where flagged = 0")}
    aliases = {r["alias"]: foods[r["food_id"]] for r in con.execute("select * from aliases")}
    portions = {(r["food_word"], r["unit"]): r["grams"] for r in con.execute("select * from portions")}
    con.close()
    return list(foods.values()), aliases, portions


@lru_cache(maxsize=1)
def by_label():
    """Every usable food under a unique label: dishes first, then packaged foods, each A to Z."""
    foods = {}
    for f in sorted(_load()[0], key=lambda f: (is_packaged(f), f["name"].lower())):
        label = f["name"] if f["name"] not in foods else f"{f['name']} ({f['source']})"
        foods[label] = f
    return foods


def label_of(food):
    return next(label for label, f in by_label().items() if f["id"] == food["id"])


def is_packaged(food):
    return food["category"] != "DISH"


def _brand_named(food, brand):
    """Plain names such as "chips" never match a packet: the brand has to be mentioned."""
    words = _words(f"{food['brand'] or ''} {food['name']}")
    wanted = _words(brand)
    return bool(wanted) and all(any(_same(w, other) for other in words) for w in wanted)


def exact(name, brand=""):
    """The food with this name or alias, or None."""
    food = _load()[1].get(name.strip().lower())
    return None if food and is_packaged(food) and not _brand_named(food, brand) else food


def _words(text):
    words = re.findall(r"\w+", re.sub("['’]", "", text.lower()))
    return [w for w in words if w not in SKIP_WORDS]


def _same(a, b):
    return a.removesuffix("s") == b.removesuffix("s") or (min(len(a), len(b)) > 3 and SequenceMatcher(None, a, b).ratio() >= 0.85)


def candidates(name, brand="", limit=15):
    """Foods sharing at least half the words in name, best first. When a named brand fits, only its packets."""
    wanted = _words(name)
    if not wanted:
        return []
    found = []
    for food in _load()[0]:
        if is_packaged(food) and not _brand_named(food, brand):
            continue
        words = _words(f"{food['brand'] or ''} {food['name']}")
        if "zero sugar" in food["name"].lower() and "zero" not in wanted:
            continue  # someone who says "coke" doesn't mean the zero-calorie one
        hits = sum(any(_same(w, other) for other in words) for w in wanted)
        if hits * 2 >= len(wanted):
            spelled_same = sum(w in words for w in wanted)
            found.append((-hits, -spelled_same, len(words), food["name"], food))
    if any(is_packaged(f[4]) for f in found):  # "Dairy Milk" is a chocolate, not milk
        found = [f for f in found if is_packaged(f[4])]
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


def nutrition(food, grams):
    """Calories and macros for this weight. A value is None when it isn't known."""
    if not food or not grams:
        return dict.fromkeys(NUTRIENTS)
    return {field: None if food[column] is None else round(grams * food[column] / 100, 1)
            for field, column in NUTRIENTS.items()}


def pack_price(food, quantity, unit):
    """A usual price for whole packets, or None. Dishes have no fixed price, so the app asks."""
    if food and is_packaged(food) and food["price_inr"] and unit in ("pack", "piece"):
        return quantity * food["price_inr"]
    return None
