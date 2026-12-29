import re
import uuid
from collections import Counter
from datetime import datetime, time, timedelta
from html import escape
from pathlib import Path
from zoneinfo import ZoneInfo

import streamlit as st

import ai
import browser
import food
import replies
import storage

IST = ZoneInfo("Asia/Kolkata")
LANGUAGES = {"Detect for me": "unknown", "Hindi": "hi-IN", "English": "en-IN",
             "Marathi": "mr-IN", "Gujarati": "gu-IN", "Bengali": "bn-IN", "Punjabi": "pa-IN",
             "Tamil": "ta-IN", "Telugu": "te-IN", "Kannada": "kn-IN", "Malayalam": "ml-IN",
             "Odia": "od-IN"}
EXAMPLES = ["Do samose aur ek chai, 40 rupaye", "200g paneer, 90 rs", "Auto to college, 60 rs"]
NONE_OF_THESE = "None of these"
QUICK_AMOUNTS = {"½": 0.5, "1": 1.0, "2": 2.0, "3": 3.0}
MACROS = {"kcal": "Calories (kcal)", "protein_g": "Protein (g)",
          "carbs_g": "Carbs (g)", "fat_g": "Fat (g)"}
# Label, field, unit, and whether it's a main row or part of the one above it
NUTRITION_ROWS = [("Fat", "fat_g", "g", "main"), ("Saturated fat", "sat_fat_g", "g", "sub"),
                  ("Monounsaturated fat", "mono_fat_g", "g", "sub"),
                  ("Polyunsaturated fat", "poly_fat_g", "g", "sub"), ("Trans fat", "trans_fat_g", "g", "sub"),
                  ("Carbohydrates", "carbs_g", "g", "main"), ("Sugar", "sugar_g", "g", "sub"),
                  ("Fibre", "fibre_g", "g", "sub"), ("Protein", "protein_g", "g", "main"),
                  ("Sodium", "sodium_mg", "mg", ""), ("Cholesterol", "cholesterol_mg", "mg", ""),
                  ("Potassium", "potassium_mg", "mg", "")]
BOTH, CALORIES, MONEY = "Both", "Only calories", "Only money"
KINDS = {BOTH: "both", CALORIES: "calories", MONEY: "money"}
MEALS = ["Breakfast", "Lunch", "Snack", "Dinner"]
PAGES = ["AI", "Money", "Food"]
MACRO_COLOURS = {"Protein": "#23a65b", "Carbs": "#5b86d6", "Fat": "#ee6426"}
# Spending categories, with what each one covers. Sarvam reads the descriptions.
CATEGORIES = {"Food": "Food and drink", "Travel": "Travel: auto, cab, bus, metro, train, petrol, parking",
              "Shopping": "Shopping: clothes, gadgets, books, stationery, household things",
              "Bills": "Bills: rent, phone recharge, electricity, internet, fees, subscriptions",
              "Fun": "Fun: movies, games, events, trips, parties",
              "Health": "Health: medicine, doctor, gym, haircut, personal care",
              "Other": "Anything else, or not clear"}
PERIODS = {"Last 7 days": 7, "Last 30 days": 30, "All time": None}
MOST_SHORTCUTS = 12

st.set_page_config(page_title="Food + expense tracker", page_icon=":material/restaurant:", layout="wide")
st.html(Path(__file__).with_name("style.css"))
state = st.session_state
state.mode = state.get("mode") or BOTH  # what to log; set again on each run so it isn't forgotten
state.speak_replies = state.get("speak_replies", True)
state.speaking = state.get("speaking") or "Detect for me"


def visitor_id():
    """A random ID kept in the page address, so a refresh keeps your entries."""
    try:
        return str(uuid.UUID(st.query_params.get("v", "")))
    except ValueError:
        state.new_visitor = True
        st.query_params["v"] = str(uuid.uuid4())
        return st.query_params["v"]


def sync_browser_copy():
    """Bring back entries the server lost, then keep the browser's copy up to date."""
    if state.get("copy_checked"):
        browser.write(visitor, storage.copy_data(visitor))
        return
    found = browser.read(visitor, state.get("new_visitor", False))
    if found is None:
        return  # the browser answers a moment later, and that runs the page again
    state.copy_checked = True
    try:
        owner = str(uuid.UUID(found["visitor"]))
        if found["entries"] and not storage.has_data(owner):
            storage.restore_data(owner, found["entries"])
    except Exception as error:
        print("restore failed:", repr(error))
    else:
        st.query_params["v"] = owner
    st.rerun()


# ---- Spoken replies, for entries that were spoken ----

def say(text):
    """Speak this once the screen is ready."""
    state.pop("voice", None)
    if state.get("language") and state.speak_replies:
        state.to_say = text


def play_reply(slot):
    """Show the spoken reply in its place. Bulbul takes a few seconds, so this runs last."""
    if "to_say" in state:
        text = state.pop("to_say")
        try:
            state.voice = {"text": text, "audio": ai.speak(text, state.language)}
        except Exception as error:
            print("speak failed:", repr(error))
    if "voice" in state:
        with slot.container():
            st.audio(state.voice["audio"], format="audio/mp3", autoplay=True)
            st.caption(state.voice["text"])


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
    state.pop("voice", None)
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
            state.category = "Food" if parsed["items"] else guess_category(text)
            if state.get("language"):
                kcal = 0 if state.mode == MONEY else sum(state[f"kcal-{i['key']}"] or 0 for i in state.draft["items"])
                say(replies.check_entry(state.language, text, kcal, state.mode != CALORIES and state.price is None))
            return
        state.notice = "I didn't find any food in that. Try something like: 2 samosa and 1 chai, 40 rupees"
    state.typed = text


def guess_category(text):
    try:
        return ai.category(text, CATEGORIES)
    except Exception as error:
        print("category failed:", repr(error))
        return "Other"


def usual_meal():
    hour = datetime.now(IST).hour
    return "Breakfast" if 4 <= hour < 11 else "Lunch" if 11 <= hour < 16 else "Snack" if 16 <= hour < 19 else "Dinner"


def start_draft(text, parsed):
    state.draft = {"text": text, "items": [], "price_suggested": False}
    state.price = float(parsed["total_price_inr"]) or None
    state.spent_on = re.sub(r"\W*(rs\.?|₹)?\s*\d[\d,.]*\s*(rs\.?|rupees|rupaye|रुपये)?\W*$", "", text, flags=re.I) or text
    state.meal = state.pop("add_meal", None) or usual_meal()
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
    """Streamlit forgets fields that aren't on the screen, so hold on to them while something else is open."""
    fields = ["price", "meal", "spent_on", "category"]
    for item in state.draft["items"]:
        fields += [f"{f}-{item['key']}" for f in ("food", "quantity", "unit", "grams", *MACROS)]
    for field in fields:
        state[field] = state[field]


def close_draft(text=""):
    del state["draft"]
    state.pop("voice", None)
    state.typed = text
    if state.pop("back_to_both", False):
        state.mode = BOTH


# ---- The screens ----

def totals_strip(cells):
    """One outlined box with the main numbers. cells: [(label, value, note)]"""
    boxes = ""
    for label, value, note in cells:
        dot = f'<i style="background: {MACRO_COLOURS[label]}"></i>' if label in MACRO_COLOURS else ""
        boxes += f"<div><dt>{dot}{label}</dt><dd>{value}</dd><dd>{note}</dd></div>"
    st.html(f'<dl class="totals">{boxes}</dl>')


def count(number, thing):
    return f"{number} {thing}{'' if number == 1 else 's'}"


def panel_heading(title, note):
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
        st.subheader(title, anchor=False)
        st.caption(note, width="content")


def page_heading(title, button, icon, on_click, args=()):
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
        st.title(title, anchor=False)
        st.button(button, type="primary", icon=icon, key="go-heading", on_click=on_click, args=args)


def show_notice():
    if "notice" in state:
        st.warning(state.pop("notice"), icon=":material/info:")


def mode_picker():
    st.segmented_control("What to log", list(KINDS), key="mode", required=True)


def show_composer():
    meal = state.get("add_meal")
    show_notice()
    with st.container(key="panel-composer"):
        st.header(f"What did you have for {meal.lower()}?" if meal else "What did you eat or buy?", anchor=False)
        sent = st.chat_input("2 samosa and 1 chai, 40 rs", key="typed", accept_audio=True, submit_mode="disable")
        with st.container(horizontal=True, gap="xsmall", vertical_alignment="center"):
            with st.popover(composer_settings(), icon=":material/tune:", size="small"):
                st.selectbox("Speaking in", list(LANGUAGES), key="speaking")
                mode_picker()
                st.toggle("Read spoken entries back to me", key="speak_replies")
            for example in EXAMPLES:
                st.button(example, size="small", on_click=state.update, args=({"typed": example},))
    if sent and sent.audio:
        hear(sent.audio)
    elif sent and sent.text.strip():
        state.pending, state.language = sent.text.strip(), None
        st.rerun()


def composer_settings():
    """The settings in use, so they can be seen without opening the menu."""
    language = "Any language" if LANGUAGES[state.speaking] == "unknown" else state.speaking
    return language if state.mode == BOTH else f"{language}, {state.mode.lower()}"


def hear(clip):
    try:
        with st.spinner("Listening…"):
            heard, spoken = ai.transcribe(clip.getvalue(), LANGUAGES[state.speaking])
    except Exception as error:
        print("transcribe failed:", repr(error))
        st.error("Couldn't hear that. Please record again, or type it.")
        return
    if heard.strip():
        state.pending = heard.strip()
        state.language = spoken if spoken in replies.REPLIES else "en-IN"
        st.rerun()
    st.warning("The recording was silent. Please try again.")


def show_item(item):
    """One food: a summary, a question if we're unsure, and every detail behind "Edit details"."""
    key = item["key"]
    match, quantity, kcal = matched(key), state[f"quantity-{key}"], state[f"kcal-{key}"]
    unit = state[f"unit-{key}"]
    estimated = item["guessed_quantity"] or item["guessed_weight"]
    with st.container(key=f"panel-item-{key}"):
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
    st.title("Check your entry", anchor=False)
    show_notice()
    with st.container(horizontal=True, horizontal_alignment="right"):
        with st.container(key="said", width="content"):
            st.markdown(draft["text"])
    slot = st.empty()
    mode_picker()
    if state.mode != MONEY:
        for item in draft["items"]:
            show_item(item)
        st.button("Add another food", icon=":material/add:", on_click=add_item)
    with st.container(key="panel-save"):
        if state.mode == MONEY:
            st.text_input("What was it for?", key="spent_on")
            st.selectbox("Category", list(CATEGORIES), key="category")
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
        save = st.button("Save entry", type="primary", icon=":material/check:", width="stretch",
                         key="go-save-entry")
        with st.container(horizontal=True, horizontal_alignment="center"):
            st.button("Edit the text", type="tertiary", on_click=close_draft, args=(draft["text"],))
            st.button("Discard", type="tertiary", on_click=close_draft)
    if save:
        missing = missing_details()
        if missing:
            st.error("Before saving, add " + ", and ".join(missing) + ".")
            return slot
        try:
            storage.save_entry(
                visitor, state.spent_on.strip() or draft["text"] if state.mode == MONEY else draft["text"],
                0 if state.mode == CALORIES else state.price,
                [] if state.mode == MONEY else [item_row(i) for i in draft["items"]], KINDS[state.mode],
                state.category if state.mode == MONEY else "Food")
        except Exception as error:
            print("save failed:", repr(error))
            st.error("Couldn't save. Your entry is still here, so try again.")
        else:
            state.saved = {BOTH: "Saved to both logs", CALORIES: "Saved to your calorie log",
                           MONEY: "Saved to your expense log"}[state.mode]
            state.finished = True
            state.say_totals = bool(state.get("language"))
            st.rerun()
    return slot


# ---- One saved food or expense, opened from the logs ----

def open_food(entry_id, item):
    state.pop("voice", None)  # or it would play again on the way back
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


def nutrition_label(values, serving):
    """Only what the source gives: a missing value is left out, never shown as 0."""
    known = [(label, f"{values[field]:,.0f} mg" if unit == "mg" else f"{values[field]:g} g", kind)
             for label, field, unit, kind in NUTRITION_ROWS if values.get(field) is not None]
    rows = "".join(f'<tr class="{kind}"><th scope="row">{label}</th><td>{value}</td></tr>'
                   for label, value, kind in known)
    kcal = values.get("kcal")
    if kcal is not None:
        rows = (f'<tr class="main"><th scope="row">Energy</th><td>{kcal * 4.184:,.0f} kJ</td></tr>'
                f'<tr class="sub"><th scope="row"></th><td>{kcal:,.0f} kcal</td></tr>{rows}')
    if not rows:
        return
    st.html(f"""<div class="label"><h2>Nutritional information</h2><table>
        <thead><tr class="serving"><th>Serving size</th><th>{escape(serving)}</th></tr>
        <tr class="per"><th></th><th>Per serving</th></tr></thead>
        <tbody>{rows}</tbody></table></div>""")
    if len(known) < len(NUTRITION_ROWS):
        st.caption("Our source doesn't list the other values for this food.")


def detail_header(title):
    with st.container(key="detail-header", gap="xsmall"):
        st.button("Back", type="tertiary", icon=":material/arrow_back:", on_click=close_opened)
        st.header(title, anchor=False)


def show_food_detail():
    opened = state.opened
    item, match = opened["item"], opened["match"]
    entry = storage.get_entry(visitor, opened["entry"])
    detail_header(item["name"])
    show_notice()
    units = list(dict.fromkeys([*food.units_for(match), item["unit"], state.d_unit]))
    labels = unit_labels(units, opened_weight)

    st.markdown("Edit in your food diary")
    with st.container(gap="small"):
        st.number_input("Amount", min_value=0.0, step=1.0, format="%g", key="d_quantity",
                        icon=":material/tag:", label_visibility="collapsed",
                        on_change=opened_amount_changed)
        st.selectbox("Portion", units, key="d_unit", format_func=labels.get,
                     icon=":material/format_list_bulleted:", label_visibility="collapsed",
                     on_change=opened_unit_changed)
        st.selectbox("Meal", MEALS, key="d_meal", index=None, placeholder="Which meal?",
                     icon=":material/event:", label_visibility="collapsed")
        with st.grid(2, min_column_width=130, gap="small"):
            with st.popover("Delete", icon=":material/delete:", width="stretch", key="delete-food"):
                paid = entry and entry["kind"] == "both" and entry["total_price_inr"]
                st.button("Delete this food", width="stretch", on_click=delete_and_close,
                          args=(storage.delete_item, "Food deleted", opened["entry"], item["id"]))
                if paid:
                    st.caption(f"The ₹{entry['total_price_inr']:g} stays in your expense log.")
                if entry and (paid or len(entry["items"]) > 1):
                    st.button("Delete the whole entry", width="stretch", on_click=delete_and_close,
                              args=(storage.delete_entry, "Entry deleted", opened["entry"]))
            st.button("Save", type="primary", icon=":material/check:", width="stretch",
                      key="go-save-food", on_click=save_opened_food)

    summary = []
    for field, name in (("kcal", "Calories"), ("protein_g", "Protein"), ("carbs_g", "Carbs"), ("fat_g", "Fat")):
        value = state[f"d_{field}"]
        summary.append((name, "Not known" if value is None else f"{value:.0f}" if field == "kcal" else f"{value:g} g", ""))
    totals_strip(summary)
    values = {field: state[f"d_{field}"] for field in MACROS}
    if match and not opened["own_numbers"]:
        values = {**food.nutrition(match, opened_grams()), **values}
    if state.d_quantity:
        nutrition_label(values, amount(state.d_quantity, state.d_unit))
    with st.expander("Use your own numbers", icon=":material/tune:"):
        with st.grid(4, min_column_width=110, gap="small"):
            for field, name in MACROS.items():
                st.number_input(name, min_value=0.0, step=1.0, format="%g", key=f"d_{field}",
                                placeholder="Not known", on_change=own_numbers)
    if match:
        st.caption(f"Estimate from {match['source']}, {match['confidence']} confidence.")


def open_expense(entry):
    state.pop("voice", None)  # or it would play again on the way back
    state.opened = {"entry": entry["id"], "item": None}
    state.d_price, state.d_text = entry["total_price_inr"], entry["raw_text"]
    state.d_category, state.d_date = category_of(entry), made_at(entry).date()


def save_opened_expense(entry):
    if state.d_price is None:
        state.notice = "Enter what you paid, or 0 if it was free."
        return
    made = made_at(entry)
    storage.update_expense(visitor, entry["id"], (state.get("d_text") or "").strip() or entry["raw_text"], state.d_price,
                           state.d_category, datetime.combine(state.d_date or made.date(), made.timetz()))
    close_opened("Changes saved")


def show_expense_detail():
    entry = storage.get_entry(visitor, state.opened["entry"])
    detail_header(expense_title(entry) if entry else "Expense")
    if entry is None:
        st.warning("This entry was deleted.")
        return
    show_notice()
    with st.container(border=True):
        if not entry["items"]:
            st.text_input("What was it for?", key="d_text")
        else:
            st.caption(f"“{entry['raw_text']}”")
        st.number_input("Total paid (₹)", min_value=0.0, step=5.0, format="%g", key="d_price",
                        icon=":material/currency_rupee:")
        with st.grid(2, min_column_width=130, gap="small"):
            st.selectbox("Category", list(CATEGORIES), key="d_category")
            st.date_input("Date", key="d_date", format="DD/MM/YYYY", max_value=ist_today())
        with st.grid(2, min_column_width=130, gap="small"):
            with st.popover("Delete", icon=":material/delete:", width="stretch", key="delete-expense"):
                st.button("Delete this expense", width="stretch", on_click=delete_and_close,
                          args=(storage.delete_expense, "Expense deleted", entry["id"]))
                if entry["items"]:
                    st.caption("The food stays in your calorie log.")
                    st.button("Delete the whole entry", width="stretch", on_click=delete_and_close,
                              args=(storage.delete_entry, "Entry deleted", entry["id"]))
            st.button("Save", type="primary", icon=":material/check:", width="stretch",
                      key="go-save-expense", on_click=save_opened_expense, args=(entry,))


# ---- What the pages share ----

def ist_today():
    """Today in India. The server's own date can be a day behind."""
    return datetime.now(IST).date()


def made_at(entry):
    return datetime.fromisoformat(entry["created_at"]).astimezone(IST)


def clock(moment):
    return f"{moment:%I:%M %p}".lstrip("0")


def day_name(day):
    ago = (ist_today() - day).days
    return {0: "Today", 1: "Yesterday"}.get(ago, f"{day:%a}, {day.day} {day:%b}")


def entries_from(day):
    return storage.entries_since(visitor, datetime.combine(day, time.min, IST))


def expense_title(entry):
    return ", ".join(i["name"] for i in entry["items"]) or entry["raw_text"]


def category_of(entry):
    """Entries saved before there were categories have none."""
    return entry["category"] if entry["category"] in CATEGORIES else "Food" if entry["items"] else "Other"


def spent(entries):
    return sum(e["total_price_inr"] for e in entries)


def rupees(value):
    return f"₹{value:,.0f}" if value == round(value) else f"₹{value:,.2f}"


def log_line(title, detail, value, key, on_click, args):
    """One row of a list. Tapping it opens the entry."""
    with st.container(horizontal=True, vertical_alignment="center", wrap=False, gap="small", key=f"row-{key}"):
        st.button(f"**{title}**  \n{detail}", key=key, type="tertiary", width="stretch", on_click=on_click, args=args)
        st.markdown(f"**{value}**", width="content")


def heading_with_total(title, total):
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False,
                      key=f"day-{title}"):
        st.markdown(f"**{title}**", width="content")
        st.markdown(total, width="content")


def quick_card(category, title, detail, key, on_click, args):
    """A card that logs something in one tap."""
    st.button(f"{category}  \n**{title}**  \n:green[{detail}]", key=f"card-{key}", width="stretch",
              on_click=on_click, args=args)


def added(entry_id, text):
    state.added = {"id": entry_id, "text": text}


def show_added():
    """What the last tap logged, with a way back."""
    if "added" in state:
        done = state.pop("added")
        with st.container(border=True, horizontal=True, horizontal_alignment="distribute",
                          vertical_alignment="center", wrap=False):
            st.markdown(f":material/check_circle: Added {done['text']}", width="content")
            st.button("Undo", size="small", on_click=undo, args=(done["id"],))


def undo(entry_id):
    storage.delete_entry(visitor, entry_id)
    state.saved = "Removed"


# ---- AI page: add something new, or something you often have ----

def common_entries():
    """The entries logged most often in the last 60 days. The same foods in the same amounts count as one."""
    counts, latest = Counter(), {}
    for entry in entries_from(ist_today() - timedelta(days=60)):  # newest first
        same = tuple(sorted((i["name"].lower(), i["quantity"], i["unit"]) for i in entry["items"]))
        same = (entry["kind"], same or entry["raw_text"].strip().lower())
        counts[same] += 1
        latest.setdefault(same, entry)
    return [latest[same] for same, _ in counts.most_common(6)]


def log_again(entry):
    items = [{**i, "meal": usual_meal()} for i in entry["items"]]
    added(storage.save_entry(visitor, entry["raw_text"], entry["total_price_inr"], items, entry["kind"],
                             category_of(entry)), expense_title(entry))


def show_common():
    common = common_entries()
    if not common:
        return
    with st.container(key="panel-common"):
        panel_heading("Commonly used", "Tap to log again")
        with st.grid(3, min_column_width=140, gap="xsmall"):
            for entry in common:
                detail = []
                if any(i["kcal"] is not None for i in entry["items"]):
                    detail.append(f"{sum(i['kcal'] or 0 for i in entry['items']):.0f} kcal")
                if entry["kind"] != "calories":
                    detail.append(rupees(entry["total_price_inr"]))
                quick_card(category_of(entry), expense_title(entry), ", ".join(detail) or "Add again",
                           f"again-{entry['id']}", log_again, (entry,))


def total_of(items, field):
    return sum(i[field] or 0 for i in items)


def macro_share(items, field):
    """How much of the calories came from this macro, such as "50% of calories"."""
    energy = {"protein_g": 4, "carbs_g": 4, "fat_g": 9}
    total = sum(total_of(items, f) * each for f, each in energy.items())
    return f"{total_of(items, field) * energy[field] / total:.0%} of calories" if total else ""


def show_today():
    week = entries_from(ist_today() - timedelta(days=6))
    entries = [e for e in week if made_at(e).date() == ist_today()]
    items = [i for e in entries for i in e["items"]]
    kcal, paid = total_of(items, "kcal"), [e for e in entries if e["kind"] != "calories"]
    slot = st.empty()
    totals_strip([("Calories today", f"{kcal:,.0f}", count(len(items), "food")),
                  ("Protein", f"{total_of(items, 'protein_g'):.0f} g", macro_share(items, "protein_g")),
                  ("Spent today", rupees(spent(entries)), count(len(paid), "purchase")),
                  ("Last 7 days", rupees(spent(week)), f"{rupees(round(spent(week) / 7))} a day")])
    if state.pop("say_totals", False):
        say(replies.day_totals(state.language, kcal, spent(entries)))
    return slot


def show_ai_page():
    if "pending" in state:
        with st.spinner("Reading your entry…"):
            read_entry(state.pop("pending"))
    if "draft" in state:
        with st.container(key="draft"):
            return show_draft()
    show_added()
    show_composer()
    show_common()
    return show_today()


# ---- Money page ----

def show_week(rows):
    """A bar for each of the last 7 days. rows: [(day, rupees)]"""
    most = max(value for _, value in rows)
    with st.container(key="panel-week"):
        panel_heading("Last 7 days", f"Most: {rupees(most)}")
        st.html('<ol class="week">' + "".join(
            f'<li><i><u style="height: {100 * value / most if most else 0:.0f}%"></u></i>'
            f'<b>{rupees(value)}</b>{day}</li>' for day, value in rows) + "</ol>")


def use_shortcut(shortcut):
    added(storage.save_entry(visitor, shortcut["name"], shortcut["price_inr"], [], "money", shortcut["category"]),
          f"{shortcut['name']}, {rupees(shortcut['price_inr'])}")


def show_shortcuts():
    shortcuts = storage.shortcuts(visitor)
    with st.container(key="panel-shortcuts"):
        with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
            st.subheader("Shortcuts", anchor=False)
            st.button("Edit" if shortcuts else "Add", type="tertiary", key="edit-shortcuts",
                      icon=":material/edit:" if shortcuts else ":material/add:", on_click=edit_shortcuts)
        if not shortcuts:
            st.caption("Add things you buy often, such as your bus fare, and log them in one tap.")
            return
        with st.grid(2, min_column_width=130, gap="xsmall"):
            for s in shortcuts:
                quick_card(s["category"], s["name"], rupees(s["price_inr"]), f"shortcut-{s['id']}", use_shortcut, (s,))


@st.dialog("Your shortcuts")
def edit_shortcuts():
    shortcuts = storage.shortcuts(visitor)
    for s in shortcuts:
        with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
            st.markdown(f"{s['name']}, {rupees(s['price_inr'])}", width="content")
            st.button("Remove", key=f"remove-shortcut-{s['id']}", type="tertiary", icon=":material/close:",
                      on_click=storage.delete_shortcut, args=(visitor, s["id"]))
    if len(shortcuts) >= MOST_SHORTCUTS:
        st.caption(f"You have {MOST_SHORTCUTS} shortcuts, the most there's room for. Remove one to add another.")
    else:
        with st.form("shortcut_form", border=False, clear_on_submit=True):
            name, price, category = purchase_fields("shortcut")
            if st.form_submit_button("Add shortcut", icon=":material/add:", width="stretch"):
                if name.strip() and price:
                    storage.add_shortcut(visitor, name.strip(), price, category)
                    st.rerun(scope="fragment")
                st.error("Enter a name and a price.")
    if st.button("Done", type="primary", width="stretch", key="go-done"):
        st.rerun()


def purchase_fields(key):
    with st.grid(3, min_column_width=130, gap="small"):
        return (st.text_input("What is it?", key=f"{key}-name", placeholder="Bus fare", max_chars=60),
                st.number_input("Price (₹)", min_value=0.0, step=5.0, format="%g", value=None, key=f"{key}-price"),
                st.selectbox("Category", list(CATEGORIES), index=1, key=f"{key}-category"))


@st.dialog("Add a purchase")
def add_purchase():
    with st.form("purchase_form", border=False):
        name, price, category = purchase_fields("purchase")
        day = st.date_input("Date", value=ist_today(), max_value=ist_today(), format="DD/MM/YYYY")
        if st.form_submit_button("Add purchase", type="primary", icon=":material/add:", width="stretch",
                                 key="go-purchase"):
            if name.strip() and price:
                made = datetime.combine(day or ist_today(), datetime.now(IST).timetz())
                added(storage.save_entry(visitor, name.strip(), price, [], "money", category, made),
                      f"{name.strip()}, {rupees(price)}")
                st.rerun()
            st.error("Enter what you bought and its price.")


def expense_line(entry, where, when):
    category = category_of(entry)
    log_line(expense_title(entry), f"{category} · {when}", rupees(entry["total_price_inr"]),
             f"{where}-expense-{entry['id']}", open_expense, (entry,))


def show_history(expenses, today):
    state.setdefault("history_period", "Last 30 days")
    with st.grid(2, min_column_width=130, gap="small"):
        period = PERIODS[st.selectbox("Period", list(PERIODS), key="history_period")]
        category = st.selectbox("Category", ["All", *CATEGORIES], key="history_category")
    found = [e for e in expenses if category in ("All", category_of(e))
             and (period is None or made_at(e).date() > today - timedelta(days=period))]
    if not found:
        st.caption("No purchases here.")
        return
    st.caption(f"{len(found)} purchase{'s' if len(found) > 1 else ''}, {rupees(spent(found))} in total")
    totals = Counter()
    for entry in found:
        totals[made_at(entry).date()] += entry["total_price_inr"]
    shown, day = state.get("history_shown", 20), None
    for entry in found[:shown]:
        if made_at(entry).date() != day:
            day = made_at(entry).date()
            heading_with_total(day_name(day), rupees(totals[day]))
        expense_line(entry, "history", clock(made_at(entry)))
    if len(found) > shown:
        st.button("Show more", on_click=state.update, args=({"history_shown": shown + 20},))


def show_categories(expenses):
    totals = Counter()
    for entry in expenses:
        totals[category_of(entry)] += entry["total_price_inr"]
    if not spent(expenses):
        return
    with st.container(key="panel-categories"):
        panel_heading("Where it went", f"{ist_today():%B}")
        st.html('<div class="shares">' + "".join(
            f'<div><span>{category}</span><b>{rupees(total)}</b>'
            f'<i><u style="width: {total / spent(expenses):.1%}"></u></i></div>'
            for category, total in totals.most_common() if total) + "</div>")


def show_money_page():
    today = ist_today()
    expenses = [e for e in storage.entries_since(visitor, datetime.min.replace(year=2000, tzinfo=IST))
                if e["kind"] != "calories"]
    month = [e for e in expenses if made_at(e).date() >= today.replace(day=1)]
    by_day = Counter()
    for entry in expenses:
        by_day[made_at(entry).date()] += entry["total_price_inr"]
    days = [today - timedelta(days=ago) for ago in range(6, -1, -1)]
    rows = [("Today" if day == today else f"{day:%a}", round(by_day[day])) for day in days]
    week = sum(value for _, value in rows)
    page_heading("Money", "Add purchase", ":material/add:", add_purchase)
    show_added()
    totals_strip([(f"{today:%B}", rupees(round(spent(month))), count(len(month), "purchase")),
                  ("Today", rupees(rows[-1][1]), count(sum(made_at(e).date() == today for e in month), "purchase")),
                  ("Last 7 days", rupees(week), f"Most on {max(rows, key=lambda row: row[1])[0]}" if week else ""),
                  ("A day, on average", rupees(round(week / 7)), "Last 7 days")])
    left, right = st.columns([3, 2], gap="small")
    with left:
        show_week(rows)
    with right:
        show_shortcuts()
    left, right = st.columns([3, 2], gap="small")
    with left, st.container(key="panel-purchases"):
        recent, history = st.tabs(["Recent purchases", "History"])
        with recent, st.container(gap=None):
            if not expenses:
                st.caption("Nothing yet. What you spend shows up here.")
            for entry in expenses[:6]:
                expense_line(entry, "recent", f"{day_name(made_at(entry).date())}, {clock(made_at(entry))}")
        with history, st.container(gap=None):
            show_history(expenses, today)
    with right:
        show_categories(month)


# ---- Food page ----

def move_day(days):
    state.food_day += timedelta(days=days)


def add_to_meal(meal=None):
    state.page = "AI"
    state.add_meal = meal


def show_food_page():
    today = ist_today()
    page_heading("Food", "Add food", ":material/add:", add_to_meal)
    state.setdefault("food_day", today)
    with st.container(horizontal=True, wrap=False, gap="xsmall", vertical_alignment="center", key="days"):
        st.button("", icon=":material/chevron_left:", help="Day before", key="day-before", on_click=move_day, args=(-1,))
        day = st.date_input("Day", max_value=today, format="DD/MM/YYYY", key="food_day", required=True,
                            label_visibility="collapsed")
        st.button("", icon=":material/chevron_right:", help="Day after", key="day-after", on_click=move_day, args=(1,),
                  disabled=day >= today)
    entries = [e for e in entries_from(day) if made_at(e).date() == day]
    foods = [(e, i) for e in entries for i in e["items"]]
    eaten = [i for _, i in foods]
    macros = {"Protein": "protein_g", "Carbs": "carbs_g", "Fat": "fat_g"}
    totals_strip([("Calories", f"{total_of(eaten, 'kcal'):,.0f}", count(len(eaten), "food")),
                  *((name, f"{total_of(eaten, f):.0f} g", macro_share(eaten, f)) for name, f in macros.items())])
    if any(total_of(eaten, f) for f in macros.values()):
        st.html('<div class="macros">' + "".join(
            f'<i style="background: {MACRO_COLOURS[name]}; flex: {total_of(eaten, f) * (9 if name == "Fat" else 4):.1f}"></i>'
            for name, f in macros.items()) + "</div>")
    unknown = sum(i["kcal"] is None for i in eaten)
    if unknown:
        st.caption(f"{count(unknown, 'food')} {'has' if unknown == 1 else 'have'} no calories yet, "
                   "so the real total is higher.")
    if not foods:
        st.caption("Nothing logged yet today." if day == today else "Nothing logged on this day.")
    left, right = st.columns(2, gap="small")
    for column, meals in ((left, MEALS[:2]), (right, [*MEALS[2:], None])):
        with column:
            for meal in meals:
                show_meal(meal, [(e, i) for e, i in reversed(foods) if i["meal"] == meal], day == today)


def show_meal(meal, eaten, can_add):
    if not eaten and (meal is None or not can_add):
        return
    with st.container(key=f"panel-meal-{meal}", gap="small"):
        if eaten:
            panel_heading(meal or "Other", f"{total_of([i for _, i in eaten], 'kcal'):,.0f} kcal")
        else:
            with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center",
                              wrap=False):
                st.subheader(meal, anchor=False)
                st.button("Add", type="tertiary", icon=":material/add:", key=f"add-{meal}", on_click=add_to_meal,
                          args=(meal,))
        with st.container(gap=None):
            for e, i in eaten:
                log_line(i["name"], f"{amount_and_weight(i['quantity'], i['unit'], i['grams'], i['estimated'])}"
                                    f" · {clock(made_at(e))}",
                         "no calories" if i["kcal"] is None else f"{i['kcal']:.0f} kcal",
                         f"open-food-{i['id']}", open_food, (e["id"], i))


def page_changed():
    for key in ("opened", "voice", "add_meal"):
        state.pop(key, None)


visitor = visitor_id()
if state.pop("finished", False):
    close_draft()
if "page" not in state:  # a refresh stays on the same page
    state.page = st.query_params.get("page") if st.query_params.get("page") in PAGES else "AI"
with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False,
                  key="top"):
    st.markdown("**Food + expense tracker**", width="content")
    page = st.segmented_control("Page", PAGES, key="page", required=True, on_change=page_changed,
                                label_visibility="collapsed")
    today_so_far = entries_from(ist_today())
    st.html(f'<p class="so-far" title="Today so far"><span>'
            f'{total_of([i for e in today_so_far for i in e["items"]], "kcal"):,.0f} kcal</span>'
            f'<span>{rupees(spent(today_so_far))}</span></p>', width="content")
st.query_params["page"] = page
if "saved" in state:
    st.toast(state.pop("saved"), icon=":material/check_circle:")
if "draft" in state and ("opened" in state or page != "AI"):
    keep_draft()
with st.container(key=f"page-{'narrow' if 'opened' in state else page.lower()}"):
    if "opened" in state:
        for key in ("food_day", "history_period", "history_category"):
            if key in state:
                state[key] = state[key]  # so Back returns to the same view
        if state.opened["item"]:
            show_food_detail()
        else:
            show_expense_detail()
    else:
        reply_slot = {"AI": show_ai_page, "Money": show_money_page, "Food": show_food_page}[page]()
        if page != "Money":
            st.caption("Nutrition values are estimates. Data: [Katori](https://getkatori.com/data) "
                       "and [Indian Packaged Foods](https://data.mendeley.com/datasets/rhswn9z9xr/1), both CC BY 4.0, "
                       "[INDB](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-), "
                       "[USDA](https://fdc.nal.usda.gov), [IFCT 2017](https://www.nin.res.in) "
                       "and [Open Food Facts](https://world.openfoodfacts.org) (ODbL).")
sync_browser_copy()
if page == "AI" and "opened" not in state:
    play_reply(reply_slot)
