"""Fill in the fibre and sugar that app/foods.js lacks. Run it after make_foods.py:
  python3 tools/make_fibre.py <folder with indb/INDB.xlsx, usda/NUT_DATA.txt and ifct/index.csv>
INDB has the sugar in its dishes, which food.db left out. Katori has neither, so its dishes get rough recipes here, scaled to Katori's
calories. Only fibre and sugar come from these recipes. Sources: see build_food_db.py in the hackathon app."""
import csv
import json
import re
import sys
from pathlib import Path

import pandas as pd

FROM = Path(sys.argv[1])
OUT = Path(__file__).parent.parent / "app" / "foods.js"

# USDA SR28 numbers and IFCT 2017 codes, as in our_foods.py
CODES = {"atta": "A019", "maida": "20081", "besan": "16157", "suji": "A022", "raw rice": "A015", "rice flakes": "A011", "cooked rice": "20045", "chickpeas": "16056",
         "moong dal": "B010", "urad dal": "B003", "toor dal": "B021", "chana dal": "B001", "masoor dal": "B013", "rajma": "B020", "soya": "16117", "potato": "11367", "onion": "11282",
         "tomato": "11529", "carrot": "11124", "peas": "11304", "cauliflower": "11135", "capsicum": "11333", "beans": "D050", "radish": "11429", "bottle gourd": "D007", "spinach": "11457",
         "mango": "09176", "coconut": "H007", "raisins": "09298", "peanuts": "16090", "cashews": "12087", "almonds": "12061", "oil": "04582", "ghee": "01003", "butter": "01001", "cream": "01053",
         "cheese": "01042", "milk": "L002", "curd": "01116", "paneer": "L003", "khoa": "L004", "egg": "01123", "chicken": "05011", "mutton": "17168", "sugar": "19335"}

# Grams of each ingredient in 100 g of the cooked dish. The rest is water.
RICE = {"cooked rice": 62, "onion": 8, "curd": 5, "oil": 4}
RECIPES = {
    "Soya chaap": {"soya": 14, "maida": 8, "curd": 12, "onion": 12, "tomato": 12, "oil": 4}, "Dal makhani": {"urad dal": 13, "rajma": 3, "butter": 5, "cream": 4, "tomato": 15, "onion": 8},
    "Paneer butter masala": {"paneer": 32, "butter": 6, "cream": 6, "tomato": 30, "onion": 15, "cashews": 4, "sugar": 1}, "Chole bhature": {"chickpeas": 14, "maida": 24, "oil": 11, "onion": 8, "tomato": 8, "curd": 3},
    "Rajma chawal": {"cooked rice": 55, "rajma": 9, "oil": 2.5, "onion": 8, "tomato": 10}, "Masala dosa": {"raw rice": 20, "urad dal": 6, "potato": 25, "onion": 6, "oil": 6},
    "Palak paneer": {"spinach": 45, "paneer": 26, "onion": 10, "tomato": 8, "oil": 5, "cream": 2}, "Aloo paratha": {"atta": 37, "potato": 30, "oil": 6}, "Butter chicken": {"chicken": 45, "butter": 4, "cream": 5, "tomato": 25, "cashews": 2, "sugar": 1},
    "Idli": {"raw rice": 24, "urad dal": 9}, "Poha": {"rice flakes": 38, "potato": 12, "onion": 12, "peanuts": 3, "oil": 4, "peas": 4}, "Roti": {"atta": 78}, "Rice": {"cooked rice": 100}, "Jeera rice": {"cooked rice": 97, "ghee": 2.5},
    "Chicken biryani": {**RICE, "chicken": 20}, "Samosa": {"maida": 32, "potato": 42, "peas": 6, "oil": 13}, "Naan": {"maida": 66, "curd": 8, "oil": 4, "sugar": 1.5}, "Dosa": {"raw rice": 42, "urad dal": 12, "oil": 6},
    "Veg biryani": {**RICE, "carrot": 6, "beans": 5, "peas": 5, "potato": 8}, "Paratha": {"atta": 68, "oil": 10}, "Sambar": {"toor dal": 11, "oil": 2, "carrot": 5, "bottle gourd": 8, "tomato": 8, "onion": 6},
    "Veg pulao": {"cooked rice": 72, "peas": 6, "carrot": 6, "beans": 5, "onion": 5, "oil": 3.5}, "Dal tadka": {"toor dal": 23, "oil": 4, "onion": 6, "tomato": 8}, "Moong dal": {"moong dal": 24, "oil": 2.5, "onion": 4, "tomato": 6},
    "Chana dal": {"chana dal": 26, "oil": 3, "onion": 5, "tomato": 6}, "Masoor dal": {"masoor dal": 26, "oil": 3, "onion": 5, "tomato": 6}, "Paneer tikka": {"paneer": 72, "curd": 12, "capsicum": 10, "onion": 10, "oil": 5},
    "Shahi paneer": {"paneer": 34, "cashews": 5, "cream": 6, "onion": 15, "tomato": 18, "oil": 4, "sugar": 1}, "Kadai paneer": {"paneer": 34, "capsicum": 15, "onion": 15, "tomato": 20, "oil": 6},
    "Matar paneer": {"paneer": 26, "peas": 20, "onion": 12, "tomato": 18, "oil": 5}, "Chicken curry": {"chicken": 45, "onion": 15, "tomato": 15, "oil": 5}, "Chicken tikka": {"chicken": 90, "curd": 15, "oil": 4}, "Chicken korma": {"chicken": 45, "onion": 15, "curd": 12, "cashews": 4, "oil": 5},
    "Tandoori chicken": {"chicken": 90, "curd": 15, "oil": 3}, "Chicken tikka masala": {"chicken": 42, "tomato": 25, "onion": 12, "cream": 4, "oil": 3}, "Mutton biryani": {**RICE, "mutton": 20}, "Egg biryani": {**RICE, "egg": 20}, "Paneer biryani": {**RICE, "paneer": 24},
    "Hyderabadi biryani": {**RICE, "chicken": 24}, "Gobi paratha": {"atta": 38, "cauliflower": 30, "oil": 7}, "Paneer paratha": {"atta": 48, "paneer": 30, "oil": 9}, "Mooli paratha": {"atta": 43, "radish": 30, "oil": 8},
    "Mix veg paratha": {"atta": 38, "potato": 12, "carrot": 8, "cauliflower": 10, "peas": 4, "oil": 6}, "Butter naan": {"maida": 66, "curd": 8, "butter": 8, "sugar": 1.5}, "Garlic naan": {"maida": 66, "curd": 8, "butter": 7, "sugar": 1.5},
    "Cheese naan": {"maida": 56, "curd": 7, "cheese": 20, "sugar": 1}, "Peshwari naan": {"maida": 58, "curd": 7, "butter": 6, "coconut": 4, "raisins": 6, "almonds": 3, "sugar": 4}, "Gulab jamun": {"khoa": 30, "maida": 8, "sugar": 32, "oil": 7},
    "Rasmalai": {"paneer": 25, "milk": 60, "sugar": 14}, "Kaju katli": {"cashews": 56, "sugar": 42}, "Jalebi": {"maida": 20, "sugar": 48, "oil": 8}, "Ladoo": {"besan": 40, "ghee": 22, "sugar": 34}, "Barfi": {"khoa": 62, "sugar": 32, "ghee": 5},
    "Gajar halwa": {"carrot": 60, "milk": 50, "sugar": 16, "ghee": 8, "cashews": 3}, "Toor dal": {"toor dal": 24, "oil": 2, "tomato": 5}, "Urad dal": {"urad dal": 25, "oil": 2, "tomato": 5}, "Upma": {"suji": 28, "onion": 10, "carrot": 4, "peas": 4, "oil": 5},
    "Chana masala": {"chickpeas": 27, "onion": 12, "tomato": 15, "oil": 4}, "Pani puri": {"suji": 17, "potato": 18, "chickpeas": 4, "oil": 5, "sugar": 3}, "Pakora": {"besan": 26, "onion": 30, "potato": 12, "oil": 9},
    "Poppadom": {"urad dal": 72, "oil": 23}, "Chai": {"milk": 45, "sugar": 4.5}, "Mango lassi": {"mango": 35, "curd": 45, "sugar": 7}, "Falafel": {"chickpeas": 50, "onion": 12, "oil": 14}}

number = lambda v: float(v) if v not in ("", None) else 0.0  # noqa: E731
per100 = {}
with open(FROM / "usda" / "NUT_DATA.txt", encoding="latin-1") as f:
    for row in f:
        food, nutrient, amount = row.replace("~", "").split("^")[:3]
        if nutrient in ("208", "269", "291"):
            per100.setdefault(food, {})[nutrient] = float(amount)
per100 = {food: [v.get("208", 0), v.get("291", 0), v.get("269", 0)] for food, v in per100.items()}
with open(FROM / "ifct" / "index.csv", encoding="utf-8", newline="") as f:
    for row in csv.DictReader(f):
        r = {c.split("; ")[-1]: v for c, v in row.items()}
        per100[row["Food Code; code"]] = [number(r["enerc"]) / 4.184, number(r["fibtg"]), number(r["fsugar"])]

text = OUT.read_text(encoding="utf-8")
data = json.loads(text[text.index("{"):text.rindex("}") + 1])
at = {c: i for i, c in enumerate(data["columns"])}
indb, katori = data["sources"].index("INDB"), next(i for i, s in enumerate(data["sources"]) if s.startswith("Katori"))
sugar = {" ".join(r.food_name.split()): r.freesugar_g for r in pd.read_excel(FROM / "indb" / "INDB.xlsx").itertuples()}
done = [0, 0]
for row in data["rows"]:
    if row[at["source"]] == indb and row[at["name"]] in sugar:
        row[at["sugar_g"]] = round(min(sugar[row[at["name"]]], row[at["carbs_g"]]), 1)
        done[0] += 1
    plain = row[at["version_of"]] or row[at["name"]]
    if row[at["source"]] == katori and plain in RECIPES:
        kcal, fibre, sweet = (sum(per100[CODES[i]][n] * g for i, g in RECIPES[plain].items()) / 100 for n in range(3))
        base = next(r for r in data["rows"] if r[at["source"]] == katori and r[at["name"]] == plain)
        scale = base[at["kcal"]] / kcal
        if row is base and "-v" in sys.argv:
            print(f"{plain}: {kcal:.0f} kcal against {base[at['kcal']]:.0f}, fibre {fibre * scale:.1f}, sugar {sweet * scale:.1f}", "<<<" if not 0.8 < scale < 1.25 else "")
        row[at["fibre_g"]], row[at["sugar_g"]] = round(fibre * scale, 1), round(min(sweet * scale, row[at["carbs_g"]]), 1)
        done[1] += 1
OUT.write_text("const FOOD_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print("Sugar for", done[0], "INDB dishes. Fibre and sugar for", done[1], "Katori dishes.")
