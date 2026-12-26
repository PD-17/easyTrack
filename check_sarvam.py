"""Try real entries through Sarvam and the databases: python check_sarvam.py  (uses a few API calls)"""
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
    ("do dabeli aur ek glass chaas, 60 rupaye", 60, ["piece", "glass"]),
    ("ek katori undhiyu aur do puri", 0, ["katori", "piece"]),
    ("chicken shawarma 120 aur ek Frooti 10", 130, None),
    ("1 pack Lays Magic Masala 20 rs", 20, ["pack"]),
    ("ek Dairy Milk 20 rupaye", 20, None),
    ("fafda jalebi 80", 80, None),
    # typed quickly
    ("alfredo pasta with french fries around 100g", 0, None),
    ("200g paneer 90 rs", 90, ["gram"]),
    ("dosa x2 @ 60", 120, ["piece"]),
    ("samosa 2 chai 1 40", 40, ["piece", "cup"]),
    ("momos 60", 60, None),
    ("chips and cookies", 0, None),
    ("2 eggs, toast and a glass of milk", 0, None),
    ("ek vada pav 20 rupaye", 20, None),
    ("दो केले और एक कटोरी दही", 0, None),
    ("petrol 200", 200, []),
    ("fries 90 and a coke 40", 130, None),
]


def main():
    for text, price, units in ENTRIES:
        result = ai.parse(text)
        heard = [i["unit"] for i in result["items"]]
        ok = result["total_price_inr"] == price and units in (None, heard)
        print(f"\n{'ok   ' if ok else 'CHECK'} {text}  ->  Rs {result['total_price_inr']:g}, {heard}")
        for i in result["items"]:
            match = food.exact(i["name"], i["brand"]) or food.packet(i["name"], i["brand"])
            if match is None:
                options = food.candidates(i["name"], i["brand"])
                match = ai.choose({i["name"]: options})[i["name"]][0] if options else None
            grams = (i["quantity"] or 1) * food.unit_weight(match, i["unit"])[0]
            print(f"        {i['name']}, {i['quantity'] or 'amount not said'} {i['unit']} -> "
                  f"{match['name'] if match else 'ask the user'}, {grams:.0f} g, "
                  f"{food.nutrition(match, grams)['kcal']} kcal")


if __name__ == "__main__":
    main()
