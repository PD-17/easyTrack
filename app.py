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
NUTRIENTS = {"kcal": "Calories (kcal)", "protein_g": "Protein (g)",
             "carbs_g": "Carbs (g)", "fat_g": "Fat (g)"}

st.set_page_config(page_title="Food + expense tracker", page_icon=":material/restaurant:")
state = st.session_state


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
        item["food"] = food.exact(item["name"], item["brand"])
        item["options"] = food.candidates(item["name"], item["brand"])
        if item["food"] is None and item["options"]:
            unsure[item["name"]] = item["options"]
    matches = ai.choose(unsure) if unsure else {}
    for item in items:
        if item["name"] in matches and item["food"] is None:
            item["food"], item["options"] = matches[item["name"]]


def read_entry(text):
    """Turn text into a draft to check. If that fails, the text goes back in the box."""
    try:
        parsed = ai.parse(text)
        find_foods(parsed["items"])
    except Exception as error:
        print("parse failed:", repr(error))
        state.notice = "Couldn't read that entry just now. Please try again."
    else:
        if parsed["items"]:
            start_draft(text, parsed)
            return
        state.notice = "I didn't find any food in that. Try something like: 2 samosa and 1 chai, 40 rupees"
    state.typed = text


def start_draft(text, parsed):
    state.draft = {"text": text, "items": [], "price_suggested": False}
    state.price = float(parsed["total_price_inr"]) or None
    for item in parsed["items"]:
        add_item(item)
    suggest_price()


# ---- Editing the draft. Each field lives in session state as "<field>-<item id>". ----

def add_item(item=None):
    item = item or {"name": "", "food": None, "options": [], "quantity": None, "unit": "piece"}
    key = uuid.uuid4().hex
    options = [food.label_of(f) for f in item["options"]]
    draft_item = {"key": key, "name": item["name"], "options": options, "ask_weight": False,
                  "open": not options and not item["food"]}
    state.draft["items"].append(draft_item)
    state[f"food-{key}"] = food.label_of(item["food"]) if item["food"] else None
    state[f"quantity-{key}"] = float(item["quantity"]) if item["quantity"] else None
    state[f"unit-{key}"] = item["unit"]
    update_weight(key)


def remove_item(key):
    state.draft["items"] = [i for i in state.draft["items"] if i["key"] != key]
    suggest_price()


def matched(key):
    """The database food picked for this item, or None if it's a name the user typed."""
    return food.by_label().get(state[f"food-{key}"])


def update_weight(key):
    """The food, quantity or unit changed: work out the weight, then the nutrition."""
    match, quantity, unit = matched(key), state[f"quantity-{key}"], state[f"unit-{key}"]
    if unit == "gram":
        grams = quantity
    else:
        grams = food.grams_for(match, quantity, unit) if match and quantity else None
    state[f"grams-{key}"] = grams
    item = next(i for i in state.draft["items"] if i["key"] == key)
    item["ask_weight"] = bool(match and quantity and grams is None)
    update_nutrition(key)


def update_nutrition(key):
    for field, value in food.nutrition(matched(key), state[f"grams-{key}"]).items():
        state[f"{field}-{key}"] = value
    state[f"edited-{key}"] = False
    suggest_price()


def set_quick_amount(key):
    state[f"quantity-{key}"] = QUICK_AMOUNTS[state[f"quick-{key}"]]
    update_weight(key)


def pick_closest(key):
    if state[f"closest-{key}"] == NONE_OF_THESE:
        item = next(i for i in state.draft["items"] if i["key"] == key)
        item.update(options=[], open=True)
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


def item_name(item):
    return state[f"food-{item['key']}"] or item["name"]


def item_row(item):
    """One row for storage, exactly as it stands on the screen."""
    key, match = item["key"], matched(item["key"])
    row = {field: state[f"{field}-{key}"] for field in ("quantity", "unit", "grams", *NUTRIENTS)}
    known = match and row["kcal"] is not None
    row.update(name=match["name"] if match else item_name(item),
               source="Entered by you" if state[f"edited-{key}"] else match["source"] if known else None,
               confidence=match["confidence"] if known and not state[f"edited-{key}"] else None)
    return row


def missing_details():
    """What the user still has to fill in, in words."""
    missing = []
    for item in state.draft["items"]:
        if not item_name(item):
            missing.append("the name of the food you added")
        elif not state[f"quantity-{item['key']}"]:
            missing.append(f"how much {item['name'] or item_name(item)} you had")
    if not state.draft["items"]:
        missing.append("at least one food")
    if state.price is None:
        missing.append("what you paid (0 if it was free)")
    return missing


def close_draft(text=""):
    del state["draft"]
    state.typed = text


# ---- The screen ----

def show_composer():
    with st.container(border=True):
        if "notice" in state:
            st.warning(state.pop("notice"), icon=":material/info:")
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
    """One food: a summary, a question for anything missing, and every detail behind "Edit details"."""
    key = item["key"]
    match, quantity, kcal = matched(key), state[f"quantity-{key}"], state[f"kcal-{key}"]
    unit, grams = state[f"unit-{key}"], state[f"grams-{key}"]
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
            weight = f" · {grams:g} g" if grams and unit != "gram" else ""
            counted = f" · counted as {item_name(item)}" if match and match["name"].lower() != item["name"].lower() else ""
            st.caption(f"{amount(quantity, unit)}{weight}{counted}")

        if not state[f"food-{key}"] and item["options"]:
            st.pills("Which is closest?", [*item["options"][:4], NONE_OF_THESE], key=f"closest-{key}", wrap=True,
                     on_change=pick_closest, args=(key,))
        elif not match and kcal is None:
            st.caption("This isn't in the food list. Pick a similar food below, or enter the calories yourself.")
        if not quantity:
            st.pills(f"How many {unit}s did you have?", list(QUICK_AMOUNTS), key=f"quick-{key}",
                     on_change=set_quick_amount, args=(key,))
        if item["ask_weight"]:
            weight_input(key, f"What does {amount(quantity, unit)} weigh, in grams?"
                              + (" Check the label." if unit == "pack" else ""))

        with st.expander("Edit details", icon=":material/tune:", expanded=item["open"]):
            others = [label for label in food.by_label() if label not in item["options"]]
            st.selectbox("Food", [*item["options"], *others], key=f"food-{key}", index=None,
                         placeholder="Pick a food, or type a name", accept_new_options=True,
                         on_change=update_weight, args=(key,))
            with st.grid(3, min_column_width=80, gap="small"):
                st.number_input("Quantity", min_value=0.0, step=1.0, format="%g", key=f"quantity-{key}",
                                placeholder="?", on_change=update_weight, args=(key,))
                st.selectbox("Unit", ai.UNITS, key=f"unit-{key}", on_change=update_weight, args=(key,))
                if not item["ask_weight"]:
                    weight_input(key, "Weight (g)")
            with st.grid(4, min_column_width=110, gap="small"):
                for field, label in NUTRIENTS.items():
                    st.number_input(label, min_value=0.0, step=1.0, format="%g", key=f"{field}-{key}",
                                    placeholder="?", on_change=mark_edited, args=(key,))
            if state[f"edited-{key}"]:
                st.caption("Using your numbers.")
            elif match and kcal is not None:
                st.caption(f"Estimate from {match['source']}, {match['confidence']} confidence.")


def weight_input(key, label):
    st.number_input(label, min_value=0.0, step=10.0, format="%g", key=f"grams-{key}",
                    placeholder="?", on_change=update_nutrition, args=(key,))


def show_draft():
    draft = state.draft
    st.subheader("Check your entry")
    st.caption(f"“{draft['text']}”")
    for item in draft["items"]:
        show_item(item)
    st.button("Add another food", icon=":material/add:", on_click=add_item)
    with st.container(border=True):
        st.number_input("Total paid (₹)", min_value=0.0, step=5.0, format="%g", key="price",
                        placeholder="How much did it cost?", icon=":material/currency_rupee:",
                        on_change=price_edited)
        if draft["price_suggested"]:
            st.caption("This is the usual pack price. Change it if you paid something else.")
        elif state.price is None:
            st.caption("You didn't mention a price. Enter 0 if it was free.")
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
            storage.save_entry(visitor, draft["text"], state.price,
                               [item_row(i) for i in draft["items"]])
        except Exception as error:
            print("save failed:", repr(error))
            st.error("Couldn't save. Your entry is still here, so try again.")
        else:
            close_draft()
            state.saved = True
            st.rerun()


def log_line(title, detail, amount):
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center",
                      wrap=False):
        with st.container(gap=None):
            st.markdown(f"**{title}**")
            st.caption(detail)
        st.markdown(f"**{amount}**", width="content")


def show_today():
    now = datetime.now(IST)
    entries = storage.entries_since(visitor, datetime.combine(now.date(), time.min, IST))
    items = [i for e in entries for i in e["items"]]

    st.subheader("Today")
    st.caption(f"{now:%A}, {now.day} {now:%B}")
    with st.grid(3, min_column_width=96, gap="small"):
        st.metric("Calories", f"{sum(i['kcal'] or 0 for i in items):,.0f}", border=True)
        st.metric("Protein", f"{sum(i['protein_g'] or 0 for i in items):.0f} g", border=True)
        st.metric("Spent", f"₹{sum(e['total_price_inr'] for e in entries):,.0f}", border=True)
    unknown = sum(i["kcal"] is None for i in items)
    if unknown:
        st.caption(f"{unknown} food{'s have' if unknown > 1 else ' has'} no calories yet, "
                   "so the real total is higher.")

    calorie_log, expense_log = st.tabs([":material/restaurant: Calorie log",
                                        ":material/payments: Expense log"])
    if not entries:
        calorie_log.caption("Nothing yet today. Your first entry will show up here.")
        expense_log.caption("Nothing yet today. Your first entry will show up here.")
    for entry in entries:
        at = f"{datetime.fromisoformat(entry['created_at']).astimezone(IST):%I:%M %p}".lstrip("0")
        with calorie_log:
            for i in entry["items"]:
                weight = f" · {i['grams']:g} g" if i["grams"] and i["unit"] != "gram" else ""
                log_line(i["name"], f"{amount(i['quantity'], i['unit'])}{weight} · {at}",
                         "no calories" if i["kcal"] is None else f"{i['kcal']:.0f} kcal")
        with expense_log:
            log_line(", ".join(i["name"] for i in entry["items"]), at, f"₹{entry['total_price_inr']:g}")


visitor = visitor_id()
st.title("Food + expense tracker")
if state.pop("saved", False):
    st.toast("Saved to both logs", icon=":material/check_circle:")
if "pending" in state:
    with st.spinner("Reading your entry…"):
        read_entry(state.pop("pending"))
if "draft" in state:
    show_draft()
else:
    show_composer()
show_today()
st.caption("Nutrition values are estimates. Data: [Katori](https://getkatori.com/data) "
           "and [Indian Packaged Foods](https://data.mendeley.com/datasets/rhswn9z9xr/1), both CC BY 4.0, "
           "[INDB](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-), "
           "[USDA](https://fdc.nal.usda.gov) and [IFCT 2017](https://www.nin.res.in).")
