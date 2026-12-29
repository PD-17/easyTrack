"""What past entries say: usual portions, usual prices, and protein for the money. Plain arithmetic, no AI."""
from collections import defaultdict


def _foods(items):
    return sorted((i["name"].lower(), i["quantity"], i["unit"]) for i in items)


def last_amount(entries, name):
    """(quantity, unit) from the last time this food was logged, or None. entries: newest first."""
    for entry in entries:
        for item in entry["items"]:
            if item["name"].lower() == name.lower():
                return item["quantity"], item["unit"]
    return None


def last_price(entries, items):
    """What these foods cost last time, or None. The same foods together count first, then each one by itself."""
    paid = [e for e in entries if e["kind"] == "both" and e["total_price_inr"] and e["items"]]
    for entry in paid:
        if _foods(entry["items"]) == _foods(items):
            return entry["total_price_inr"]
    total = 0
    for item in items:
        alone = next((e for e in paid if len(e["items"]) == 1 and e["items"][0]["quantity"]
                      and e["items"][0]["name"].lower() == item["name"].lower()
                      and e["items"][0]["unit"] == item["unit"]), None)
        if alone is None or not item["quantity"]:
            return None
        total += alone["total_price_inr"] / alone["items"][0]["quantity"] * item["quantity"]
    return round(total, 2) if items else None


def protein_for_money(entries):
    """Protein and calories per ₹10, from entries that have both a price and known nutrition.

    Returns (protein, kcal, [(foods, protein per ₹10), ...best first]), or None when there's nothing to compare.
    """
    groups = defaultdict(lambda: [0, 0, 0])
    for entry in entries:
        known = entry["items"] and all(i["protein_g"] is not None and i["kcal"] is not None for i in entry["items"])
        if entry["kind"] == "both" and entry["total_price_inr"] and known:
            group = groups[", ".join(sorted(i["name"] for i in entry["items"]))]
            group[0] += entry["total_price_inr"]
            group[1] += sum(i["protein_g"] for i in entry["items"])
            group[2] += sum(i["kcal"] for i in entry["items"])
    if not groups:
        return None
    paid, protein, kcal = (sum(g[n] for g in groups.values()) for n in range(3))
    ranked = sorted(((name, 10 * g[1] / g[0]) for name, g in groups.items()), key=lambda row: -row[1])
    return 10 * protein / paid, 10 * kcal / paid, ranked
