"""Load INDB into the private Supabase table indb_dishes. Never commit the INDB file.

INDB is by Lindsay Jaacks and co-authors: https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-
Get it once, from the project folder:
  git clone https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-.git sources/indb
  pip install openpyxl
Then run: python scripts/load_indb.py   (safe to run again)
"""
import tomllib
from pathlib import Path

import pandas as pd
from supabase import create_client

ROOT = Path(__file__).resolve().parent.parent


# Values that look wrong when compared with other sources, so they are never used.
BAD = {"Boiled egg (Ubla anda)", "Besan kadhi with pakodies"}


def read_indb():
    """Rows per 100 g. INDB's unit_serving_* values are unreliable, so they are not used."""
    data = pd.read_excel(ROOT / "sources" / "indb" / "INDB.xlsx")
    rows = []
    for r in data.itertuples():
        expected = 4 * r.carb_g + 4 * r.protein_g + 9 * r.fat_g
        # Deep-fried recipes count all the frying oil, so over 60 g fat per 100 g is wrong.
        flagged = r.food_name.strip() in BAD or r.fat_g > 60 \
            or abs(r.energy_kcal - expected) > max(0.2 * r.energy_kcal, 20)
        rows.append({"food_code": r.food_code, "name": r.food_name.strip(),
                     "kcal_100g": round(r.energy_kcal, 1), "protein_100g": round(r.protein_g, 1),
                     "carbs_100g": round(r.carb_g, 1), "fat_100g": round(r.fat_g, 1),
                     "flagged": bool(flagged)})
    return rows


def main():
    secrets = tomllib.loads((ROOT / ".streamlit" / "secrets.toml").read_text(encoding="utf-8"))
    db = create_client(secrets["SUPABASE_URL"], secrets["SUPABASE_KEY"])
    rows = read_indb()
    for start in range(0, len(rows), 500):
        db.table("indb_dishes").upsert(rows[start:start + 500], on_conflict="food_code").execute()
    print(f"Loaded {len(rows)} INDB dishes, {sum(r['flagged'] for r in rows)} flagged and not used")


if __name__ == "__main__":
    main()
