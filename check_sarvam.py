"""Try the parser on real entries: python check_sarvam.py  (uses a few API calls)"""
import ai
import food

ENTRIES = [
    # what was said, expected price, expected units
    ("Do samose aur ek chai, 40 rupaye", 40, ["piece", "cup"]),
    ("I had 3 rotis and one katori dal", 0, ["piece", "katori"]),
    ("ek Balaji Masala Masti 10 rupaye ka", 10, ["pack"]),
    ("4 idli, 15 rupees each", 60, ["piece"]),
    ("एक प्लेट पानी पूरी तीस रुपये", 30, ["plate"]),
]

for text, expected, units in ENTRIES:
    result = ai.parse(text)
    price = result["total_price_inr"]
    print(f"\n{text}\n  price: {price} ({'ok' if price == expected else f'expected {expected}'})")
    heard = [i["unit"] for i in result["items"]]
    print(f"  units: {'ok' if heard == units else f'expected {units}'}")
    for i in result["items"]:
        row = food.look_up(i["name"], i["quantity"], i["unit"])
        print(f"  {i['quantity']:g} {i['unit']} {i['name']} -> {row['name']}, {row['kcal']} kcal")
