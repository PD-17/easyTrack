"""Build data/food.db from the Katori CSV plus our own aliases and extras.
Run from the project folder: python scripts/build_food_db.py
"""
import csv
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KATORI = ROOT / "sources" / "indian-food-nutrition-dataset" / "katori-indian-food-dataset.csv"
DB = ROOT / "data" / "food.db"

# Grams in ONE piece, where Katori's serving is several pieces.
PIECE_GRAMS = {"Idli": 50, "Pani puri": 197 / 6, "Paneer tikka": 156 / 6, "Chicken tikka": 141 / 6}

# name, grams per piece/pack, kcal per 100 g, protein per 100 g (None = unknown)
PACKAGED = [
    ("Balaji Masala Masti", 30, 539, 7.4),
    ("Balaji Tomato Twist", 35, 556, None),
    ("Theatre Project Cheddar Popcorn", 60, 490.3, None),
]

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
}


def main():
    DB.parent.mkdir(exist_ok=True)
    DB.unlink(missing_ok=True)
    con = sqlite3.connect(DB)
    con.executescript("""
        create table foods (id integer primary key, name text unique, serving text,
            serving_g real, piece_g real, kcal_100g real, protein_100g real,
            source text, confidence text);
        create table aliases (alias text primary key, food_id integer references foods(id));
    """)

    def add(name, serving, serving_g, piece_g, kcal, protein, source, confidence):
        cur = con.execute(
            "insert into foods (name, serving, serving_g, piece_g, kcal_100g, protein_100g,"
            " source, confidence) values (?,?,?,?,?,?,?,?)",
            (name, serving, serving_g, piece_g, kcal, protein, source, confidence))
        con.execute("insert into aliases values (?,?)", (name.lower(), cur.lastrowid))

    with open(KATORI, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r["preparation"] != "home":  # restaurant versions come tomorrow
                continue
            grams = float(r["serving_g"])
            add(r["dish"], r["serving"], grams, PIECE_GRAMS.get(r["dish"], grams),
                float(r["kcal_per_100g"]), float(r["protein_g_per_100g"]),
                "Katori (CC BY 4.0)", r["confidence"])

    for name, grams, kcal, protein in PACKAGED:
        add(name, f"1 pack ({grams} g)", grams, grams, kcal, protein, "Product listing", "low")

    for name, others in ALIASES.items():
        row = con.execute("select food_id from aliases where alias = ?", (name,)).fetchone()
        if row is None:
            raise SystemExit(f"Alias target not in database: {name}")
        con.executemany("insert into aliases values (?,?)", [(a, row[0]) for a in others])

    con.commit()
    print(con.execute("select count(*) from foods").fetchone()[0], "foods,",
          con.execute("select count(*) from aliases").fetchone()[0], "names")


if __name__ == "__main__":
    main()
