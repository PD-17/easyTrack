"""Find foods in the databases and do the arithmetic. No AI in this file."""
import re
import sqlite3
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path

DB = Path(__file__).parent / "data" / "food.db"
SKIP_WORDS = {"ki", "ka", "ke", "and", "aur", "with", "the", "of", "a", "in"}
DRINKS = {"chai", "tea", "coffee", "milk", "lassi", "juice", "milkshake", "shake", "cola", "sherbet",
          "squash", "punch", "water", "soda", "beer", "chaas", "buttermilk", "lemonade", "soup"}
MACROS = ("kcal", "protein_g", "carbs_g", "fat_g")
NUTRIENTS = (*MACROS, "sat_fat_g", "mono_fat_g", "poly_fat_g", "trans_fat_g", "sugar_g", "fibre_g",
             "sodium_mg", "potassium_mg", "cholesterol_mg")


@lru_cache(maxsize=1)
def _load():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    foods = {r["id"]: dict(r) for r in con.execute("select * from foods where flagged = 0")}
    aliases = {r["alias"]: foods[r["food_id"]] for r in con.execute("select * from aliases")}
    packets = [dict(r) for r in con.execute("select * from open_food_facts")]
    for food in packets:
        food["id"] = f"off-{food['id']}"
        aliases.setdefault(food["name"].lower(), food)
    for food in sorted(packets, key=lambda f: len(f["name"])):  # "Cadbury Dairy Milk" is also "dairy milk"
        if len(short := food["name"].lower().split(" ", 1)) == 2:
            aliases.setdefault(short[1], food)
    portions = {(r["food_word"], r["unit"]): r["grams"] for r in con.execute("select * from portions")}
    con.close()
    everything = [*foods.values(), *packets]
    for food in everything:
        food["words"] = _words(f"{food['brand'] or ''} {food['name']}")
    weights = {frozenset(_words(f["name"])): f["pack_g"] for f in packets if f["pack_g"]}
    for food in foods.values():  # our other packet list has prices but no pack weights
        if is_packaged(food) and not food["pack_g"]:
            food["pack_g"] = weights.get(frozenset(_words(food["name"])))
    return everything, aliases, portions


@lru_cache(maxsize=1)
def by_label():
    """Every usable food under a unique label: dishes first, then packaged foods, each A to Z."""
    foods = {}
    for f in sorted(_load()[0], key=lambda f: (is_packaged(f), f["name"].lower())):
        label = f["name"] if f["name"] not in foods else f"{f['name']} ({f['source']})"
        foods[label] = f
    return foods


@lru_cache(maxsize=1)
def _labels():
    return {f["id"]: label for label, f in by_label().items()}


def label_of(food):
    return _labels()[food["id"]]


def versions(food):
    """How this dish can be made: {"Home": food, "Restaurant": food, "Dhaba": food}, or {} if there's only one."""
    if not food:
        return {}
    plain = food["version_of"] or food["name"]
    found = {"Home" if not f["version_of"] else f["name"].rsplit("(", 1)[1].rstrip(")").capitalize(): f
             for f in _load()[0] if f["source"] == food["source"] and plain in (f["version_of"], f["name"])}
    return found if len(found) > 1 else {}


def is_packaged(food):
    return food["category"] != "DISH"


def _brand_named(food, brand):
    """Plain names such as "chips" never match a packet: the brand has to be mentioned."""
    wanted = _words(brand)
    return bool(wanted) and all(any(_same(w, other) for other in food["words"]) for w in wanted)


def exact(name, brand=""):
    """The food with this name or alias, or None."""
    food = _load()[1].get(name.strip().lower())
    return None if food and is_packaged(food) and not _brand_named(food, brand) else food


def _words(text):
    words = re.findall(r"\w+", re.sub("['’]", "", text.lower()))
    return [w for w in words if w not in SKIP_WORDS]


@lru_cache(maxsize=200_000)
def _same(a, b):
    if a.removesuffix("s") == b.removesuffix("s"):
        return True
    return min(len(a), len(b)) > 3 and SequenceMatcher(None, a, b).ratio() >= 0.85


def has_words(name, wanted):
    """Whether every word that was asked for is in this name."""
    words, wanted = _words(name), _words(wanted)
    return bool(wanted) and all(any(_same(w, other) for other in words) for w in wanted)


def portion(name, quantity, unit, meal=None):
    """A saved item for this much of a food in the database."""
    match = exact(name, name)
    each, known = unit_weight(match, unit)
    grams = round(quantity * each, 1)
    values = nutrition(match, grams)
    return {"name": match["name"], "quantity": float(quantity), "unit": unit, "grams": grams, "meal": meal,
            **{f: values[f] for f in MACROS}, "source": match["source"], "confidence": match["confidence"],
            "estimated": int(not known)}


def packet(name, brand):
    """The closest packet when every word was said, since a brand often has near-identical ones."""
    wanted = _words(name)
    for food in candidates(name, brand):
        if (is_packaged(food) and len(set(food["words"])) <= len(wanted) + 2
                and all(any(_same(w, other) for other in food["words"]) for w in wanted)):
            return food
    return None


def candidates(name, brand="", limit=15):
    """Foods sharing at least half the words in name, best first. When a named brand fits, only its packets."""
    wanted = _words(name)
    if not wanted:
        return []
    found = []
    for food in _load()[0]:
        if food["version_of"] or (is_packaged(food) and not _brand_named(food, brand)):
            continue
        words = food["words"]
        if "zero sugar" in food["name"].lower() and "zero" not in wanted:
            continue  # someone who says "coke" doesn't mean the zero-calorie one
        hits = sum(any(_same(w, other) for other in words) for w in wanted)
        if hits * 2 >= len(wanted):
            spelled_same = sum(w in words for w in wanted)
            found.append((-hits, -spelled_same, len(set(words)), not food["pack_g"], food["name"], food))
    if any(is_packaged(f[-1]) for f in found):  # "Dairy Milk" is a chocolate, not milk
        found = [f for f in found if is_packaged(f[-1])]
    found.sort(key=lambda f: f[:-1])
    return [f[-1] for f in found[:limit]]


def _rough_weight(food, unit):
    """Our own estimate in grams for one unit of this kind of food."""
    portions = _load()[2]
    if food and is_packaged(food) and (food["category"], unit) in portions:
        return portions[(food["category"], unit)]
    if food:
        words = _words(food["name"])
        if unit == "pack" and DRINKS & set(words):
            return 250  # a small bottle or can
        for (word, u), grams in portions.items():
            if word and u == unit and any(_same(word.lower(), w) for w in words):
                return grams
    if food and is_packaged(food) and unit == "serving":
        return _rough_weight(food, "pack")
    if food and unit == "piece":  # "1 kurkure" means a pack, "1 biryani" means a plate
        return _rough_weight(food, "pack") if is_packaged(food) else food["serving_g"] or portions[("", "piece")]
    return portions[("", unit)]


def unit_weight(food, unit):
    """(grams in one unit, True if a source gives it or False if it's our estimate)"""
    if unit == "gram":
        return 1, True
    if food:
        known = {food["serving_unit"]: food["serving_g"], "piece": food["piece_g"], "pack": food["pack_g"]}
        if unit == "serving" and food["serving_g"]:
            return food["serving_g"], True
        if unit == "piece" and is_packaged(food) and food["pack_g"] and (food["category"], unit) not in _load()[2]:
            return food["pack_g"], True
        if known.get(unit):
            return known[unit], True
    return _rough_weight(food, unit), False


def units_for(food):
    """Units that make sense for this food."""
    if food is None:
        return ["piece", "plate", "bowl", "katori", "cup", "glass", "pack", "serving", "gram"]
    if is_packaged(food):
        if food["category"] == "JUICE":
            return ["pack", "glass", "cup", "gram"]
        return ["pack", *[u for u in ("piece", "serving") if (food["category"], u) in _load()[2]], "gram"]
    words = _words(food["name"])
    if food["serving_unit"] in ("cup", "glass") or DRINKS & set(words):
        return ["cup", "glass", *(["pack"] if {"cola", "soda", "beer"} & set(words) else []), "gram"]
    if food["piece_g"] or any(u == "piece" and w and any(_same(w.lower(), x) for x in words)
                              for w, u in _load()[2]):
        return ["piece", "plate", *(["serving"] if food["serving_unit"] == "serving" else []), "gram"]
    return ["katori", "bowl", "plate", "serving", "gram"]


def nutrition(food, grams):
    """Every value in NUTRIENTS for this weight. None means our source doesn't say."""
    if not food or not grams:
        return dict.fromkeys(NUTRIENTS)
    return {n: None if food[n] is None else round(grams * food[n] / 100, 1) for n in NUTRIENTS}


def named(name, source):
    """The food a saved item came from, or None if it isn't in the database any more."""
    return next((f for f in _load()[0] if f["name"] == name and f["source"] == source), None)


def pack_price(food, quantity, unit):
    """A usual price for whole packets, or None. Dishes have no fixed price, so the app asks."""
    if food and is_packaged(food) and food["price_inr"] and unit_weight(food, unit) == unit_weight(food, "pack"):
        return quantity * food["price_inr"]
    return None
