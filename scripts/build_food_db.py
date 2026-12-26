"""Build data/food.db from Katori, packaged foods, INDB, USDA, and our own aliases and weights.

Get the sources once, from the project folder:
  git clone https://github.com/Vshivam01/indian-food-nutrition-dataset.git sources/katori
  git clone https://github.com/sarthakmeher/Indian-Packaged-Foods-Decision-Tree-Classification.git sources/packaged
  git clone https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-.git sources/indb
  git clone https://github.com/maxsu/USDA-SR28.git sources/usda
  npm pack @ifct2017/compositions, then put its index.csv in sources/ifct
  pip install pandas openpyxl
Then run: python scripts/build_food_db.py
"""
import csv
import re
import sqlite3
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
KATORI = ROOT / "sources" / "katori" / "katori-indian-food-dataset.csv"
PACKAGED_CSV = ROOT / "sources" / "packaged" / "packaged_foods_india-Ieivcg.csv"
INDB = ROOT / "sources" / "indb" / "INDB.xlsx"
USDA = ROOT / "sources" / "usda"
IFCT = ROOT / "sources" / "ifct" / "index.csv"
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
    ("vada", "piece", 50), ("ladoo", "piece", 30), ("burfi", "piece", 30), ("kachori", "piece", 50),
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

# Everyday foods from USDA's Standard Reference 28 (public domain).
# our name, USDA id, usual portion and its grams (mostly USDA's own weights; None = general portions)
BASICS = [
    ("Boiled egg", "01129", "piece", 50),
    ("Curd (dahi)", "01116", None, None),
    ("Banana", "09040", "piece", 118),
    ("Apple", "09003", "piece", 182),
    ("Orange", "09200", "piece", 131),
    ("Mango", "09176", "piece", 200),  # our rough weight for an Indian mango
    ("Papaya", "09226", None, None),
    ("Watermelon", "09326", None, None),
    ("French fries", "21138", "serving", 117),
    ("Potato chips", "19411", "serving", 28),
    ("Bread", "18069", "piece", 25),
    ("Toast", "18070", "piece", 22),
    ("Pav", "18350", "piece", 44),
    ("Butter", "01001", "serving", 14.2),
    ("Ghee", "01003", "serving", 12.8),
    ("Cheese slice", "01253", "piece", 21),
    ("Oats porridge (with water)", "08121", "bowl", 234),
    ("Cola", "14148", None, None),
    ("Vanilla ice cream", "19095", "serving", 66),
    ("Milk chocolate", "19120", "serving", 44),
]
USDA_NUTRIENTS = {"208": "kcal", "203": "protein_g", "205": "carbs_g", "204": "fat_g", "606": "sat_fat_g",
                  "645": "mono_fat_g", "646": "poly_fat_g", "605": "trans_fat_g", "269": "sugar_g",
                  "291": "fibre_g", "307": "sodium_mg", "306": "potassium_mg", "601": "cholesterol_mg"}

# Indian Food Composition Tables 2017 (National Institute of Nutrition).
# our name, IFCT code
IFCT_FOODS = [("Paneer", "L003"), ("Milk", "L002")]  # whole cow's milk

# One vada pav, in grams: our own rough recipe, worked out from USDA ingredients.
VADA_PAV = {"18350": 44, "11367": 50, "16157": 12, "04582": 8}  # pav, potato, besan, oil soaked up
VADA_PAV_GRAMS = 120  # the ingredients plus water in the batter

# No open source covers plain momos, so these copy the label of a frozen brand.
# our name, packaged food
MOMOS = [("Momos (veg)", "Prasuma Cheesy Spicy Vegetable Momos"),
         ("Chicken momos", "Prasuma Desi Chicken Momos")]
MOMO_GRAMS = 25  # our estimate; a plate is six

ALIASES = {
    "boiled egg": ["egg", "eggs", "boiled eggs", "anda", "ande", "अंडा", "अंडे"],
    "milk": ["doodh", "glass of milk", "दूध"],
    "curd (dahi)": ["curd", "dahi", "yogurt", "yoghurt", "plain curd", "दही"],
    "paneer": ["पनीर"],
    "banana": ["bananas", "kela", "kele", "केला", "केले"],
    "apple": ["apples", "seb", "सेब"],
    "orange": ["oranges", "santra", "संतरा"],
    "mango": ["mangoes", "mangos", "aam", "आम"],
    "papaya": ["papita", "पपीता"],
    "watermelon": ["tarbooz", "tarbuj", "तरबूज"],
    "french fries": ["fries", "finger chips"],
    "potato chips": ["chips", "aloo chips", "चिप्स"],
    "bread": ["bread slice", "bread slices", "white bread", "ब्रेड"],
    "toast": ["toasts", "bread toast"],
    "pav": ["pao", "bun", "पाव"],
    "butter": ["makhan", "मक्खन"],
    "ghee": ["घी"],
    "cheese slice": ["cheese slices", "cheese"],
    "oats porridge (with water)": ["oats", "oatmeal", "oats porridge", "ओट्स"],
    "cola": ["coke", "coca cola", "coca-cola", "pepsi", "cold drink", "soft drink", "कोल्ड ड्रिंक"],
    "vanilla ice cream": ["ice cream", "icecream", "आइसक्रीम"],
    "milk chocolate": ["chocolate", "चॉकलेट"],
    "vada pav": ["vada pao", "wada pav", "vadapav", "वड़ा पाव", "वडा पाव"],
    "momos (veg)": ["momos", "momo", "veg momos", "veg momo", "मोमोज", "मोमो"],
    "chicken momos": ["chicken momo"],
    "samosa": ["samose", "samosas", "समोसा", "समोसे"],
    "chai": ["tea", "chaha", "चाय"],
    "roti": ["rotis", "chapati", "chapatis", "phulka", "रोटी"],
    "chana masala": ["chole", "chana", "chickpea curry", "छोले"],
    "dal tadka": ["dal", "daal", "dal fry", "दाल"],
    "rice": ["chawal", "bhaat", "steamed rice", "चावल"],
    "paratha": ["parantha", "parathas", "पराठा"],
    "idli": ["idlis", "idly", "इडली"],
    "dosa": ["dosai", "plain dosa", "डोसा"],
    "pani puri": ["golgappa", "golgappe", "puchka", "पानी पूरी"],
    "poha": ["pohe", "पोहा"],
    "balaji masala masti": ["masala masti", "balaji wafers", "balaji chips"],
    "balaji tomato twist": ["tomato twist"],
    "theatre project cheddar popcorn": ["theatre project popcorn", "the theatre project popcorn"],
    "maggi 2-minute instant noodles": ["maggi", "maggi noodles", "maggie", "मैगी"],
    "parle-g original gluco biscuits": ["parle-g", "parle g", "parleg", "parle-g biscuit"],
    "kidney bean curry (rajmah curry)": ["rajma", "rajma curry"],
    "plain khitchdi (plain khichri/khichdi)": ["khichdi"],
    "sweet lassi (meethi lassi)": ["lassi"],
    "potato cauliflower (aloo gobhi)": ["aloo gobi"],
    "potato curry (aloo ki sabzi)": ["aloo sabzi"],
    "rice kheer (chawal ki kheer)": ["kheer"],
}

# INDB values that look wrong when compared with other sources, so they are never used.
BAD_INDB = {"Boiled egg (Ubla anda)", "Besan kadhi with pakodies"}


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


def from_recipe(ingredients, cooked_grams, usda):
    """Values per 100 g of a dish. A detail stays unknown if any ingredient lacks it."""
    values = {}
    for n in NUTRIENTS:
        parts = [(usda[i][n], grams) for i, grams in ingredients.items()]
        known = all(value is not None for value, _ in parts)
        values[n] = sum(value * grams for value, grams in parts) / cooked_grams if known else None
    return checked(values)


def main():
    DB.parent.mkdir(exist_ok=True)
    DB.unlink(missing_ok=True)
    con = sqlite3.connect(DB)
    # Nutrition columns are per 100 g. NULL means the source doesn't say.
    con.executescript(f"""
        create table foods (id integer primary key, name text, brand text, category text,
            serving_unit text, serving_g real, piece_g real, pack_g real, price_inr real,
            {", ".join(f"{n} real" for n in NUTRIENTS)},
            source text, confidence text, flagged integer not null default 0);
        create table aliases (alias text primary key, food_id integer references foods(id));
        create table portions (food_word text, unit text, grams real, primary key (food_word, unit));
    """)
    con.executemany("insert into portions values (?,?,?)", PORTIONS)

    def add(name, values, source, confidence, flagged=False, category="DISH", **more):
        row = {"name": name, "category": category, "source": source, "confidence": confidence,
               "flagged": int(flagged), **values, **more}
        cur = con.execute(f"insert into foods ({', '.join(row)}) values ({', '.join('?' * len(row))})",
                          list(row.values()))
        if not flagged:
            con.execute("insert or ignore into aliases values (?,?)", (name.lower(), cur.lastrowid))

    with open(KATORI, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r["preparation"] != "home":  # restaurant versions come later
                continue
            unit, grams = serving_unit(r["serving"]), float(r["serving_g"])
            if r["dish"] == "Idli":  # its serving is two idlis
                grams = 50
            add(r["dish"], {n: float(r[f"{n}_per_100g"]) for n in MACROS}, "Katori (CC BY 4.0)",
                r["confidence"], serving_unit=unit, serving_g=grams,
                piece_g=grams if unit == "piece" else PIECE_GRAMS.get(r["dish"]))

    for name, grams, kcal, protein, price in EXTRA_PACKAGED:
        add(name, {"kcal": kcal, "protein_g": protein}, "Product listing", "low",
            category="SNACKS", pack_g=grams, price_inr=price)

    for name, brand, category, price, values, flagged in read_packaged():
        add(name, values, "Indian Packaged Foods 2026 (CC BY 4.0)", "medium", flagged, category,
            brand=brand, pack_g=PACK_GRAMS.get(name), price_inr=price)

    for name, values, flagged in read_indb():
        add(name, values, "INDB", "low", flagged)

    usda, ifct = read_usda(), read_ifct()
    for name, food_id, unit, grams in BASICS:
        add(name, usda[food_id], "USDA SR28", "medium", serving_unit=unit, serving_g=grams,
            piece_g=grams if unit == "piece" else None)
    for name, code in IFCT_FOODS:
        add(name, ifct[code], "IFCT 2017", "high")
    add("Vada pav", from_recipe(VADA_PAV, VADA_PAV_GRAMS, usda), "Our recipe, USDA ingredients", "low",
        serving_unit="piece", serving_g=VADA_PAV_GRAMS, piece_g=VADA_PAV_GRAMS)
    for name, packaged in MOMOS:
        values = con.execute(f"select {', '.join(NUTRIENTS)} from foods where name = ?", (packaged,)).fetchone()
        add(name, dict(zip(NUTRIENTS, values)), "Packaged momos label", "low",
            serving_unit="plate", serving_g=6 * MOMO_GRAMS, piece_g=MOMO_GRAMS)

    for name, others in ALIASES.items():
        row = con.execute("select food_id from aliases where alias = ?", (name,)).fetchone()
        if row is None:
            raise SystemExit(f"Alias target not in database: {name}")
        con.executemany("insert or replace into aliases values (?,?)", [(a, row[0]) for a in others])

    con.commit()
    for source, total, flagged in con.execute(
            "select source, count(*), sum(flagged) from foods group by source"):
        print(f"{source}: {total} foods, {flagged} flagged and not used")


if __name__ == "__main__":
    main()
