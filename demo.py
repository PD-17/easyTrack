"""Two weeks of made-up entries, so the app can be tried without logging anything first."""
from datetime import datetime, time, timedelta

import food
import storage

CALORIES_A_DAY, BUDGET_A_MONTH = 2000, 6000
SHORTCUTS = [("Auto to college", 40, "Travel"), ("Photocopy", 10, "Shopping"), ("Metro card", 200, "Travel")]

ONCE = {"Bills", "Health", "Fun"}  # only in the second week

POHA = ("poha", 1, "plate")
CHAI = ("chai", 1, "cup")
ROTI = ("roti", 3, "piece")
# Each day: (time, foods, price) for food, or (time, what it was, price, category) for anything else
DAYS = [
    [("08:40", [POHA, CHAI], 35), ("09:10", "Auto to college", 40, "Travel"), ("13:20", [("rajma chawal", 1, "plate")], 70),
     ("17:10", [("samosa", 2, "piece"), CHAI], 40), ("20:45", [("paneer butter masala", 1, "katori"), ROTI], 140)],
    [("08:50", [("idli", 3, "piece"), ("sambar", 1, "katori")], 45), ("13:15", [("chole bhature", 1, "plate")], 80),
     ("16:40", [CHAI], 15), ("18:30", "Notebook and pens", 120, "Shopping"),
     ("21:00", [("dal tadka", 1, "katori"), ROTI], 90)],
    [("09:30", [("aloo paratha", 2, "piece"), ("curd", 1, "katori")], 70), ("14:00", [("chicken biryani", 1, "plate")], 180),
     ("17:30", [CHAI], 15), ("19:00", "Movie ticket", 220, "Fun")],
    [("08:45", [("boiled egg", 2, "piece"), CHAI], 35), ("09:10", "Auto to college", 40, "Travel"),
     ("13:30", [("masala dosa", 2, "piece"), ("filter coffee", 1, "cup")], 180), ("17:20", [("samosa", 1, "piece"), CHAI], 25),
     ("20:30", [("veg pulao", 1, "plate"), ("curd", 1, "katori")], 60)],
    [("09:00", [("upma", 1, "plate"), ("filter coffee", 1, "cup")], 50), ("13:10", [("rajma chawal", 1, "plate")], 70),
     ("17:00", [("vada pav", 1, "piece"), CHAI], 35), ("18:15", "Phone recharge", 299, "Bills"),
     ("20:50", [("palak paneer", 1, "katori"), ROTI], 130)],
    [("08:30", [("banana", 2, "piece"), ("milk", 1, "glass")], 40), ("09:10", "Auto to college", 40, "Travel"),
     ("13:25", [("dal tadka", 1, "katori"), ("rice", 1, "plate")], 80), ("16:50", [CHAI], 15),
     ("21:10", [("egg curry", 1, "katori"), ROTI], 110)],
    [("10:00", [("aloo paratha", 2, "piece"), CHAI], 65), ("14:20", [("butter chicken", 1, "katori"), ROTI], 260),
     ("18:00", [("pani puri", 6, "piece")], 40), ("19:30", "Haircut", 150, "Health")],
]


def fill(visitor, now):
    """Save the sample entries for this visitor: the two weeks up to now."""
    storage.set_goals(visitor, CALORIES_A_DAY, BUDGET_A_MONTH)
    for name, price, category in SHORTCUTS:
        storage.add_shortcut(visitor, name, price, category)
    for ago in range(13, -1, -1):
        day = now.date() - timedelta(days=ago)
        for at, what, price, *category in DAYS[day.weekday()]:
            made = datetime.combine(day, time.fromisoformat(at), now.tzinfo)
            if made > now or (category and category[0] in ONCE and ago >= 7):
                continue
            if category:
                storage.save_entry(visitor, what, price, [], "money", category[0], made)
                continue
            hour = made.hour
            meal = "Breakfast" if hour < 11 else "Lunch" if hour < 16 else "Snack" if hour < 19 else "Dinner"
            items = [food.portion(*each, meal) for each in what]
            storage.save_entry(visitor, ", ".join(i["name"] for i in items), price, items, "both", "Food", made)
