"""Packets the user adds from a label or barcode. Barcodes are looked up in Open Food Facts."""
import json
import re
import urllib.request

import food

LOOKUP = "https://world.openfoodfacts.org/api/v2/product/{}.json?fields=product_name,brands,quantity,nutriments"
# Our field: Open Food Facts' field, and what to multiply it by
FIELDS = {"kcal": ("energy-kcal", 1), "protein_g": ("proteins", 1), "carbs_g": ("carbohydrates", 1), "fat_g": ("fat", 1),
          "sat_fat_g": ("saturated-fat", 1), "trans_fat_g": ("trans-fat", 1), "sugar_g": ("sugars", 1),
          "fibre_g": ("fiber", 1), "sodium_mg": ("sodium", 1000)}


def barcode_in(text):
    """The barcode in this text, or None if its check digit is wrong."""
    code = re.sub(r"\D", "", text or "")
    if len(code) not in (8, 12, 13, 14):
        return None
    total = sum(int(d) * (3 if n % 2 else 1) for n, d in enumerate(reversed(code)))
    return code if total % 10 == 0 else None


def grams(text):
    """ "2 x 30 g" -> 60, "1 kg" -> 1000, "200 ml" -> 200. None if there's no weight."""
    found = re.search(r"(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|gm|gms|grams?|ml|l|ltr|lit(?:re|er)s?)\b", (text or "").lower())
    if not found:
        return None
    return int(found[1] or 1) * float(found[2].replace(",", ".")) * (1000 if found[3] == "kg" or found[3][0] == "l" else 1)


def look_up(code):
    """The packet with this barcode, or None if Open Food Facts doesn't have it."""
    request = urllib.request.Request(LOOKUP.format(code), headers={"User-Agent": "FoodExpenseTracker/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=15) as answer:
            found = json.load(answer)
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise
    product = found.get("product") or {}
    if not product.get("product_name"):
        return None
    values = product.get("nutriments") or {}
    brand = (product.get("brands") or "").split(",")[0].strip()
    name = product["product_name"].strip()
    packet = {"name": name if brand.lower() in name.lower() else f"{brand} {name}", "brand": brand or name,
              "pack_g": grams(product.get("quantity"))}
    for ours, (theirs, times) in FIELDS.items():
        value = values.get(f"{theirs}_100g")
        packet[ours] = round(float(value) * times, 2) if value not in (None, "") else None
    return packet


def from_label(read):
    """A packet from what Sarvam read on a nutrition label, worked out per 100 g."""
    each = grams(read.get("values_are_for")) or 100
    packet = {"name": " ".join(filter(None, [read.get("brand"), read.get("product_name")])),
              "brand": read.get("brand") or read.get("product_name") or "", "pack_g": grams(read.get("net_weight"))}
    if read.get("brand") and read.get("product_name") and read["brand"].lower() in read["product_name"].lower():
        packet["name"] = read["product_name"]
    for field in FIELDS:
        value = read.get(field)
        packet[field] = None if value is None else round(float(value) * 100 / each, 2)
    return packet


def as_food(packet, taken):
    """A packet as food.py expects it. taken: names already used by other foods"""
    label = packet["name"] if packet["name"] not in taken else f"{packet['name']} (yours)"
    return {**dict.fromkeys(("serving_g", "piece_g", "price_inr", "version_of", *food.NUTRIENTS)), "serving_unit": "serving",
            "category": "OWN", "source": "Your packet", "confidence": "high", **packet, "id": f"own-{label}", "label": label}
