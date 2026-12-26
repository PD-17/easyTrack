import re
import uuid
from datetime import datetime, time
from zoneinfo import ZoneInfo

import streamlit as st

import ai
import food
import storage

IST = ZoneInfo("Asia/Kolkata")
LANGUAGES = {"Detect for me": "unknown", "Hindi": "hi-IN", "English": "en-IN",
             "Marathi": "mr-IN", "Gujarati": "gu-IN", "Bengali": "bn-IN", "Punjabi": "pa-IN",
             "Tamil": "ta-IN", "Telugu": "te-IN", "Kannada": "kn-IN", "Malayalam": "ml-IN",
             "Odia": "od-IN"}
EXAMPLES = ["Do samose aur ek chai, 40 rupaye", "200g paneer, 90 rs", "2 roti and dal, 50"]
NONE_OF_THESE = "None of these"
QUICK_AMOUNTS = {"½": 0.5, "1": 1.0, "2": 2.0, "3": 3.0}
MACROS = {"kcal": "Calories (kcal)", "protein_g": "Protein (g)",
          "carbs_g": "Carbs (g)", "fat_g": "Fat (g)"}
# The full nutrition table: label, value, unit. Indented rows are parts of the row above.
NUTRITION_ROWS = [("**Calories**", "kcal", "kcal"),
                  ("**Fat**", "fat_g", "g"), ("&emsp;Saturated fat", "sat_fat_g", "g"),
                  ("&emsp;Monounsaturated fat", "mono_fat_g", "g"),
                  ("&emsp;Polyunsaturated fat", "poly_fat_g", "g"), ("&emsp;Trans fat", "trans_fat_g", "g"),
                  ("**Carbs**", "carbs_g", "g"), ("&emsp;Sugar", "sugar_g", "g"), ("&emsp;Fibre", "fibre_g", "g"),
                  ("**Protein**", "protein_g", "g"), ("Sodium", "sodium_mg", "mg"),
                  ("Potassium", "potassium_mg", "mg"), ("Cholesterol", "cholesterol_mg", "mg")]
BOTH, CALORIES, MONEY = "Both", "Only calories", "Only money"
KINDS = {BOTH: "both", CALORIES: "calories", MONEY: "money"}
MEALS = ["Breakfast", "Lunch", "Snack", "Dinner"]

st.set_page_config(page_title="Food + expense tracker", page_icon=":material/restaurant:")
state = st.session_state
state.mode = state.get("mode") or BOTH  # what to log; set again on each run so it isn't forgotten


def visitor_id():
    """A random ID kept in the page address, so a refresh keeps your entries."""
    try:
        return str(uuid.UUID(st.query_params.get("v", "")))
    except ValueError:
        st.query_params["v"] = str(uuid.uuid4())
        return st.query_params["v"]


# ---- Reading an entry ----

def find_foods(items):
    """Add "food" (the match or None) and "options" (likely foods) to every item."""
    unsure = {}
    for item in items:
        item["food"] = food.exact(item["name"], item["brand"]) or food.packet(item["name"], item["brand"])
        item["options"] = food.candidates(item["name"], item["brand"])
        if item["food"] is None and item["options"]:
            unsure[item["name"]] = item["options"]
    matches = ai.choose(unsure) if unsure else {}
    for item in items:
        if item["name"] in matches and item["food"] is None:
            item["food"], item["options"] = matches[item["name"]]


def last_number(text):
    """The price in a plain expense such as "petrol 200", or 0."""
    numbers = re.findall(r"\d+(?:\.\d+)?", text.replace(",", ""))
    return float(numbers[-1]) if numbers and float(numbers[-1]) >= 5 else 0


def read_entry(text):
    """Turn text into a draft to check. If that fails, the text goes back in the box."""
    try:
        parsed = ai.parse(text)
        find_foods(parsed["items"])
    except Exception as error:
        print("parse failed:", repr(error))
        state.notice = "Couldn't read that entry just now. Please try again."
    else:
        if state.mode == MONEY or not parsed["items"]:
            parsed["total_price_inr"] = parsed["total_price_inr"] or last_number(text)
        if not parsed["items"] and parsed["total_price_inr"] and state.mode == BOTH:
            state.mode, state.back_to_both = MONEY, True  # for this entry only
            state.notice = "I found a price but no food, so this will only go in your expense log."
        if parsed["items"] or state.mode == MONEY:
            start_draft(text, parsed)
            return
        state.notice = "I didn't find any food in that. Try something like: 2 samosa and 1 chai, 40 rupees"
    state.typed = text


def usual_meal():
    hour = datetime.now(IST).hour
    return "Breakfast" if 4 <= hour < 11 else "Lunch" if 11 <= hour < 16 else "Snack" if 16 <= hour < 19 else "Dinner"


def start_draft(text, parsed):
    state.draft = {"text": text, "items": [], "price_suggested": False}
    state.price = float(parsed["total_price_inr"]) or None
    state.spent_on = re.sub(r"\W*(rs\.?|₹)?\s*\d[\d,.]*\s*(rs\.?|rupees|rupaye|रुपये)?\W*$", "", text, flags=re.I) or text
    state.meal = usual_meal()
    for item in parsed["items"]:
        add_item(item)
    suggest_price()


# ---- Editing the draft. Each field lives in session state as "<field>-<item id>". ----

def add_item(item=None):
    item = item or {"name": "", "food": None, "options": [], "quantity": None, "unit": "piece"}
    key = uuid.uuid4().hex
    options = [food.label_of(f) for f in item["options"]]
    state.draft["items"].append({
        "key": key, "name": item["name"], "unit": item["unit"], "options": options, "open": not options and not item["food"],
        "guessed_quantity": not item["quantity"], "guessed_weight": False})
    state[f"food-{key}"] = food.label_of(item["food"]) if item["food"] else None
    state[f"quantity-{key}"] = float(item["quantity"] or 1)
    state[f"unit-{key}"] = item["unit"]
    update_weight(key)


def draft_item(key):
    return next(i for i in state.draft["items"] if i["key"] == key)


def remove_item(key):
    state.draft["items"] = [i for i in state.draft["items"] if i["key"] != key]
    suggest_price()


def matched(key):
    """The database food picked for this item, or None if it's a name the user typed."""
    return food.by_label().get(state[f"food-{key}"])


def update_weight(key):
    """The food, quantity or unit changed: work out the weight, then the nutrition."""
    quantity = state[f"quantity-{key}"]
    each, known = food.unit_weight(matched(key), state[f"unit-{key}"])
    state[f"grams-{key}"] = round(quantity * each, 1) if quantity else None
    draft_item(key)["guessed_weight"] = not known
    update_nutrition(key)


def update_nutrition(key):
    values = food.nutrition(matched(key), state[f"grams-{key}"])
    for field in MACROS:
        state[f"{field}-{key}"] = values[field]
    state[f"edited-{key}"] = False
    suggest_price()


def quantity_edited(key):
    draft_item(key)["guessed_quantity"] = False
    update_weight(key)


def same_weight(grams, unit, each):
    """The quantity that keeps the weight when the user switches between grams and portions."""
    return grams if unit == "gram" else max(round(grams / each * 2) / 2, 0.5)


def unit_edited(key):
    item, unit, grams = draft_item(key), state[f"unit-{key}"], state[f"grams-{key}"]
    if grams and "gram" in (unit, item["unit"]):
        state[f"quantity-{key}"] = same_weight(grams, unit, food.unit_weight(matched(key), unit)[0])
    item["unit"] = unit
    update_weight(key)


def weight_edited(key):
    draft_item(key).update(guessed_quantity=False, guessed_weight=False)
    update_nutrition(key)


def set_quick_amount(key):
    if state[f"quick-{key}"]:
        state[f"quantity-{key}"] = QUICK_AMOUNTS[state[f"quick-{key}"]]
        quantity_edited(key)


def pick_closest(key):
    if state[f"closest-{key}"] == NONE_OF_THESE:
        draft_item(key).update(options=[], open=True)
    else:
        state[f"food-{key}"] = state[f"closest-{key}"]
        update_weight(key)


def mark_edited(key):
    state[f"edited-{key}"] = True


def suggest_price():
    """Fill in usual pack prices, but only when nobody has given a price."""
    draft = state.draft
    if state.price is not None and not draft["price_suggested"]:
        return
    prices = [food.pack_price(matched(i["key"]), state[f"quantity-{i['key']}"], state[f"unit-{i['key']}"])
              if state[f"quantity-{i['key']}"] else None for i in draft["items"]]
    draft["price_suggested"] = bool(prices) and None not in prices
    state.price = float(sum(prices)) if draft["price_suggested"] else None


def price_edited():
    state.draft["price_suggested"] = False


def amount(quantity, unit):
    """2, "piece" -> "2 pieces"; 100, "gram" -> "100 g"."""
    if unit == "gram":
        return f"{quantity:g} g"
    return f"{quantity:g} {unit}{'s' if quantity > 1 else ''}"


def amount_and_weight(quantity, unit, grams, estimated):
    if not grams or unit == "gram":
        return amount(quantity, unit)
    return f"{amount(quantity, unit)} · {'about ' if estimated else ''}{grams:.0f} g"


def unit_labels(units, weigh):
    """What each unit weighs for this food, such as "piece (90 g)"."""
    labels = {}
    for unit in units:
        grams, known = weigh(unit)
        labels[unit] = "g" if unit == "gram" else f"{unit} ({'' if known else 'about '}{grams:.0f} g)"
    return labels


def item_name(item):
    return state[f"food-{item['key']}"] or item["name"]


def item_row(item):
    """One row for storage, exactly as it stands on the screen."""
    key, match = item["key"], matched(item["key"])
    row = {field: state[f"{field}-{key}"] for field in ("quantity", "unit", "grams", *MACROS)}
    known = match and row["kcal"] is not None
    row.update(name=match["name"] if match else item_name(item), meal=state.meal,
               estimated=int(item["guessed_quantity"] or item["guessed_weight"]),
               source="Entered by you" if state[f"edited-{key}"] else match["source"] if known else None,
               confidence=match["confidence"] if known and not state[f"edited-{key}"] else None)
    return row


def missing_details():
    """What the user still has to fill in, in words."""
    missing = []
    if state.mode != MONEY:
        for item in state.draft["items"]:
            if not item_name(item):
                missing.append("the name of the food you added")
            elif not state[f"quantity-{item['key']}"]:
                missing.append(f"how much {item['name'] or item_name(item)} you had")
        if not state.draft["items"]:
            missing.append("at least one food")
    if state.mode != CALORIES and state.price is None:
        missing.append("what you paid (0 if it was free)")
    return missing


def keep_draft():
    """Streamlit forgets fields that aren't on the screen, so hold on to them while a saved food is open."""
    fields = ["price", "meal", "spent_on"]
    for item in state.draft["items"]:
        fields += [f"{f}-{item['key']}" for f in ("food", "quantity", "unit", "grams", *MACROS)]
    for field in fields:
        state[field] = state[field]


def close_draft(text=""):
    del state["draft"]
    state.typed = text
    if state.pop("back_to_both", False):
        state.mode = BOTH


# ---- The screens ----

def show_notice():
    if "notice" in state:
        st.warning(state.pop("notice"), icon=":material/info:")


def mode_picker():
    st.segmented_control("What to log", list(KINDS), key="mode", required=True)


def show_composer():
    with st.container(border=True):
        show_notice()
        with st.form("typed_form", border=False):
            text_column, button_column = st.columns([4, 1], vertical_alignment="bottom")
            typed = text_column.text_input("What did you eat, and what did it cost?", key="typed",
                                           placeholder="2 samosa and 1 chai, 40 rs")
            sent = button_column.form_submit_button("Add", type="primary", icon=":material/add:",
                                                    width="stretch")
        with st.container(horizontal=True, gap="xsmall"):
            for example in EXAMPLES:
                st.button(example, size="small", on_click=state.update, args=({"typed": example},))

        clip = st.audio_input("Or say it (up to 30 seconds)")
        language = st.selectbox("Speaking in", list(LANGUAGES))
        use_clip = clip and st.button("Use this recording", type="primary", icon=":material/check:",
                                      width="stretch")
        mode_picker()
    if sent and typed.strip():
        state.pending = typed.strip()
        st.rerun()
    if use_clip:
        try:
            with st.spinner("Listening…"):
                heard = ai.transcribe(clip.getvalue(), LANGUAGES[language]).strip()
        except Exception as error:
            print("transcribe failed:", repr(error))
            st.error("Couldn't hear that. Please record again, or type it.")
        else:
            if heard:
                state.pending = heard
                st.rerun()
            st.warning("The recording was silent. Please try again.")


def show_item(item):
    """One food: a summary, a question if we're unsure, and every detail behind "Edit details"."""
    key = item["key"]
    match, quantity, kcal = matched(key), state[f"quantity-{key}"], state[f"kcal-{key}"]
    unit = state[f"unit-{key}"]
    estimated = item["guessed_quantity"] or item["guessed_weight"]
    with st.container(border=True):
        with st.container(horizontal=True, vertical_alignment="center", horizontal_alignment="distribute"):
            st.markdown(f"#### {(item['name'] or 'New food').capitalize()}", width="content")
            st.button("Remove", key=f"remove-{key}", type="tertiary", icon=":material/close:",
                      on_click=remove_item, args=(key,))
        if kcal is not None:
            macros = [f"{state[f'{f}-{key}']:g} g {name}" for f, name in
                      (("protein_g", "protein"), ("carbs_g", "carbs"), ("fat_g", "fat"))
                      if state[f"{f}-{key}"] is not None]
            st.markdown(" · ".join([f"**{kcal:.0f} kcal**", *macros]))
        if quantity:
            shown = amount_and_weight(quantity, unit, state[f"grams-{key}"], item["guessed_weight"])
            counted = f" · counted as {item_name(item)}" if match and match["name"].lower() != item["name"].lower() else ""
            st.caption(f"{shown}{counted}{' :orange-badge[Estimate]' if estimated else ''}")

        if not state[f"food-{key}"] and item["options"]:
            st.pills("Which is closest?", [*item["options"][:4], NONE_OF_THESE], key=f"closest-{key}", wrap=True,
                     on_change=pick_closest, args=(key,))
        elif not match and kcal is None:
            st.caption("This isn't in the food list. Pick a similar food below, or enter the calories yourself.")
        if item["guessed_quantity"]:
            st.pills(f"You didn't say how much, so I assumed {amount(1, unit)}. Change it?",
                     list(QUICK_AMOUNTS), key=f"quick-{key}", on_change=set_quick_amount, args=(key,))

        with st.expander("Edit details", icon=":material/tune:", expanded=item["open"]):
            others = [label for label in food.by_label() if label not in item["options"]]
            st.selectbox("Food", [*item["options"], *others], key=f"food-{key}", index=None,
                         placeholder="Pick a food, or type a name", accept_new_options=True,
                         on_change=update_weight, args=(key,))
            units = list(dict.fromkeys([*food.units_for(match), unit]))
            labels = unit_labels(units, lambda u: food.unit_weight(match, u))
            with st.grid(3, min_column_width=80, gap="small"):
                st.number_input("Quantity", min_value=0.0, step=1.0, format="%g", key=f"quantity-{key}",
                                on_change=quantity_edited, args=(key,))
                st.selectbox("Unit", units, key=f"unit-{key}",
                             format_func=labels.get, on_change=unit_edited, args=(key,))
                st.number_input("Weight (g)", min_value=0.0, step=10.0, format="%g", key=f"grams-{key}",
                                on_change=weight_edited, args=(key,))
            with st.grid(4, min_column_width=110, gap="small"):
                for field, label in MACROS.items():
                    st.number_input(label, min_value=0.0, step=1.0, format="%g", key=f"{field}-{key}",
                                    placeholder="Not known", on_change=mark_edited, args=(key,))
            if item["guessed_weight"]:
                st.caption("The weight is a typical one. If you know the real weight, enter it above.")
            if state[f"edited-{key}"]:
                st.caption("Using your numbers.")
            elif match and kcal is not None:
                st.caption(f"Estimate from {match['source']}, {match['confidence']} confidence.")


def show_draft():
    draft = state.draft
    st.subheader("Check your entry")
    show_notice()
    st.caption(f"“{draft['text']}”")
    mode_picker()
    if state.mode != MONEY:
        for item in draft["items"]:
            show_item(item)
        st.button("Add another food", icon=":material/add:", on_click=add_item)
    with st.container(border=True):
        if state.mode == MONEY:
            st.text_input("What was it for?", key="spent_on")
        else:
            st.segmented_control("Meal", MEALS, key="meal", required=True)
        if state.mode != CALORIES:
            st.number_input("Total paid (₹)", min_value=0.0, step=5.0, format="%g", key="price",
                            placeholder="How much did it cost?", icon=":material/currency_rupee:",
                            on_change=price_edited)
            if draft["price_suggested"]:
                st.caption("This is the usual pack price. Change it if you paid something else.")
            elif state.price is None:
                st.caption("Enter 0 if it was free." if state.mode == MONEY else
                           "You didn't mention a price. Enter it, or choose “Only calories” above.")
        save = st.button("Save entry", type="primary", icon=":material/check:", width="stretch")
        with st.container(horizontal=True, horizontal_alignment="center"):
            st.button("Edit the text", type="tertiary", on_click=close_draft, args=(draft["text"],))
            st.button("Discard", type="tertiary", on_click=close_draft)
    if save:
        missing = missing_details()
        if missing:
            st.error("Before saving, add " + ", and ".join(missing) + ".")
            return
        try:
            storage.save_entry(
                visitor, state.spent_on.strip() or draft["text"] if state.mode == MONEY else draft["text"],
                0 if state.mode == CALORIES else state.price,
                [] if state.mode == MONEY else [item_row(i) for i in draft["items"]], KINDS[state.mode])
        except Exception as error:
            print("save failed:", repr(error))
            st.error("Couldn't save. Your entry is still here, so try again.")
        else:
            state.saved = {BOTH: "Saved to both logs", CALORIES: "Saved to your calorie log",
                           MONEY: "Saved to your expense log"}[state.mode]
            state.finished = True
            st.rerun()


# ---- One saved food or expense, opened from the logs ----

def open_food(entry_id, item):
    match = food.named(item["name"], item["source"]) if item["source"] else None
    state.opened = {"entry": entry_id, "item": item, "match": match, "unit": item["unit"], "own_numbers": match is None}
    state.d_quantity, state.d_unit = item["quantity"], item["unit"]
    state.d_meal = item["meal"]
    for field in MACROS:
        state[f"d_{field}"] = item[field]


def opened_weight(unit):
    """(grams in one unit, True if known), keeping the weight this food was saved with."""
    item = state.opened["item"]
    if unit == item["unit"] and item["grams"] and item["quantity"]:
        each = item["grams"] / item["quantity"]
        usual, known = food.unit_weight(state.opened["match"], unit)
        return each, not item["estimated"] or (known and abs(each - usual) < 0.1)
    return food.unit_weight(state.opened["match"], unit)


def opened_grams():
    return round((state.d_quantity or 0) * opened_weight(state.d_unit)[0], 1)


def opened_unit_changed():
    before, unit = state.opened["unit"], state.d_unit
    if state.d_quantity and "gram" in (unit, before):
        grams = round(state.d_quantity * opened_weight(before)[0], 1)
        state.d_quantity = same_weight(grams, unit, opened_weight(unit)[0])
    state.opened["unit"] = unit
    opened_amount_changed()


def opened_amount_changed():
    """Recalculate from the database, or scale the user's own numbers."""
    item, match = state.opened["item"], state.opened["match"]
    if match and not state.opened["own_numbers"]:
        values = food.nutrition(match, opened_grams())
    else:
        saved = item["grams"] or item["quantity"] * opened_weight(item["unit"])[0]
        values = {f: None if item[f] is None else round(item[f] * opened_grams() / saved, 1) for f in MACROS}
    for field in MACROS:
        state[f"d_{field}"] = values[field]


def own_numbers():
    state.opened["own_numbers"] = True


def close_opened(message=None):
    del state["opened"]
    if message:
        state.saved = message


def save_opened_food():
    item = state.opened["item"]
    if not state.d_quantity:
        state.notice = "Enter an amount above 0, or delete the food."
        return
    changed = (state.d_quantity, state.d_unit) != (item["quantity"], item["unit"])
    own = state.opened["own_numbers"] and any(state[f"d_{f}"] is not None for f in MACROS)
    storage.update_item(visitor, item["id"], {
        **item, "quantity": state.d_quantity, "unit": state.d_unit, "grams": opened_grams() or None,
        **{f: state[f"d_{f}"] for f in MACROS}, "meal": state.d_meal,
        "estimated": int(not opened_weight(state.d_unit)[1]) if changed else item["estimated"],
        "source": "Entered by you" if own else item["source"],
        "confidence": None if own else item["confidence"]})
    close_opened("Changes saved")


def delete_and_close(delete, message, *ids):
    delete(visitor, *ids)
    close_opened(message)


def nutrition_table(values, title):
    """Only what the source gives: a missing value is left out, never shown as 0."""
    rows = [(label, f"{values[field]:,.0f} {unit}" if unit != "g" else f"{values[field]:g} g")
            for label, field, unit in NUTRITION_ROWS if values.get(field) is not None]
    if not rows:
        return
    st.markdown(f"#### Nutrition for {title}")
    with st.container(border=True, gap="xsmall"):
        for label, value in rows:
            with st.container(horizontal=True, horizontal_alignment="distribute", wrap=False):
                st.markdown(label, width="content")
                st.markdown(f"**{value}**" if label.startswith("**") else value, width="content")
    if len(rows) < len(NUTRITION_ROWS):
        st.caption("Our source doesn't list the other values for this food.")


def show_food_detail():
    opened = state.opened
    item, match = opened["item"], opened["match"]
    entry = storage.get_entry(visitor, opened["entry"])
    st.button("Back", type="tertiary", icon=":material/arrow_back:", on_click=close_opened)
    st.subheader(item["name"])
    show_notice()
    units = list(dict.fromkeys([*food.units_for(match), item["unit"], state.d_unit]))
    labels = unit_labels(units, opened_weight)

    with st.container(border=True):
        with st.grid(2, min_column_width=130, gap="small"):
            st.number_input("Amount", min_value=0.0, step=1.0, format="%g", key="d_quantity",
                            on_change=opened_amount_changed)
            st.selectbox("Portion", units, key="d_unit", format_func=labels.get,
                         on_change=opened_unit_changed)
        st.segmented_control("Meal", MEALS, key="d_meal")
        with st.grid(2, min_column_width=130, gap="small"):
            with st.popover("Delete", icon=":material/delete:", width="stretch"):
                paid = entry and entry["kind"] == "both" and entry["total_price_inr"]
                st.button("Delete this food", width="stretch", on_click=delete_and_close,
                          args=(storage.delete_item, "Food deleted", opened["entry"], item["id"]))
                if paid:
                    st.caption(f"The ₹{entry['total_price_inr']:g} stays in your expense log.")
                if entry and (paid or len(entry["items"]) > 1):
                    st.button("Delete the whole entry", width="stretch", on_click=delete_and_close,
                              args=(storage.delete_entry, "Entry deleted", opened["entry"]))
            st.button("Save", type="primary", icon=":material/check:", width="stretch",
                      on_click=save_opened_food)

    with st.grid(4, min_column_width=130, gap="small"):
        for field, name in (("kcal", "Calories"), ("fat_g", "Fat"), ("carbs_g", "Carbs"), ("protein_g", "Protein")):
            value = state[f"d_{field}"]
            st.metric(name, "Not known" if value is None else f"{value:.0f}" if field == "kcal" else f"{value:g} g",
                      border=True)
    values = {field: state[f"d_{field}"] for field in MACROS}
    if match and not opened["own_numbers"]:
        values = {**food.nutrition(match, opened_grams()), **values}
    if state.d_quantity:
        nutrition_table(values, amount(state.d_quantity, state.d_unit))
    with st.expander("Use your own numbers", icon=":material/tune:"):
        with st.grid(4, min_column_width=110, gap="small"):
            for field, name in MACROS.items():
                st.number_input(name, min_value=0.0, step=1.0, format="%g", key=f"d_{field}",
                                placeholder="Not known", on_change=own_numbers)
    if match:
        st.caption(f"Estimate from {match['source']}, {match['confidence']} confidence.")


def open_expense(entry):
    state.opened = {"entry": entry["id"], "item": None}
    state.d_price, state.d_text = entry["total_price_inr"], entry["raw_text"]


def save_opened_expense(entry):
    if state.d_price is None:
        state.notice = "Enter what you paid, or 0 if it was free."
        return
    storage.update_expense(visitor, entry["id"], (state.get("d_text") or "").strip() or entry["raw_text"], state.d_price)
    close_opened("Changes saved")


def show_expense_detail():
    entry = storage.get_entry(visitor, state.opened["entry"])
    st.button("Back", type="tertiary", icon=":material/arrow_back:", on_click=close_opened)
    if entry is None:
        st.warning("This entry was deleted.")
        return
    st.subheader(expense_title(entry))
    show_notice()
    with st.container(border=True):
        if not entry["items"]:
            st.text_input("What was it for?", key="d_text")
        else:
            st.caption(f"“{entry['raw_text']}”")
        st.number_input("Total paid (₹)", min_value=0.0, step=5.0, format="%g", key="d_price",
                        icon=":material/currency_rupee:")
        with st.grid(2, min_column_width=130, gap="small"):
            with st.popover("Delete", icon=":material/delete:", width="stretch"):
                st.button("Delete this expense", width="stretch", on_click=delete_and_close,
                          args=(storage.delete_expense, "Expense deleted", entry["id"]))
                if entry["items"]:
                    st.caption("The food stays in your calorie log.")
                    st.button("Delete the whole entry", width="stretch", on_click=delete_and_close,
                              args=(storage.delete_entry, "Entry deleted", entry["id"]))
            st.button("Save", type="primary", icon=":material/check:", width="stretch",
                      on_click=save_opened_expense, args=(entry,))


# ---- Today's logs ----

def expense_title(entry):
    return ", ".join(i["name"] for i in entry["items"]) or entry["raw_text"]


def log_line(title, detail, value, key, on_click, args):
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center",
                      wrap=False):
        with st.container(gap=None):
            st.button(f"**{title}**", key=key, type="tertiary", icon=":material/chevron_right:",
                      icon_position="right", on_click=on_click, args=args)
            st.caption(detail)
        st.markdown(f"**{value}**", width="content")


def show_today():
    now = datetime.now(IST)
    entries = storage.entries_since(visitor, datetime.combine(now.date(), time.min, IST))
    items = [i for e in entries for i in e["items"]]
    expenses = [e for e in entries if e["kind"] != "calories"]

    st.subheader("Today")
    st.caption(f"{now:%A}, {now.day} {now:%B}")
    with st.grid(3, min_column_width=96, gap="small"):
        st.metric("Calories", f"{sum(i['kcal'] or 0 for i in items):,.0f}", border=True)
        st.metric("Protein", f"{sum(i['protein_g'] or 0 for i in items):.0f} g", border=True)
        st.metric("Spent", f"₹{sum(e['total_price_inr'] for e in expenses):,.0f}", border=True)
    unknown = sum(i["kcal"] is None for i in items)
    if unknown:
        st.caption(f"{unknown} food{'s have' if unknown > 1 else ' has'} no calories yet, "
                   "so the real total is higher.")

    calorie_log, expense_log = st.tabs([":material/restaurant: Calorie log",
                                        ":material/payments: Expense log"])
    if not items:
        calorie_log.caption("Nothing yet today. Foods you log will show up here.")
    if not expenses:
        expense_log.caption("Nothing yet today. What you spend will show up here.")
    for entry in entries:
        at = f"{datetime.fromisoformat(entry['created_at']).astimezone(IST):%I:%M %p}".lstrip("0")
        with calorie_log:
            for i in entry["items"]:
                shown = amount_and_weight(i["quantity"], i["unit"], i["grams"], i["estimated"])
                log_line(i["name"], " · ".join(filter(None, [shown, i["meal"], at])),
                         "no calories" if i["kcal"] is None else f"{i['kcal']:.0f} kcal",
                         f"open-food-{i['id']}", open_food, (entry["id"], i))
        if entry["kind"] != "calories":
            with expense_log:
                log_line(expense_title(entry), at, f"₹{entry['total_price_inr']:g}",
                         f"open-expense-{entry['id']}", open_expense, (entry,))


visitor = visitor_id()
if state.pop("finished", False):
    close_draft()
st.title("Food + expense tracker")
if "saved" in state:
    st.toast(state.pop("saved"), icon=":material/check_circle:")
if "pending" in state:
    with st.spinner("Reading your entry…"):
        read_entry(state.pop("pending"))
if "opened" in state:
    if "draft" in state:
        keep_draft()
    show_food_detail() if state.opened["item"] else show_expense_detail()
    st.stop()
if "draft" in state:
    show_draft()
else:
    show_composer()
show_today()
st.caption("Nutrition values are estimates. Data: [Katori](https://getkatori.com/data) "
           "and [Indian Packaged Foods](https://data.mendeley.com/datasets/rhswn9z9xr/1), both CC BY 4.0, "
           "[INDB](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-), "
           "[USDA](https://fdc.nal.usda.gov), [IFCT 2017](https://www.nin.res.in) "
           "and [Open Food Facts](https://world.openfoodfacts.org) (ODbL).")
