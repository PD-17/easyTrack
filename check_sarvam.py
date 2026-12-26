"""Try real entries through Sarvam and the databases: python check_sarvam.py

Uses a few API calls. INDB is read from sources/indb if you have downloaded it.
"""
import ai
import food

ENTRIES = [
    # what was said, expected price, then the expected units
    ("Do samose aur ek chai, 40 rupaye", 40, ["piece", "cup"]),
    ("I had 3 rotis and one katori dal", 0, ["piece", "katori"]),
    ("ek Balaji Masala Masti 10 rupaye ka", 10, ["pack"]),
    ("4 idli, 15 rupees each", 60, ["piece"]),
    ("एक प्लेट पानी पूरी तीस रुपये", 30, ["plate"]),
    ("ek katori bhindi ki sabzi aur ek katori khichdi", 0, ["katori", "katori"]),
    ("ek maggi 15 rupaye", 15, ["pack"]),
    ("one packet of Parle-G and a pack of Kurkure, 30 rupees", 30, ["pack", "pack"]),
    ("1 plate chicken momos 80 rupees", 80, ["plate"]),
    ("ek coke 40 rupaye", 40, None),
    ("one plate sushi 300 rupees", 300, ["plate"]),
]


def indb_foods():
    try:
        from scripts.load_indb import read_indb
        return [food.from_indb(r) for r in read_indb() if not r["flagged"]]
    except (ImportError, FileNotFoundError):
        print("INDB file not found, so testing without it.")
        return []


def main():
    indb = indb_foods()
    for text, price, units in ENTRIES:
        result = ai.parse(text)
        heard = [i["unit"] for i in result["items"]]
        ok = result["total_price_inr"] == price and units in (None, heard)
        print(f"\n{'ok   ' if ok else 'CHECK'} {text}  ->  Rs {result['total_price_inr']:g}, {heard}")
        for i in result["items"]:
            match = food.exact(i["name"], indb)
            if match is None:
                options = food.candidates(i["name"], indb)
                match = ai.choose({i["name"]: options})[i["name"]][0] if options else None
            grams = food.grams_for(match, i["quantity"], i["unit"]) if match else None
            row = food.log_row(i["name"], i["quantity"], i["unit"], match, grams)
            print(f"        {i['name']} -> {match['name'] if match else 'no match'}, "
                  f"{row['grams']} g, {row['kcal']} kcal, {row['source']}")


if __name__ == "__main__":
    main()
