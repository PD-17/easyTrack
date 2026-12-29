"""Build data/food.db from Katori, packaged foods, INDB, USDA, IFCT, Open Food Facts and our_foods.py.

Get the sources once, from the project folder:
  git clone https://github.com/Vshivam01/indian-food-nutrition-dataset.git sources/katori
  git clone https://github.com/sarthakmeher/Indian-Packaged-Foods-Decision-Tree-Classification.git sources/packaged
  git clone https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-.git sources/indb
  git clone https://github.com/maxsu/USDA-SR28.git sources/usda
  npm pack @ifct2017/compositions, then put its index.csv in sources/ifct
  download https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz (about 1 GB), then
    zcat en.openfoodfacts.org.products.csv.gz | awk 'NR==1 || /en:india/' > sources/openfoodfacts/india.tsv
  pip install pandas openpyxl
Then run: python scripts/build_food_db.py
"""
import csv
import re
import sqlite3
from pathlib import Path

import pandas as pd

from our_foods import ALIASES, BASICS, IFCT_FOODS, INGREDIENTS, RECIPES, REGIONAL_NAMES

ROOT = Path(__file__).resolve().parent.parent
KATORI = ROOT / "sources" / "katori" / "katori-indian-food-dataset.csv"
PACKAGED_CSV = ROOT / "sources" / "packaged" / "packaged_foods_india-Ieivcg.csv"
INDB = ROOT / "sources" / "indb" / "INDB.xlsx"
USDA = ROOT / "sources" / "usda"
IFCT = ROOT / "sources" / "ifct" / "index.csv"
OFF = ROOT / "sources" / "openfoodfacts" / "india.tsv"
DB = ROOT / "data" / "food.db"

MACROS = ("kcal", "protein_g", "carbs_g", "fat_g")
NUTRIENTS = (*MACROS, "sat_fat_g", "mono_fat_g", "poly_fat_g", "trans_fat_g", "sugar_g", "fibre_g",
             "sodium_mg", "potassium_mg", "cholesterol_mg")

# Grams in ONE piece, where Katori's serving is a plate of several.
PIECE_GRAMS = {"Pani puri": 197 / 6, "Paneer tikka": 156 / 6, "Chicken tikka": 141 / 6}

# Our own rough weights, used as estimates when no source gives one. "" means any food, and
# capitals are a packaged food category.
# food word, unit, grams
PORTIONS = [
    ("", "katori", 150), ("", "bowl", 200), ("", "plate", 250), ("", "serving", 150),
    ("", "cup", 150), ("", "glass", 250),
    ("fries", "pack", 117), ("cola", "cup", 250), ("soda", "cup", 250), ("vada", "piece", 50), ("ladoo", "piece", 30), ("burfi", "piece", 30), ("kachori", "piece", 50),
    ("dhokla", "piece", 40), ("cutlet", "piece", 60), ("tikki", "piece", 60), ("kebab", "piece", 40),
    ("poori", "piece", 25), ("thepla", "piece", 40), ("cheela", "piece", 80),
    ("uttapam", "piece", 120), ("sandwich", "piece", 120), ("omelette", "piece", 100),
    ("egg", "piece", 50), ("burger", "piece", 180), ("biscuit", "piece", 10), ("cookie", "piece", 15),
    ("", "piece", 50), ("", "pack", 50),
    ("BISCUIT", "pack", 75), ("BISCUIT", "piece", 8), ("CAKE", "pack", 50), ("CHOCOLATE", "pack", 40),
    ("DAIRY", "pack", 200), ("ICEREAMES", "pack", 90), ("INSTANT FOOD", "pack", 70),
    ("JUICE", "pack", 200), ("SAUCE", "pack", 200), ("SAUCE", "serving", 15), ("SPREAD", "pack", 200),
    ("SPREAD", "serving", 20), ("SWEETS", "pack", 200), ("SWEETS", "piece", 30), ("WAFFLE", "pack", 60),
]

# The packaged dataset has no pack weights, so add them here once checked against a pack.
PACK_GRAMS = {"MAGGI 2-Minute Instant Noodles": 70}

# Snack categories where under 250 kcal per 100 g means the row is really per serving.
DENSE = {"BISCUIT", "CHOCOLATE", "SNACKS", "WAFER"}

# name, grams per pack, kcal per 100 g, protein per 100 g (None = unknown), price of one pack
EXTRA_PACKAGED = [
    ("Balaji Masala Masti", 30, 539, 7.4, 10),
    ("Balaji Tomato Twist", 35, 556, None, 10),
    ("Theatre Project Cheddar Popcorn", 60, 490.3, None, 60),
]

# The packaged dataset has a few impossible prices, such as Rs 1.20 for Maggi.
LOWEST_PRICE = 5

USDA_NUTRIENTS = {"208": "kcal", "203": "protein_g", "205": "carbs_g", "204": "fat_g", "606": "sat_fat_g",
                  "645": "mono_fat_g", "646": "poly_fat_g", "605": "trans_fat_g", "269": "sugar_g",
                  "291": "fibre_g", "307": "sodium_mg", "306": "potassium_mg", "601": "cholesterol_mg"}

# No open source covers plain momos or biscuits, so these copy the label of a common brand.
# our name, packaged food, usual portion, its grams, grams in one piece
COPIES = [("Momos (veg)", "Prasuma Cheesy Spicy Vegetable Momos", "plate", 150, 25),
          ("Chicken momos", "Prasuma Desi Chicken Momos", "plate", 150, 25),
          ("Biscuits", "Parle-G Original Gluco Biscuits", "piece", 6, 6)]

# INDB values that look wrong when compared with other sources, so they are never used.
BAD_INDB = {"Boiled egg (Ubla anda)", "Besan kadhi with pakodies", "Vegetable burger", "Rice puttu (Ari puttu)",
            "Thickened sweetened milk (Rabri)", "Hot tea (Garam Chai)", "Plain dosa", "Khaman (dhokla)"}


def number(text):
    """'7,65' -> 7.65, '<0.5' -> 0.5, '' or junk -> None"""
    match = re.fullmatch(r"<?(\d+(?:[.,]\d+)?)", (text or "").strip())
    return float(match.group(1).replace(",", ".")) if match else None


def serving_unit(text):
    """The unit in Katori's serving text: "1 katori (150 g)" -> katori, "1 medium roti (40 g)" -> piece."""
    words = text.split("(")[0].lower().split()
    return next((u for u in ("katori", "plate", "cup", "glass") if u in words), "piece")


def checked(values):
    """Drop detailed values that can't be right, such as more sugar than carbs. None means unknown."""
    for part, whole in (("sat_fat_g", "fat_g"), ("mono_fat_g", "fat_g"), ("poly_fat_g", "fat_g"),
                        ("trans_fat_g", "fat_g"), ("sugar_g", "carbs_g")):
        if values.get(part) is not None and values[part] > values[whole] * 1.05 + 0.1:
            values[part] = None
    if (values.get("sodium_mg") or 0) > 10000:
        values["sodium_mg"] = None
    return {n: None if values.get(n) is None else round(values[n], 2) for n in NUTRIENTS}


def adds_up(v):
    """Do the calories roughly match the macros?"""
    expected = 4 * v["carbs_g"] + 4 * v["protein_g"] + 9 * v["fat_g"]
    return abs(v["kcal"] - expected) <= max(0.2 * v["kcal"], 20)


def read_packaged():
    """Yield (name, brand, category, price, values per 100 g, flagged)."""
    columns = {"kcal": "Calories_kcal", "protein_g": "Proteins_g", "carbs_g": "Carbohydrates_g",
               "fat_g": "Total_Fat_g", "sat_fat_g": "Saturated_Fat_g", "trans_fat_g": "Trans_Fat_g",
               "sugar_g": "Sugar_g", "fibre_g": "Dietary_Fiber_g", "sodium_mg": "Sodium_mg",
               "cholesterol_mg": "Cholesterol_mg"}
    seen = set()
    with open(PACKAGED_CSV, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            name = " ".join(r["Item name"].replace("®", "").split())
            serving = number(r["Serving_Size_g"])
            values = {n: number(r[c]) for n, c in columns.items()}
            if not serving or None in (values[n] for n in MACROS) or name.lower() in seen:
                continue
            values = {n: None if v is None else v * 100 / serving for n, v in values.items()}
            flagged = (values["carbs_g"] + values["protein_g"] + values["fat_g"] > 105
                       or not adds_up(values) or values["kcal"] > 900
                       or (r["Category"] in DENSE and values["kcal"] < 250))
            if not flagged:
                seen.add(name.lower())
            price = number(r["Price_INR"])
            yield (name, r["Brand_Name"].strip(), r["Category"],
                   price if price and price >= LOWEST_PRICE else None, checked(values), flagged)


def read_indb():
    """Yield (name, values per 100 g, flagged). INDB's unit_serving_* values are unreliable."""
    for r in pd.read_excel(INDB).itertuples():
        name = " ".join(r.food_name.split())
        values = {"kcal": r.energy_kcal, "protein_g": r.protein_g, "carbs_g": r.carb_g, "fat_g": r.fat_g,
                  "sat_fat_g": r.sfa_mg / 1000, "mono_fat_g": r.mufa_mg / 1000,
                  "poly_fat_g": r.pufa_mg / 1000, "fibre_g": r.fibre_g, "sodium_mg": r.sodium_mg,
                  "potassium_mg": r.potassium_mg, "cholesterol_mg": r.cholesterol_mg}
        # Deep-fried recipes count all the frying oil, so over 60 g fat per 100 g is wrong.
        yield name, checked(values), name in BAD_INDB or r.fat_g > 60 or not adds_up(values)


def read_usda():
    """{id: values per 100 g}"""
    found = {}
    with open(USDA / "NUT_DATA.txt", encoding="latin-1") as f:
        for line in f:
            food_id, nutrient, amount = line.replace("~", "").split("^")[:3]
            if nutrient in USDA_NUTRIENTS:
                found.setdefault(food_id, dict.fromkeys(MACROS, 0))[USDA_NUTRIENTS[nutrient]] = float(amount)
    return {i: checked(values) for i, values in found.items()}


def read_ifct():
    """{code: values per 100 g}. The file has energy in kJ and minerals in grams."""
    found = {}
    with open(IFCT, encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            r = {column.split("; ")[-1]: number(value) for column, value in row.items()}
            values = {"kcal": r["enerc"] / 4.184, "protein_g": r["protcnt"], "carbs_g": r["choavldf"],
                      "fat_g": r["fatce"], "sat_fat_g": r["fasat"], "mono_fat_g": r["fams"],
                      "poly_fat_g": r["fapu"], "sugar_g": r["fsugar"], "fibre_g": r["fibtg"],
                      "sodium_mg": (r["na"] or 0) * 1000, "potassium_mg": (r["k"] or 0) * 1000}
            found[row["Food Code; code"]] = checked(values)
    return found


def from_recipe(ingredients, cooked_grams, foods):
    """Values per 100 g of a dish. A detail stays unknown if any ingredient lacks it."""
    values = {}
    for n in NUTRIENTS:
        parts = [(foods[INGREDIENTS[i]][n], grams) for i, grams in ingredients.items()]
        known = all(value is not None for value, _ in parts)
        values[n] = sum(value * grams for value, grams in parts) / cooked_grams if known else None
    return checked(values)


def other_names(name):
    """"Potato samosa (Aloo ka samosa)" -> potato samosa, aloo ka samosa, aloo samosa"""
    names = set()
    for part in re.split(r"[()/]", name.lower()):
        part = " ".join(part.split())
        if len(part) > 3:
            names |= {part, " ".join(w for w in part.split() if w not in ("ka", "ki", "ke", "aur"))}
    return names - {"with cream", "dry", "wet", "curry", "toasted", "grilled", "vegetarian", "medium", "thick",
                    "thin", "baked", "steamed", "stirred"}


# Open Food Facts categories (or words in the name) and the kind of packet they mean, first match wins.
OFF_KINDS = [
    ("PLAIN", "flour|atta|rices|basmati|lentil|pulses|dals|spice|masalas|batter|cooking oil|vegetable oil|seeds|"
              "supplement|ghee|mustard oil|coconut oil|sunflower oil|groundnut oil|olive oil|tea|coffee|"
              "beverage preparation|powder|premix|drink mix|bread|egg|salts|sugars|honeys|vermicelli"),
    ("INSTANT FOOD", "noodle|pasta|ready meal|soup|instant|meals"),
    ("BISCUIT", "biscuit|cookie|cracker|rusk"),
    ("ICEREAMES", "ice cream|frozen dessert|kulfi"),
    ("CAKE", "cake|muffin|brownie"),
    ("CHOCOLATE", "chocolate|cocoa"),
    ("JUICE", "beverage|drink|juice|soda|water|milkshake|buttermilk|lassi|flavoured milk|colas|chaas"),
    ("SPREAD", "peanut butter|spread|jam|mayonnaise"),
    ("SAUCE", "sauce|ketchup|chutney|pickle|condiment|dip"),
    ("SWEETS", "indian sweet|rasgulla|gulab|soan|laddu|ladoo|burfi|barfi"),
    ("DAIRY", "milk|curd|yogurt|dairy|cheese|paneer|butter|dairies"),
    ("SNACKS", "snack|crisp|chip|namkeen|bhujia|mixture|popcorn|wafer|puff|nut|bar|makhana|candies|"
               "confectioner|cereal|muesli|oat|date|fruit|sev"),
]
JUNK = re.compile(r"\b\d+([.,]\d+)?\s*(g|gm|gms|grm|gram|grams|kg|ml|l|ltr|litre|rs|pc|pcs|n)\b\.?|\brs\.?\s*\d+", re.I)


def pack_weight(text):
    """Grams (or ml) on a label such as "70 g" or "4 x 70g" -> 70. None if unclear or a family pack."""
    found = re.search(r"(\d+(?:[.,]\d+)?)\s*(kg|g|gm|gms|grm|gram|grams|ml|l|ltr|litre)\b", (text or "").lower())
    if not found:
        return None
    grams = float(found[1].replace(",", ".")) * (1000 if found[2] in ("kg", "l", "ltr", "litre") else 1)
    drink = found[2] in ("ml", "l", "ltr", "litre")
    return grams if 5 <= grams <= (750 if drink else 250) else None


def read_off():
    """Yield (name, brand, category, pack grams, values per 100 g) for Indian barcodes in Open Food Facts."""
    columns = {"kcal": "energy-kcal_100g", "protein_g": "proteins_100g", "carbs_g": "carbohydrates_100g",
               "fat_g": "fat_100g", "sat_fat_g": "saturated-fat_100g", "trans_fat_g": "trans-fat_100g",
               "sugar_g": "sugars_100g", "fibre_g": "fiber_100g", "sodium_mg": "sodium_100g",
               "potassium_mg": "potassium_100g", "cholesterol_mg": "cholesterol_100g"}
    rows = pd.read_csv(OFF, sep="\t", dtype=str, quoting=csv.QUOTE_NONE, on_bad_lines="skip",
                       keep_default_na=False)
    groups = {}
    for r in rows[rows.code.str.startswith("890")].to_dict("records"):
        values = {n: pd.to_numeric(r[c], errors="coerce") for n, c in columns.items()}
        values = {n: None if pd.isna(v) else float(v) * (1000 if n.endswith("_mg") else 1)
                  for n, v in values.items()}
        brand = r["brands"].split(",")[0].strip()
        name = " ".join(JUNK.sub(" ", r["product_name"].replace("&amp;", "&")).split()).strip(" -,.(|")
        if (not brand or len(name) < 3 or len(name) > 70 or not name.isascii()
                or None in (values[n] for n in MACROS) or min(values[n] for n in MACROS) < 0):
            continue
        if name.islower() or name.isupper():
            name = name.capitalize() if name.islower() else name.title()
        told = f"{r['categories_en']} {name}".lower()
        kind = next((k for k, words in OFF_KINDS if re.search(rf"\b({words})s?\b", told)), "PLAIN")
        solids = values["carbs_g"] + values["protein_g"] + values["fat_g"]
        if (values["kcal"] > 900 or solids > 105 or not adds_up(values) or (solids == 0 and kind != "JUICE")
                or (kind in DENSE and values["kcal"] < 250) or (kind == "JUICE" and values["kcal"] > 130)):
            continue
        name = re.sub(r"\s*\b\d{8,}\b", "", name)
        company = re.search(r"\b(ltd|limited|pvt|private|inc|llp|pepsico|mondelez|nestl[eé])\b", brand.lower())
        first = re.sub("['’]", "", brand.lower()).split()[0].rstrip("s")
        if not company and first not in re.sub("['’]", "", name.lower()):
            name = f"{brand} {name}"
        key = frozenset(re.findall(r"[a-z0-9]+", re.sub("['’]", "", name.lower())))
        weight = pack_weight(r["quantity"]) or pack_weight(r["product_name"])
        scans = float(r["unique_scans_n"] or 0)
        groups.setdefault(key, []).append((scans, name, r["brands"], kind, weight, checked(values)))
    for same in groups.values():  # one product in many sizes: most scanned details, smallest pack
        _, name, brand, kind, _, values = max(same, key=lambda p: p[0])
        yield name, brand, kind, min((p[4] for p in same if p[4]), default=None), values


def main():
    DB.parent.mkdir(exist_ok=True)
    DB.unlink(missing_ok=True)
    con = sqlite3.connect(DB)
    # Nutrition columns are per 100 g. NULL means the source doesn't say.
    columns = f"""id integer primary key, name text, brand text, category text,
        serving_unit text, serving_g real, piece_g real, pack_g real, price_inr real,
        {", ".join(f"{n} real" for n in NUTRIENTS)},
        source text, confidence text, flagged integer not null default 0,
        version_of text"""  # the plain dish that a restaurant or dhaba version belongs to
    # Open Food Facts stays in its own table because of its licence (ODbL).
    con.executescript(f"""
        create table foods ({columns});
        create table open_food_facts ({columns});
        create table aliases (alias text primary key, food_id integer references foods(id));
        create table portions (food_word text, unit text, grams real, primary key (food_word, unit));
    """)
    con.executemany("insert into portions values (?,?,?)", PORTIONS)

    def add_names(names):
        for name, others in names.items():
            row = con.execute("select food_id from aliases where alias = ?", (name,)).fetchone()
            if row is None:
                raise SystemExit(f"Alias target not in database: {name}")
            con.executemany("insert or replace into aliases values (?,?)", [(a, row[0]) for a in others])

    def add(name, values, source, confidence, flagged=False, category="DISH", table="foods", **more):
        row = {"name": name, "category": category, "source": source, "confidence": confidence,
               "flagged": int(flagged), **values, **more}
        cur = con.execute(f"insert into {table} ({', '.join(row)}) values ({', '.join('?' * len(row))})",
                          list(row.values()))
        if not flagged and table == "foods":
            con.execute("insert or ignore into aliases values (?,?)", (name.lower(), cur.lastrowid))

    with open(KATORI, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            made = r["preparation"]
            name = r["dish"] if made == "home" else f"{r['dish']} ({made})"
            unit, grams = serving_unit(r["serving"]), float(r["serving_g"])
            if r["dish"] == "Idli":  # its serving is two idlis
                grams = 50
            add(name, {n: float(r[f"{n}_per_100g"]) for n in MACROS}, "Katori (CC BY 4.0)",
                r["confidence"], serving_unit=unit, serving_g=grams,
                piece_g=grams if unit == "piece" else PIECE_GRAMS.get(r["dish"]),
                version_of=None if made == "home" else r["dish"])

    for name, grams, kcal, protein, price in EXTRA_PACKAGED:
        add(name, {"kcal": kcal, "protein_g": protein}, "Product listing", "low",
            category="SNACKS", pack_g=grams, price_inr=price)

    for name, brand, category, price, values, flagged in read_packaged():
        add(name, values, "Indian Packaged Foods 2026 (CC BY 4.0)", "medium", flagged, category,
            brand=brand, pack_g=PACK_GRAMS.get(name), price_inr=price)

    usda, ifct = read_usda(), read_ifct()
    for foods, rows, source, confidence in ((usda, BASICS, "USDA SR28", "medium"),
                                            (ifct, IFCT_FOODS, "IFCT 2017", "high")):
        for name, food_id, unit, grams, piece in rows:
            add(name, foods[food_id], source, confidence, serving_unit=unit, serving_g=grams, piece_g=piece)
    for name, (unit, grams, piece, ingredients) in RECIPES.items():
        add(name, from_recipe(ingredients, grams, {**usda, **ifct}), "Our recipe, USDA and IFCT ingredients",
            "low", serving_unit=unit, serving_g=grams, piece_g=piece)
    for name, packaged, unit, grams, piece in COPIES:
        values = con.execute(f"select {', '.join(NUTRIENTS)} from foods where name = ?", (packaged,)).fetchone()
        add(name, dict(zip(NUTRIENTS, values)), "Copied from a packet label", "low",
            serving_unit=unit, serving_g=grams, piece_g=piece)

    # INDB comes last, because the other sources are more reliable for the same dish.
    taken = {name.lower() for name, in con.execute("select name from foods where flagged = 0")}
    indb = [(name, values, flagged or name.lower() in taken) for name, values, flagged in read_indb()]
    for name, values, flagged in indb:
        add(name, values, "INDB", "low", flagged)

    for name, brand, kind, pack, values in read_off():
        add(name, values, "Open Food Facts (ODbL)", "medium", category=kind, table="open_food_facts",
            brand=brand, pack_g=pack)

    add_names(ALIASES)
    for name, _, flagged in indb:  # the names inside INDB's brackets, unless something else has them
        if not flagged:
            food_id = con.execute("select id from foods where name = ? and source = 'INDB'", (name,)).fetchone()[0]
            con.executemany("insert or ignore into aliases values (?,?)", [(a, food_id) for a in other_names(name)])
    add_names(REGIONAL_NAMES)

    con.commit()
    for source, total, flagged in con.execute(
            "select source, count(*), sum(flagged) from (select * from foods union all "
            "select * from open_food_facts) group by source"):
        print(f"{source}: {total} foods, {flagged} flagged and not used")


if __name__ == "__main__":
    main()
