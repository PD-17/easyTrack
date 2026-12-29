"""What past entries say: usual portions, usual prices, and protein for the money. Plain arithmetic, no AI."""
from collections import defaultdict

import food

# How much of a day's calories each meal usually is
SHARES = {"Breakfast": 0.25, "Lunch": 0.35, "Snack": 0.1, "Dinner": 0.3}
# For people without enough of a log yet: common meals, without a price because it isn't known
COMMON = {"Breakfast": [[("poha", 1, "plate")], [("idli", 3, "piece"), ("sambar", 1, "katori")], [("boiled egg", 2, "piece")]],
          "Lunch": [[("rajma chawal", 1, "plate")], [("dal tadka", 1, "katori"), ("roti", 2, "piece")],
                    [("veg pulao", 1, "plate"), ("chaas", 1, "glass")]],
          "Snack": [[("banana", 1, "piece")], [("chaas", 1, "glass")], [("boiled egg", 1, "piece")]],
          "Dinner": [[("palak paneer", 1, "katori"), ("roti", 2, "piece")], [("egg curry", 1, "katori"), ("roti", 2, "piece")],
                     [("idli", 2, "piece"), ("sambar", 1, "katori")]]}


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


def meal_size(meal, kcal_left):
    """How many of the calories left today this meal should be, keeping some for the meals after it."""
    names = list(SHARES)
    return kcal_left * SHARES[meal] / sum(SHARES[m] for m in names[names.index(meal):])


def meal_ideas(entries, meal, kcal, money, had_today, most=3):
    """Meals of about this many calories: the user's own first, then common ones. money: rupees left, or None

    Each idea looks like a saved entry. Its total_price_inr is None when the price isn't known.
    """
    fits, seen = [], set(had_today)
    for entry in entries:
        items, names = entry["items"], frozenset(i["name"] for i in entry["items"])
        if not items or names in seen or any(i["kcal"] is None for i in items):
            continue
        price = entry["total_price_inr"] if entry["kind"] == "both" else None
        size = sum(i["kcal"] for i in items)
        if size > kcal * 1.1 or (money is not None and price and price > money):
            continue
        seen.add(names)
        protein = sum(i["protein_g"] or 0 for i in items)
        same_meal = any(i["meal"] == meal for i in items)
        fits.append((same_meal, size / max(kcal, 1) + protein / 25, {**entry, "total_price_inr": price}))
    ideas = [idea for _, _, idea in sorted(fits, key=lambda f: f[:2], reverse=True)[:most]]
    for foods in COMMON[meal]:
        items = [food.portion(*each, meal) for each in foods]
        names = frozenset(i["name"] for i in items)
        if len(ideas) < most and names not in seen and sum(i["kcal"] for i in items) <= kcal * 1.1:
            ideas.append({"id": f"idea-{len(ideas)}", "raw_text": ", ".join(i["name"] for i in items), "items": items,
                          "kind": "both", "category": "Food", "total_price_inr": None})
    return ideas


WEEKDAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
SIZES = [("Up to ₹50", 0, 50), ("₹51 to ₹200", 50, 200), ("Over ₹200", 200, float("inf"))]


def by_weekday(spending, today):
    """[("Mon", rupees on an average Monday)...], from the first purchase to today. spending: [(date, rupees)]"""
    first = min(day for day, _ in spending)
    totals, days = [0] * 7, [0] * 7
    for ago in range((today - first).days + 1):
        days[(first.weekday() + ago) % 7] += 1
    for day, paid in spending:
        totals[day.weekday()] += paid
    return [(name, round(total / (n or 1))) for name, total, n in zip(WEEKDAYS, totals, days)]


def by_size(prices):
    """[(size, how many purchases, rupees in all)]"""
    groups = [(name, [p for p in prices if low < p <= high]) for name, low, high in SIZES]
    return [(name, len(group), sum(group)) for name, group in groups]


def most_bought(purchases, most=6):
    """[(name, times, rupees in all)], most often first. purchases: [(name, rupees)]"""
    groups = defaultdict(list)
    names = {}
    for name, paid in purchases:
        groups[name.strip().lower()].append(paid)
        names.setdefault(name.strip().lower(), name.strip())
    ranked = sorted(((names[key], len(paid), sum(paid)) for key, paid in groups.items()), key=lambda row: (-row[1], -row[2]))
    return ranked[:most]
