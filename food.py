"""Look up nutrition and do the arithmetic. No AI in this file."""
import sqlite3
from pathlib import Path

DB = Path(__file__).parent / "data" / "food.db"
PIECE_UNITS = {"piece", "pack"}
SERVING_UNITS = {"serving", "plate", "bowl", "katori", "cup", "glass"}


def look_up(name, quantity, unit):
    """Return one log row. kcal is None when the food or unit is unknown."""
    item = {"name": name, "quantity": quantity, "unit": unit, "grams": None, "kcal": None,
            "protein_g": None, "source": None, "confidence": None}
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    food = con.execute(
        "select f.* from aliases a join foods f on f.id = a.food_id where a.alias = ?",
        (name.strip().lower(),)).fetchone()
    con.close()
    if food is None:
        return item

    if unit == "gram":
        grams = quantity
    elif unit in PIECE_UNITS:
        grams = quantity * food["piece_g"]
    elif unit in SERVING_UNITS:  # tonight every bowl/cup/plate = one standard serving
        grams = quantity * food["serving_g"]
    else:
        return item

    item.update(name=food["name"], grams=round(grams, 1),
                kcal=round(grams * food["kcal_100g"] / 100),
                source=food["source"], confidence=food["confidence"])
    if food["protein_100g"] is not None:
        item["protein_g"] = round(grams * food["protein_100g"] / 100, 1)
    return item
