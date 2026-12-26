"""Build data/food.db from Katori, packaged foods, INDB, and our own aliases and weights.

Get the sources once, from the project folder:
  git clone https://github.com/Vshivam01/indian-food-nutrition-dataset.git sources/katori
  git clone https://github.com/sarthakmeher/Indian-Packaged-Foods-Decision-Tree-Classification.git sources/packaged
  git clone https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-.git sources/indb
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
DB = ROOT / "data" / "food.db"

# Grams in ONE piece, where Katori's serving is several pieces.
PIECE_GRAMS = {"Idli": 50, "Pani puri": 197 / 6, "Paneer tikka": 156 / 6, "Chicken tikka": 141 / 6}

# Our own rough weights for dishes with no trusted serving size (INDB). "" means any food.
# food word, unit, grams
PORTIONS = [
    ("", "katori", 150), ("", "bowl", 200), ("", "plate", 250), ("", "serving", 150),
    ("", "cup", 150), ("", "glass", 250),
    ("vada", "piece", 50), ("ladoo", "piece", 30), ("burfi", "piece", 30), ("kachori", "piece", 50),
    ("dhokla", "piece", 40), ("cutlet", "piece", 60), ("tikki", "piece", 60), ("kebab", "piece", 40),
    ("poori", "piece", 25), ("thepla", "piece", 40), ("cheela", "piece", 80),
    ("uttapam", "piece", 120), ("sandwich", "piece", 120), ("omelette", "piece", 100),
    ("egg", "piece", 50), ("burger", "piece", 180), ("biscuit", "piece", 10), ("cookie", "piece", 15),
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

ALIASES = {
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


def read_packaged():
    """Yield (name, brand, category, kcal, protein, carbs, fat, price, flagged), nutrition per 100 g."""
    seen = set()
    with open(PACKAGED_CSV, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            name = " ".join(r["Item name"].replace("®", "").split())
            values = [number(r[c]) for c in
                      ("Serving_Size_g", "Calories_kcal", "Carbohydrates_g", "Proteins_g", "Total_Fat_g")]
            if None in values or not values[0] or name.lower() in seen:
                continue
            serving, kcal, carbs, protein, fat = values
            macros = carbs + protein + fat
            expected = 4 * carbs + 4 * protein + 9 * fat
            scale = 100 / serving
            flagged = (macros > serving * 1.05
                       or abs(kcal - expected) > max(0.2 * kcal, 20 / scale)
                       or kcal * scale > 900
                       or (r["Category"] in DENSE and kcal * scale < 250))
            if not flagged:
                seen.add(name.lower())
            price = number(r["Price_INR"])
            yield (name, r["Brand_Name"].strip(), r["Category"], round(kcal * scale, 1),
                   round(protein * scale, 1), round(carbs * scale, 1), round(fat * scale, 1),
                   price if price and price >= LOWEST_PRICE else None, flagged)


def read_indb():
    """Yield (name, kcal, protein, carbs, fat, flagged) per 100 g. INDB's unit_serving_* values are unreliable."""
    for r in pd.read_excel(INDB).itertuples():
        name = " ".join(r.food_name.split())
        expected = 4 * r.carb_g + 4 * r.protein_g + 9 * r.fat_g
        # Deep-fried recipes count all the frying oil, so over 60 g fat per 100 g is wrong.
        flagged = (name in BAD_INDB or r.fat_g > 60
                   or abs(r.energy_kcal - expected) > max(0.2 * r.energy_kcal, 20))
        yield (name, round(r.energy_kcal, 1), round(r.protein_g, 1), round(r.carb_g, 1),
               round(r.fat_g, 1), flagged)


def main():
    DB.parent.mkdir(exist_ok=True)
    DB.unlink(missing_ok=True)
    con = sqlite3.connect(DB)
    con.executescript("""
        create table foods (id integer primary key, name text, brand text, category text,
            serving_g real, piece_g real, kcal_100g real, protein_100g real,
            carbs_100g real, fat_100g real, price_inr real,
            source text, confidence text, flagged integer not null default 0);
        create table aliases (alias text primary key, food_id integer references foods(id));
        create table portions (food_word text, unit text, grams real, primary key (food_word, unit));
    """)

    con.executemany("insert into portions values (?,?,?)", PORTIONS)

    def add(name, serving_g, piece_g, kcal, protein, carbs, fat, source, confidence,
            brand=None, category="DISH", price=None, flagged=False):
        cur = con.execute(
            "insert into foods (name, brand, category, serving_g, piece_g, kcal_100g, protein_100g,"
            " carbs_100g, fat_100g, price_inr, source, confidence, flagged)"
            " values (?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (name, brand, category, serving_g, piece_g, kcal, protein, carbs, fat, price,
             source, confidence, int(flagged)))
        if not flagged:
            con.execute("insert or ignore into aliases values (?,?)", (name.lower(), cur.lastrowid))

    with open(KATORI, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r["preparation"] != "home":  # restaurant versions come tomorrow
                continue
            grams = float(r["serving_g"])
            add(r["dish"], grams, PIECE_GRAMS.get(r["dish"], grams),
                float(r["kcal_per_100g"]), float(r["protein_g_per_100g"]),
                float(r["carbs_g_per_100g"]), float(r["fat_g_per_100g"]),
                "Katori (CC BY 4.0)", r["confidence"])

    for name, grams, kcal, protein, price in EXTRA_PACKAGED:
        add(name, grams, grams, kcal, protein, None, None, "Product listing", "low",
            category="SNACKS", price=price)

    for name, brand, category, kcal, protein, carbs, fat, price, flagged in read_packaged():
        grams = PACK_GRAMS.get(name)
        add(name, grams, grams, kcal, protein, carbs, fat,
            "Indian Packaged Foods 2026 (CC BY 4.0)", "medium", brand, category, price, flagged)

    for name, kcal, protein, carbs, fat, flagged in read_indb():
        add(name, None, None, kcal, protein, carbs, fat, "INDB", "low", flagged=flagged)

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
