"""Look up the answer to a question about the log. Plain arithmetic: Sarvam only reads the question and words the answer."""
from collections import Counter
from datetime import timedelta

import food

UNITS = {"spent": "₹{:,.0f}", "kcal": "{:,.0f} kcal", "protein_g": "{:,.0f} g protein", "carbs_g": "{:,.0f} g carbs",
         "fat_g": "{:,.0f} g fat", "times": "{:,.0f} times"}


def span(period, today):
    """(first day, last day) of a period such as "this_week". Weeks start on Monday."""
    monday, first = today - timedelta(days=today.weekday()), today.replace(day=1)
    return {"today": (today, today), "yesterday": (today - timedelta(days=1),) * 2,
            "this_week": (monday, today), "last_week": (monday - timedelta(days=7), monday - timedelta(days=1)),
            "last_7_days": (today - timedelta(days=6), today), "this_month": (first, today),
            "last_month": ((first - timedelta(days=1)).replace(day=1), first - timedelta(days=1)),
            "last_30_days": (today - timedelta(days=29), today), "all_time": (today.replace(year=2000), today)}[period]


def _is(name, about):
    """Whether a logged name is what they asked about: "chai" is also "Masala chai", and other names count too."""
    known = food.exact(about, "")
    if known and known["name"].lower() == name.lower():
        return True
    return food.has_words(name, about)


def _value(entry, items, measure):
    if measure == "spent":
        return entry["total_price_inr"] or 0
    if measure == "times":
        return 1
    return sum(i[measure] or 0 for i in items)


def look_up(query, entries, today, goals, day_of, category_of):
    """Facts as lines of text. entries: newest first. day_of and category_of: read those from an entry"""
    measure, about, show = query["measure"], query["about"].strip().lower(), query["show"]
    start, end = span(query["period"], today)
    write = UNITS[measure].format
    log = [e for e in entries if e["kind"] != ("calories" if measure == "spent" else "money")] \
        if measure != "times" else entries
    if query["category"] != "any":
        log = [e for e in log if category_of(e) == query["category"]]

    def pick(first, last):
        """[(entry, its items that count, whether it also has something else in it)]"""
        found = []
        for e in log:
            if not first <= day_of(e) <= last:
                continue
            items = [i for i in e["items"] if _is(i["name"], about)] if about else e["items"]
            if not about or items or (not e["items"] and _is(e["raw_text"], about)):
                found.append((e, items, bool(about) and len(items) < len(e["items"])))
        return found

    found = pick(start, end)
    topic = about or (query["category"] if query["category"] != "any" else "everything")
    facts = [f"About: {topic}",
             f"Period: {query['period'].replace('_', ' ')}"]
    if show == "left_of_goal":
        return facts + _left(measure, entries, today, goals, day_of), []
    if not found:
        return [*facts, "Nothing was found in the diary for this."], []
    alone = [f for f in found if not f[2]]
    mixed = [f for f in found if f[2]]
    total = sum(_value(e, items, measure) for e, items, _ in found)
    if measure == "spent" and mixed:
        if alone:
            facts.append(f"Spent on {about} alone: {write(sum(_value(e, i, measure) for e, i, _ in alone))}")
        facts.append(f"Spent on {about} together with other food, as one price: "
                     f"{write(sum(_value(e, i, measure) for e, i, _ in mixed))}")
    elif show in ("total", "compare_with_before"):
        facts.append(f"Total: {write(total)}")
    if show == "average_per_day":
        first = max(start, min(day_of(e) for e, _, _ in found))
        facts.append(f"Average per day: {write(total / ((end - first).days + 1))}")
    if show == "top_day":
        by_day = Counter()
        for e, items, _ in found:
            by_day[day_of(e)] += _value(e, items, measure)
        facts += [f"Highest day: {day:%A} {day:%d %B} with {write(value)}" for day, value in by_day.most_common(1)]
    if show == "top_items":
        by_name = Counter()
        for e, items, _ in found:
            if measure == "spent" or not items:
                by_name[", ".join(i["name"] for i in e["items"]) or e["raw_text"]] += _value(e, items, measure)
            else:
                for i in items:
                    by_name[i["name"]] += 1 if measure == "times" else i[measure] or 0
        facts += [f"Number {n} is {name}: {write(value)}" for n, (name, value) in enumerate(by_name.most_common(3), 1)]
    if show == "compare_with_before":
        name, back = {"today": ("yesterday", 1), "yesterday": ("the day before", 1),
                      "this_week": ("the same days last week", 7), "last_week": ("the week before", 7)
                      }.get(query["period"], (f"the {(end - start).days + 1} days before that", (end - start).days + 1))
        before = sum(_value(e, items, measure) for e, items, _ in pick(start - timedelta(days=back), end - timedelta(days=back)))
        facts.append(f"In {name}: {write(before)}")
        facts.append("That is the same" if before == total else
                     f"That is {write(abs(total - before))} {'more' if total > before else 'less'} than before")
    return facts, [e for e, _, _ in found]


def _left(measure, entries, today, goals, day_of):
    """What's left of the daily calorie goal, or of the monthly budget."""
    if measure == "spent":
        goal, name = goals["budget_inr"], "Budget for this month"
        used = sum(e["total_price_inr"] or 0 for e in entries if day_of(e) >= today.replace(day=1))
    else:
        measure, goal, name = "kcal", goals["kcal"], "Calorie goal for a day"
        used = sum(i["kcal"] or 0 for e in entries if day_of(e) == today for i in e["items"])
    write = UNITS[measure].format
    if not goal:
        return [f"{name}: not set yet", f"Used so far: {write(used)}"]
    return [f"{name}: {write(goal)}", f"Used so far: {write(used)}",
            f"{'Left' if used <= goal else 'Over by'}: {write(abs(goal - used))}"]
