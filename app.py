import csv
import io
import logging
import re
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, time, timedelta
from html import escape
from pathlib import Path
from zoneinfo import ZoneInfo

import streamlit as st
from streamlit.errors import StreamlitAPIException

import ai
import asklog
import browser
import demo
import food
import handsfree
import insights
import packets
import replies
import storage
import websearch

IST = ZoneInfo("Asia/Kolkata")
LANGUAGES = {"Detect for me": "unknown", "Hindi": "hi-IN", "English": "en-IN",
             "Marathi": "mr-IN", "Gujarati": "gu-IN", "Bengali": "bn-IN", "Punjabi": "pa-IN",
             "Tamil": "ta-IN", "Telugu": "te-IN", "Kannada": "kn-IN", "Malayalam": "ml-IN",
             "Odia": "od-IN", "Assamese": "as-IN", "Bodo": "brx-IN", "Dogri": "doi-IN", "Kashmiri": "ks-IN",
             "Konkani": "kok-IN", "Maithili": "mai-IN", "Manipuri": "mni-IN", "Nepali": "ne-IN",
             "Sanskrit": "sa-IN", "Santali": "sat-IN", "Sindhi": "sd-IN", "Urdu": "ur-IN"}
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
# What the box asks for, and an example, for each thing you can track
ASKS = {BOTH: ("What did you eat or buy?", "2 samosa and 1 chai, 40 rs"), CALORIES: ("What did you eat?", "2 samosa and 1 chai"),
        MONEY: ("What did you buy?", "Auto to college, 60 rs")}
USUAL_GOAL = 2000  # calories a day, for meal ideas when there's no goal yet
MEALS = ["Breakfast", "Lunch", "Snack", "Dinner"]
PAGES = {"AI": ":material/auto_awesome:", "Money": ":material/account_balance_wallet:", "Food": ":material/restaurant:"}
MACRO_FIELDS = {"Protein": "protein_g", "Carbs": "carbs_g", "Fat": "fat_g"}
MACRO_COLOURS = {"Protein": "#39ff14", "Carbs": "#8b8b95", "Fat": "#fafafa"}
# Spending categories, with what each one covers. Sarvam reads the descriptions.
CATEGORIES = {"Food": "Food and drink", "Travel": "Travel: auto, cab, bus, metro, train, petrol, parking",
              "Shopping": "Shopping: clothes, gadgets, books, stationery, household things",
              "Bills": "Bills: rent, phone recharge, electricity, internet, fees, subscriptions",
              "Fun": "Fun: movies, games, events, trips, parties",
              "Health": "Health: medicine, doctor, gym, haircut, personal care",
              "Other": "Anything else, or not clear"}
PERIODS = {"Last 7 days": 7, "Last 30 days": 30, "All time": None}
MOST_SHORTCUTS = 12
PHOTO_KINDS = ["Bill", "Packet label", "Barcode"]

st.set_page_config(page_title="Food + expense tracker", page_icon=":material/restaurant:", layout="wide")
st.html(Path(__file__).with_name("style.css"))
# Our threads only call Sarvam and the web search, never the page, so Streamlit's warning about them doesn't apply
logging.getLogger("streamlit.runtime.scriptrunner_utils.script_run_context").setLevel(logging.ERROR)
state = st.session_state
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


def demo_id(owner):
    """The sample log for this visitor, filled in the first time. It's kept apart from their own log."""
    sample = str(uuid.uuid5(uuid.UUID(owner), f"demo {ist_today()}"))
    if not storage.has_data(sample):
        demo.fill(sample, datetime.now(IST))
    return sample


def set_demo(on):
    if on:
        st.query_params["demo"] = "1"
    else:
        del st.query_params["demo"]
    for key in ("draft", "pending", "clip", "answered", "opened", "packet", "packets", "added", "add_meal", "voice", "food_day"):
        state.pop(key, None)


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

def reply(part, **values):
    return replies.reply(state.language, part, **values)


def speaks():
    """Whether to answer aloud: only when the last message was spoken, or in hands-free."""
    return state.speak_replies and bool(state.get("aloud") or state.get("hands_free"))


def say(text):
    """Speak this once the screen is ready, if replies are spoken now. state.language is what the user speaks or types in."""
    state.pop("voice", None)
    if speaks():
        state.to_say = text


def play_reply(slot):
    """Show the reply in its place, and speak it. Bulbul takes a few seconds, so this runs last."""
    if "to_say" in state:
        text = state.pop("to_say")
        state.voice = {"text": text, "audio": None}
        if state.language in replies.REPLIES:  # Bulbul doesn't speak the other languages yet
            try:
                state.voice["audio"] = ai.speak(text, state.language)
            except Exception as error:
                print("speak failed:", repr(error))
    if "voice" in state:
        with slot.container():
            if state.voice["audio"] and not state.get("hands_free"):
                st.audio(state.voice["audio"], format="audio/mp3", autoplay=True)
            if "draft" not in state and "answered" not in state:  # there, it's already on the screen
                st.caption(state.voice["text"])


def set_hands_free(on):
    state.hands_free, state.turn = on, state.get("turn", 0) + 1
    state.pop("voice", None)


def got_clip(clip):
    state.clip = clip


def show_hands_free(slot):
    """The hands-free panel. It stays the same element between turns, so the microphone keeps working."""
    with slot, st.container(key="panel-hands-free"):
        with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
            st.subheader("Hands-free", anchor=False)
            st.button("Stop", icon=":material/stop:", key="stop-hands-free", on_click=set_hands_free, args=(False,))
        handsfree.listen(state.turn, state.voice["audio"] if "voice" in state else None, got_clip)


# ---- Reading an entry ----

def find_foods(items):
    """Add "food" (the match or None) and "options" (likely foods) to every item."""
    unsure = {}
    for item in items:
        item["food"] = own_packet(item["name"]) or food.exact(item["name"], item["brand"]) or food.packet(item["name"], item["brand"])
        item["options"] = food.candidates(item["name"], item["brand"])
        if item["food"] is None and item["options"]:
            unsure[item["name"]] = item["options"]
    matches = ai.choose(unsure) if unsure else {}
    for item in items:
        if item["name"] in matches and item["food"] is None:
            item["food"], item["options"] = matches[item["name"]]


def own_packets():
    """Packets the user added, by label. They look like any other food."""
    if "packets" not in state:
        state.packets = {f["label"]: f for f in
                         (packets.as_food(p, food.by_label()) for p in storage.packets(visitor))}
    return state.packets


def own_packet(name):
    """The user's own packet, when the entry says its whole name or enough of it."""
    said = set(name.lower().split())
    for packet in own_packets().values():
        words = set(packet["name"].lower().split())
        if said == words or len(said) > 1 and (said <= words or words <= said):
            return packet
    return None


def label_of(match):
    return match.get("label") or food.label_of(match)


def last_number(text):
    """The price in a plain expense such as "petrol 200", or 0."""
    numbers = re.findall(r"\d+(?:\.\d+)?", text.replace(",", ""))
    return float(numbers[-1]) if numbers and float(numbers[-1]) >= 5 else 0


def read_entry(text):
    """Answer a question about the log, or turn the text into a draft to check. If that fails, it goes back in the box."""
    for key in ("voice", "answered"):
        state.pop(key, None)
    pool = ThreadPoolExecutor(2)  # both at once, so telling questions from entries doesn't slow entries down
    try:
        known = in_known_language(text)
        reading, asked = pool.submit(ai.parse, known), pool.submit(ai.intent, known)
        wanted = asked.result() if asked.exception() is None else "log"
        if wanted == "ask":
            return answer_question(text, known)
        if wanted == "suggest":
            return suggest_meal(text)
        parsed = reading.result()
        is_food = bool(parsed["items"])
        if TRACKS == MONEY:
            priced = parsed["total_price_inr"] or not all(i["brand"] for i in parsed["items"])
            parsed["items"] = [] if priced else parsed["items"]  # only named packets have a price to look up
        find_foods(parsed["items"])
    except Exception as error:
        print("reading failed:", repr(error))
        state.notice = ai.problem(error)
    else:
        if state.mode == MONEY or not parsed["items"]:
            parsed["total_price_inr"] = parsed["total_price_inr"] or last_number(text)
        if not parsed["items"] and parsed["total_price_inr"] and state.mode == BOTH:
            state.mode = MONEY
            state.notice = "I found a price but no food, so this will only go in your expense log."
        if parsed["items"] or state.mode == MONEY:
            start_draft(text, parsed)
            state.category = "Food" if is_food else guess_category(known)
            if speaks():
                said = [line for who, line in state.draft["talk"] if who == "app"]
                say(" ".join([reply("heard", text=text.strip(" .।")), *said, question()]))
            return
        state.notice = f"I didn't find any food in that. Try something like: {ASKS[state.mode][1]}"
    finally:
        pool.shutdown(wait=False)
    state.typed = text


# ---- Questions about the log ----

def in_their_language(text):
    """Sarvam 105B writes in 11 languages. For the others, its answer is in English until it's translated."""
    return text if state.language in replies.REPLIES else ai.translate(text, "en-IN", state.language)


def answer_question(text, known):
    query = ai.read_question(known)
    entries = storage.entries_since(visitor, datetime.min.replace(year=2000, tzinfo=IST))
    facts, found = asklog.look_up(query, entries, ist_today(), GOALS, lambda e: made_at(e).date(), category_of)
    written = in_their_language(ai.answer(known, facts) or ". ".join(facts[2:]))
    basis = ""
    if found:
        days = sorted(made_at(e).date() for e in found)
        dates = day_name(days[0]) if days[0] == days[-1] else f"{day_name(days[0])} to {day_name(days[-1])}"
        dates = dates.replace("Today", "today").replace("Yesterday", "yesterday")
        basis = f"From {len(found)} {'entry' if len(found) == 1 else 'entries'}, {dates}"
    state.answered = {"question": text, "text": written, "basis": basis, "ideas": []}
    say(written)


def suggest_meal(text=None):
    """Meals that fit what's left of today's calories and money. text: the user's own question, if they asked in words"""
    today, meal = ist_today(), usual_meal()
    entries = entries_from(today - timedelta(days=60))
    eaten = [i for e in entries if made_at(e).date() == today for i in e["items"]]
    left = (GOALS["kcal"] or USUAL_GOAL) - total_of(eaten, "kcal")
    money = None
    if GOALS["budget_inr"] and TRACKS != CALORIES:
        days_left = ((today.replace(day=28) + timedelta(days=4)).replace(day=1) - today).days
        before = spent([e for e in entries_from(today.replace(day=1)) if made_at(e).date() < today])
        now = spent([e for e in entries if made_at(e).date() == today])
        money = max(0, round((GOALS["budget_inr"] - before) / days_left - now))
    ideas = insights.meal_ideas(entries, meal, max(insights.meal_size(meal, left), 150), money,
                                [frozenset(i["name"] for i in e["items"]) for e in entries if made_at(e).date() == today])
    facts = [f"Calories left today: {left:,.0f} kcal" if left > 0 else
             f"Calories today: {-left:,.0f} kcal over the goal, so only something light"]
    if money is not None:
        facts.append(f"Money left for today: {rupees(money)}")
    facts += [f"Idea {n}: {expense_title(e)}, {total_of(e['items'], 'kcal'):.0f} kcal"
              + (f", {rupees(e['total_price_inr'])} last time" if e["total_price_inr"] and TRACKS != CALORIES else "")
              for n, e in enumerate(ideas, 1)]
    room = f"You have {left:,.0f} kcal" if left > 0 else "You've reached today's calories"
    written = room + (f" and {rupees(money)} left today" if money is not None and left > 0 else " left today" if left > 0 else "")
    written += f". These would fit for {'a snack' if meal == 'Snack' else meal.lower()}." if left > 0 else ", so here's something light."
    if text:
        try:
            told = ai.answer(in_known_language(text), facts, "Suggest idea 1 with its calories, and name one other idea.")
            written = in_their_language(told or written)
        except Exception as error:
            print("suggestion failed:", repr(error))
    basis = "" if GOALS["kcal"] else f"Using {USUAL_GOAL:,} kcal a day. Set your own under Goals."
    state.answered = {"question": text, "text": written, "basis": basis, "ideas": ideas}
    if text:
        say(written)


def show_answer():
    if "answered" not in state:
        return
    answer = state.answered
    with st.container(key="panel-answer"):
        asked = f'<p class="me">{escape(answer["question"])}</p>' if answer["question"] else ""
        st.html(f'<div class="talk">{asked}<p class="app">{escape(answer["text"])}</p></div>')
        if answer["ideas"]:
            with st.grid(3, min_column_width=140, gap="xsmall"):
                for entry in answer["ideas"]:
                    entry_card(entry, f"idea-{entry['id']}")
        with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
            st.caption(answer["basis"], width="content")
            st.button("Close", type="tertiary", icon=":material/close:", key="close-answer",
                      on_click=state.pop, args=("answered", None))


def in_known_language(text):
    """Sarvam 105B reads 11 languages. Anything else is translated for it first."""
    return text if state.language in replies.REPLIES else ai.translate(text, state.language, "en-IN")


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
    state.pop("pending", None)
    state.draft = {"id": uuid.uuid4().hex, "text": text, "items": [], "price_suggested": False, "talk": [("me", text)],
                   "refused": False, "no_price": False, "heard": bool(state.get("aloud"))}
    state.price = float(parsed["total_price_inr"]) or None
    state.spent_on = re.sub(r"\W*(rs\.?|₹)?\s*\d[\d,.]*\s*(rs\.?|rupees|rupaye|रुपये)?\W*$", "", text, flags=re.I) or text
    state.meal = state.pop("add_meal", None) or usual_meal()
    state.draft["past"] = entries_from(ist_today() - timedelta(days=180))
    for item in parsed["items"]:
        item["food"] = food.versions(item["food"]).get(where_made(text), item["food"])
        add_item(item)
    suggest_price()
    look_online()
    kcal = draft_kcal()
    if state.draft["price_suggested"]:  # say it, so someone who is only listening can correct it
        app_says(reply("total", kcal=kcal, price=state.price) if kcal else reply("price", price=state.price))
    else:
        app_says(reply("kcal", kcal=kcal) if kcal else "")


def look_online():
    """Search the internet for the pack weights and prices that food.db doesn't have, for packets named by brand."""
    items = state.draft["items"]
    no_price = state.mode != CALORIES and state.price is None and all(
        i["brand"] or pack_cost(i["key"]) for i in items)  # one price that can't be found leaves no total to suggest
    wanted, about = [], []
    for item in items:
        key, match, pack = item["key"], matched(item["key"]), known_pack(item["key"])
        weight, sure = food.unit_weight(pack, "pack")
        whole_pack = state[f"unit-{key}"] == "pack" or (match and food.unit_weight(pack, state[f"unit-{key}"]) == (weight, sure))
        if not item["brand"] or match and not food.is_packaged(match) or not whole_pack:
            continue
        if (state.mode != MONEY and item["guessed_weight"]) or (no_price and not pack_cost(key)):
            paid = state.price / state[f"quantity-{key}"] if state.price and len(items) == 1 else None
            wanted.append({"name": item["name"] if item["brand"].lower() in item["name"].lower() else f"{item['brand']} {item['name']}",
                           "weight": weight if sure else None, "price": pack["price_inr"] or paid, "typical": weight})
            about.append(item)
    for item, found in zip(about, websearch.find(wanted)):
        if found:
            item["found"] = {**found, "food": state[f"food-{item['key']}"]}
            update_weight(item["key"])


def where_made(text):
    """The version of a dish to start with, from words such as "dhaba" in the entry."""
    if re.search(r"dhab[ae]|ढाब", text, re.I):
        return "Dhaba"
    return "Restaurant" if re.search(r"restaurant|hotel|swiggy|zomato|रेस्टोरेंट|रेस्तरां|होटल", text, re.I) else "Home"


# ---- Questions about the draft, answered by typing or talking ----

def draft_kcal():
    return 0.0 if state.mode == MONEY else float(sum(state[f"kcal-{i['key']}"] or 0 for i in state.draft["items"]))


def next_question():
    """(what to ask, the item it's about). Amounts come first, then the price, then whether to save."""
    if state.mode != MONEY:
        for item in state.draft["items"]:
            if item["guessed_quantity"] and item["name"]:
                return "amount", item
    if state.mode != CALORIES and state.price is None and not state.draft["no_price"]:
        return "price", None
    return "save", None


def question():
    if state.draft["refused"]:
        return reply("not_saved")
    asked, item = next_question()
    return reply(f"ask_{asked}", name=item["name"]) if item else reply(f"ask_{asked}")


def app_says(text):
    if text:
        state.draft["talk"].append(("app", text))


def take_answer(text):
    """Act on what the user said to the last question, then ask the next one."""
    draft = state.draft
    asked, about = next_question()
    said = [("app", question()), ("me", text)]
    items = [] if state.mode == MONEY else [i for i in draft["items"] if item_name(i)]
    try:
        meant = ai.understand(in_known_language(text), asked, about["name"] if about else "", [item_name(i) for i in items])
    except Exception as error:
        print("answer failed:", repr(error))
        meant = {"answer": "unclear", "amounts": [], "price_inr": -1}
    state.pop("pending", None)
    draft["talk"] += said
    changes = [a for a in meant["amounts"] if 0 < a["food"] <= len(items) and a["quantity"] > 0]
    if draft["refused"] and not changes and meant["price_inr"] < 0:  # they were asked what to change
        if meant["answer"] == "no":
            state.notice = "Okay, that entry wasn't saved."
            return close_draft()
        if meant["answer"] != "yes" and len(items) == 1:  # another food, so read it as the entry, for the same price
            paid = f" {state.price:g} rs" if state.price and not draft["price_suggested"] else ""
            return read_entry(text + paid)
    amounts = []
    for change in changes:
        key = items[change["food"] - 1]["key"]
        state[f"quantity-{key}"] = float(change["quantity"])
        quantity_edited(key)
        if change["unit"] != "same":
            state[f"unit-{key}"] = draft_item(key)["unit"] = change["unit"]
        update_weight(key)
        amounts.append(f"{amount(state[f'quantity-{key}'], state[f'unit-{key}'])}, {item_name(draft_item(key))}.")
    if changes:
        suggest_price()
    if meant["price_inr"] >= 0 and state.mode != CALORIES:
        state.price = float(meant["price_inr"])
        price_edited()
        changes.append("price")
    draft["refused"] = not changes and meant["answer"] == "no" and asked == "save"
    skipped = not changes and meant["answer"] == "no" and asked == "price" and state.mode == BOTH
    draft["no_price"] = draft["no_price"] or skipped  # it can still go in the calorie log
    if not changes and meant["answer"] == "yes" and asked == "amount":
        quantity_edited(about["key"])  # the amount shown is right
        changes.append("amount")
    if not changes and meant["answer"] == "yes" and asked == "save" and save_draft():
        return
    kcal, news = draft_kcal(), ""
    if changes and state.price is not None and state.mode != CALORIES:
        news = reply("total", kcal=kcal, price=state.price) if kcal else reply("price", price=state.price)
    elif changes and kcal:
        news = reply("kcal", kcal=kcal)
    elif not draft["refused"] and not skipped:
        news = reply("unclear")
    news = " ".join(filter(None, [*amounts, news]))  # say the amounts back, in case they were misheard
    app_says(news)
    say(" ".join(filter(None, [news, question()])))


def refuse_draft():
    state.draft["talk"] += [("app", question()), ("me", "No")]
    state.draft["refused"], state.aloud = True, False
    state.pop("pending", None)
    say(question())


def show_talk():
    """The entry, the latest answers, the open question, and a box to answer it."""
    with st.container(key="panel-talk"):
        first, *rest = state.draft["talk"]
        lines = [first, *rest[-4:], ("app", question())]
        st.html('<div class="talk">' + "".join(f'<p class="{who}">{escape(text)}</p>' for who, text in lines) + "</div>")
        st.chat_input("Answer here", key="answer", accept_audio=True, submit_mode="disable", on_submit=take_message, args=("answer",))
        if next_question()[0] == "save":
            refused = state.draft["refused"]
            with st.container(horizontal=True, gap="small"):
                st.button("Save as it is" if refused else "Yes, save", icon=":material/check:", key="yes-save", on_click=save_by_hand)
                if refused:
                    st.button("Discard entry", icon=":material/delete:", key="drop-entry", on_click=close_draft)
                else:
                    st.button("No", icon=":material/close:", key="no-save", on_click=refuse_draft)


# ---- Editing the draft. Each field lives in session state as "<field>-<item id>". ----

def add_item(item=None):
    item = item or {"name": "", "food": None, "options": [], "quantity": None, "unit": "piece"}
    key = uuid.uuid4().hex
    options = [label_of(f) for f in item["options"]]
    state.draft["items"].append({
        "key": key, "name": item["name"], "unit": item["unit"], "options": options, "open": not options and not item["food"],
        "guessed_quantity": not item["quantity"], "guessed_weight": False, "like_last_time": False,
        "brand": item.get("brand", ""), "found": None})
    state[f"food-{key}"] = label_of(item["food"]) if item["food"] else None
    state[f"quantity-{key}"] = float(item["quantity"] or 1)
    state[f"unit-{key}"] = item["unit"]
    usual = not item["quantity"] and item["food"] and insights.last_amount(state.draft["past"], item["food"]["name"])
    if usual:
        state[f"quantity-{key}"], state[f"unit-{key}"] = usual
        draft_item(key).update(unit=usual[1], guessed_quantity=False, like_last_time=True)
    update_weight(key)


def draft_item(key):
    return next(i for i in state.draft["items"] if i["key"] == key)


def remove_item(key):
    state.draft["items"] = [i for i in state.draft["items"] if i["key"] != key]
    suggest_price()


def matched(key):
    """The database food picked for this item, or None if it's a name the user typed."""
    label = state[f"food-{key}"]
    return own_packets().get(label) or food.by_label().get(label)


def found_online(key):
    """What the internet search found for this packet, unless the user has picked another food since."""
    found = draft_item(key)["found"]
    return found if found and found["food"] == state[f"food-{key}"] else None


def known_pack(key):
    """The matched food, with the pack weight and price found online where food.db has none."""
    match, found, item = matched(key), found_online(key), draft_item(key)
    if match and not food.is_packaged(match) or not match and not item["brand"]:
        return match
    pack = match or packets.as_food({"name": item["name"], "brand": item["brand"], "pack_g": None}, ())
    return {**pack, "pack_g": pack["pack_g"] or found["pack_g"], "price_inr": pack["price_inr"] or found["price_inr"]} if found else pack


def pack_cost(key):
    """The usual price for this many whole packs, or None."""
    quantity = state[f"quantity-{key}"]
    return food.pack_price(known_pack(key), quantity, state[f"unit-{key}"]) if quantity else None


def weight_online(key):
    """Where the pack weight was found, when that is what the weight on the screen comes from."""
    found, match = found_online(key), matched(key)
    from_pack = found and state[f"unit-{key}"] != "gram" and not (match and match["pack_g"])
    return found if from_pack and food.unit_weight(known_pack(key), state[f"unit-{key}"])[0] == found["pack_g"] else None


def update_weight(key):
    """The food, quantity or unit changed: work out the weight, then the nutrition."""
    quantity = state[f"quantity-{key}"]
    each, known = food.unit_weight(known_pack(key), state[f"unit-{key}"])
    before = draft_item(key).get("before")
    if before and (state[f"food-{key}"], state[f"unit-{key}"]) == before["portion"]:
        each = before["each"]  # one portion weighs what it did last time
    state[f"grams-{key}"] = round(quantity * each, 1) if quantity else None
    draft_item(key)["guessed_weight"] = not known or weight_online(key) is not None
    update_nutrition(key)


def update_nutrition(key):
    own, grams = draft_item(key).get("own"), state[f"grams-{key}"]
    keep_own = bool(own) and state[f"food-{key}"] == own["label"]  # numbers the user gave last time, for the new weight
    values = ({f: None if v is None else round(v * (grams or 0) / own["grams"], 1) for f, v in own["values"].items()}
              if keep_own else food.nutrition(matched(key), grams))
    for field in MACROS:
        state[f"{field}-{key}"] = values[field]
    state[f"edited-{key}"] = keep_own
    suggest_price()


def quantity_edited(key):
    draft_item(key).update(guessed_quantity=False, like_last_time=False)
    update_weight(key)


def same_weight(grams, unit, each):
    """The quantity that keeps the weight when the user switches between grams and portions."""
    return grams if unit == "gram" else max(round(grams / each * 2) / 2, 0.5)


def unit_edited(key):
    item, unit, grams = draft_item(key), state[f"unit-{key}"], state[f"grams-{key}"]
    if grams and "gram" in (unit, item["unit"]):
        state[f"quantity-{key}"] = same_weight(grams, unit, food.unit_weight(known_pack(key), unit)[0])
    item["unit"] = unit
    update_weight(key)


def weight_edited(key):
    draft_item(key).update(guessed_quantity=False, guessed_weight=False, like_last_time=False)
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


def pick_version(key):
    state[f"food-{key}"] = food.label_of(food.versions(matched(key))[state[f"made-{key}"]])
    update_weight(key)


def mark_edited(key):
    state[f"edited-{key}"] = True


def price_online(key):
    """Where this packet's price was found, or None if food.db has one."""
    found, match = found_online(key), matched(key)
    return found if found and found["price_inr"] and not (match and match["price_inr"]) else None


def suggest_price():
    """Fill in what it cost last time, or the usual pack price, but only when nobody has given a price."""
    draft = state.draft
    price = state.get("price", draft.get("kept", {}).get("price"))  # it isn't on the screen when only calories are logged
    if price is not None and not draft["price_suggested"]:
        return
    last_time = insights.last_price(draft["past"], [
        {"name": (matched(i["key"]) or i)["name"], "quantity": state[f"quantity-{i['key']}"],
         "unit": state[f"unit-{i['key']}"]} for i in draft["items"]])
    if last_time:
        draft["price_suggested"], state.price = "last time", float(last_time)
        return
    prices = [pack_cost(i["key"]) for i in draft["items"]]
    online = any(price_online(i["key"]) for i in draft["items"])
    draft["price_suggested"] = False if not prices or None in prices else "web" if online else "pack"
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
               estimated=int(item["guessed_quantity"] or item["guessed_weight"] or item["like_last_time"]),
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
    if state.mode == MONEY and state.price is None:
        missing.append("what you paid (0 if it was free)")
    return missing


def keep_draft():
    """Streamlit forgets fields that aren't on the screen, so hold on to them: on another page, or when logging only one side."""
    fields = ["price", "meal", "spent_on", "category"]
    for item in state.draft["items"]:
        fields += [f"{f}-{item['key']}" for f in ("food", "quantity", "unit", "grams", *MACROS)]
    kept = state.draft.setdefault("kept", {})
    for field in fields:
        if field in state:
            kept[field] = state[field]
        if field in kept:
            state[field] = kept[field]


def save_draft():
    """Save what's on the screen. False if something is missing."""
    draft, missing = state.draft, missing_details()
    if missing:
        state.problem = "Before saving, add " + ", and ".join(missing) + "."
        return False
    if state.mode == BOTH and state.price is None:
        state.mode = CALORIES
    try:
        entry_id = storage.save_entry(
            visitor, state.spent_on.strip() or draft["text"] if state.mode == MONEY else draft["text"],
            0 if state.mode == CALORIES else state.price,
            [] if state.mode == MONEY else [item_row(i) for i in draft["items"]], KINDS[state.mode],
            state.category if state.mode == MONEY else "Food")
    except Exception as error:
        print("save failed:", repr(error))
        state.problem = "Couldn't save. Your entry is still here, so try again."
        return False
    if draft.get("again"):
        added(entry_id, state.spent_on if state.mode == MONEY else ", ".join(item_name(i) for i in draft["items"]))
    else:
        state.saved = {BOTH: "Saved to both logs", CALORIES: "Saved to your calorie log",
                       MONEY: "Saved to your expense log"}[state.mode]
        state.say_totals = True
    close_draft()
    return True


def save_by_hand():
    state.aloud = False  # a tapped button gets no spoken reply
    save_draft()


def close_draft(text=""):
    del state["draft"]
    state.pop("pending", None)
    state.pop("voice", None)
    state.typed = text


# ---- The screens ----

def totals_strip(cells):
    """One outlined box with the main numbers. cells: [(label, value, note)], or with a share of a goal at the end"""
    boxes = ""
    for label, value, note, *share in cells:
        dot = f'<i style="background: {MACRO_COLOURS[label]}"></i>' if label in MACRO_COLOURS else ""
        boxes += f"<div><dt>{dot}{label}</dt><dd>{value}</dd><dd>{note}</dd>{goal_bar(*share)}</div>"
    st.html(f'<dl class="totals">{boxes}</dl>')


def goal_bar(share=None):
    if share is None:
        return ""
    return f'<dd class="goal"><i class="{"over" if share > 1 else ""}" style="width: {min(share, 1):.0%}"></i></dd>'


def with_goal(label, value, note, used, goal, show):
    """A cell for totals_strip: how much of the goal is left, or the usual note if there's no goal."""
    if not goal:
        return label, value, note
    left = goal - used
    return label, value, f"{show(abs(left))} {'left of' if left >= 0 else 'over'} {show(goal)}", used / goal


def kcal_text(value):
    return f"{value:,.0f}"


def count(number, thing):
    return f"{number} {thing}{'' if number == 1 else 's'}"


def panel_heading(title, note):
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False,
                      key=f"head-{title}"):
        st.subheader(title, anchor=False)
        st.caption(note, width="content")


def page_heading(title, button, icon, on_click, args=()):
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
        st.title(title, anchor=False)
        st.button(button, type="primary", icon=icon, key="go-heading", on_click=on_click, args=args)


def show_notice():
    if "notice" in state:
        st.warning(state.pop("notice"), icon=":material/info:")


def tracks_picker(where):
    """What to track in the whole app. The key has the choice in it, so the browser can't bring back an old one."""
    key = f"tracks-{where}-{visitor}-{TRACKS}"
    state[key] = TRACKS
    st.segmented_control("What to track", list(KINDS), key=key, required=True,
                         on_change=lambda: storage.set_tracks(visitor, KINDS[state[key]]))


def mode_picker():
    """What to log for this entry. A new key each time, or the browser would bring back the last entry's choice."""
    if TRACKS != BOTH:
        return
    key = f"mode-{state.draft['id']}"
    state[key] = state.mode
    st.segmented_control("What to log", list(KINDS), key=key, required=True,
                         on_change=lambda: state.update(mode=state[key]))


def take_message(key):
    """Keep what was sent until it has been read, so tapping something else meanwhile doesn't lose it."""
    sent = state[key]
    if sent.audio:
        state.clip = sent.audio.getvalue()
    elif sent.text.strip():
        state.pending, state.aloud = sent.text.strip(), False
        if key == "typed":
            state.language = replies.written_in(state.pending, LANGUAGES[state.speaking])


def show_composer():
    meal, (asks, example) = state.get("add_meal"), ASKS[TRACKS]
    show_notice()
    with st.container(key="panel-composer"):
        st.header(f"What did you have for {meal.lower()}?" if meal else asks, anchor=False)
        st.chat_input(example, key="typed", accept_audio=True, submit_mode="disable", on_submit=take_message, args=("typed",))
        with st.container(horizontal=True, gap="xsmall", vertical_alignment="center"):
            with st.popover(composer_settings(), icon=":material/tune:", size="small"):
                st.selectbox("Speaking in", list(LANGUAGES), key="speaking")
                tracks_picker("settings")
                st.toggle("Read spoken entries back to me", key="speak_replies")
                if not DEMO:
                    st.button("Try with sample data", icon=":material/science:", on_click=set_demo, args=(True,))
            st.button("Hands-free", size="small", icon=":material/headset_mic:", on_click=set_hands_free, args=(True,))
            st.button("Photo", size="small", icon=":material/photo_camera:", on_click=add_from_photo)
            if TRACKS != MONEY:
                st.button("What should I eat?", size="small", icon=":material/lightbulb:", on_click=suggest_meal)


def composer_settings():
    """The settings in use, so they can be seen without opening the menu."""
    language = "Any language" if LANGUAGES[state.speaking] == "unknown" else state.speaking
    return language if TRACKS == BOTH else f"{language}, {TRACKS.lower()}"


def hear(clip):
    """Turn a recording into the next entry, or into an answer if there's a draft. A short answer keeps its language."""
    answering = "draft" in state and state.draft["heard"]
    try:
        with st.spinner("Listening…"):
            heard, spoken = ai.transcribe(clip, state.language if answering else LANGUAGES[state.speaking])
    except Exception as error:
        state.pop("clip", None)
        print("transcribe failed:", repr(error))
        st.error(ai.problem(error, "Couldn't hear that. Please record again, or type it."))
        return
    state.pop("clip", None)
    if heard.strip():
        state.pending, state.aloud = heard.strip(), True
        if "draft" in state:
            state.draft["heard"] = True
        if not answering:
            state.language = spoken if spoken in LANGUAGES.values() and spoken != "unknown" else "en-IN"
        st.rerun()
    st.warning("The recording was silent. Please try again.")


def amount_fields(item, match):
    key = item["key"]
    units = list(dict.fromkeys([*food.units_for(match), state[f"unit-{key}"]]))
    labels = unit_labels(units, lambda u: food.unit_weight(known_pack(key), u))
    st.number_input("Quantity", min_value=0.0, step=1.0, format="%g", key=f"quantity-{key}",
                    on_change=quantity_edited, args=(key,))
    st.selectbox("Unit", units, key=f"unit-{key}", format_func=labels.get, on_change=unit_edited, args=(key,))


def version_picker(key, match):
    versions = food.versions(match)
    if versions:
        state[f"made-{key}"] = next(made for made, f in versions.items() if f is match)
        st.segmented_control("How was it made?", list(versions), key=f"made-{key}", required=True,
                             on_change=pick_version, args=(key,))


def link_to(found):
    return f"[{found['site']}]({found['url']})"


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
            last_time = ", like last time" if item["like_last_time"] else ""
            site = weight_online(key) if item["guessed_weight"] else None
            weighed = f" · pack weight from {link_to(site)}" if site else ""
            st.caption(f"{shown}{last_time}{counted}{weighed}{' :gray-badge[Estimate]' if estimated else ''}")

        again = state.draft.get("again")
        if not again:
            version_picker(key, match)
        if not state[f"food-{key}"] and item["options"]:
            st.pills("Which is closest?", [*item["options"][:4], NONE_OF_THESE], key=f"closest-{key}", wrap=True,
                     on_change=pick_closest, args=(key,))
        elif not match and kcal is None:
            st.caption("This isn't in the food list. Pick a similar food below, or enter the calories yourself.")
        if item["guessed_quantity"]:
            st.pills(f"You didn't say how much, so I assumed {amount(1, unit)}. Change it?",
                     list(QUICK_AMOUNTS), key=f"quick-{key}", on_change=set_quick_amount, args=(key,))

        if again:
            with st.grid(2, min_column_width=110, gap="small"):
                amount_fields(item, match)
        with st.expander("Edit details", icon=":material/tune:", expanded=item["open"]):
            if again:
                version_picker(key, match)
            others = [label for label in [*own_packets(), *food.by_label()] if label not in item["options"]]
            typed = state[f"food-{key}"]  # a name of the user's own
            if typed and typed not in item["options"] and typed not in others:
                others.insert(0, typed)
            st.selectbox("Food", [*item["options"], *others], key=f"food-{key}", index=None,
                         placeholder="Pick a food, or type a name", accept_new_options=True,
                         on_change=update_weight, args=(key,))
            with st.grid(1 if again else 3, min_column_width=80, gap="small"):
                if not again:
                    amount_fields(item, match)
                st.number_input("Weight (g)", min_value=0.0, step=10.0, format="%g", key=f"grams-{key}",
                                on_change=weight_edited, args=(key,))
            with st.grid(4, min_column_width=110, gap="small"):
                for field, label in MACROS.items():
                    st.number_input(label, min_value=0.0, step=1.0, format="%g", key=f"{field}-{key}",
                                    placeholder="Not known", on_change=mark_edited, args=(key,))
            if item["guessed_weight"]:
                st.caption("The weight is for the pack we found online. If yours is different, enter it above."
                           if weight_online(key) else
                           "The weight is a typical one. If you know the real weight, enter it above.")
            if state[f"edited-{key}"]:
                st.caption("Using your numbers.")
            elif match and kcal is not None:
                st.caption(f"Estimate from {match['source']}, {match['confidence']} confidence.")


def show_draft():
    draft = state.draft
    st.title("Check your entry", anchor=False)
    show_notice()
    show_talk()
    slot = st.empty()
    mode_picker()
    show_draft_form()
    return slot


def show_draft_form():
    """The foods, the price and the Save button, on the page or in the pop-up."""
    draft, again = state.draft, state.draft.get("again")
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
                sites = dict.fromkeys(link_to(f) for f in (price_online(i["key"]) for i in draft["items"]) if f)
                st.caption({"last time": "This is what you paid last time. Change it if it was different.",
                            "pack": "This is the usual pack price. Change it if you paid something else.",
                            "web": f":gray-badge[Estimate] Price from {' and '.join(sites)}. Change it if you paid something else.",
                            }[draft["price_suggested"]])
            elif state.price is None:
                st.caption("Enter 0 if it was free." if state.mode == MONEY else
                           "Leave this empty to log only the calories.")
        st.button("Save entry", type="primary", icon=":material/check:", width="stretch", key="go-save-entry",
                  on_click=save_by_hand)
        if "problem" in state:
            st.error(state.pop("problem"))
        with st.container(horizontal=True, horizontal_alignment="center"):
            if not again:
                st.button("Edit the text", type="tertiary", on_click=close_draft, args=(draft["text"],))
            st.button("Cancel" if again else "Discard", type="tertiary", on_click=close_draft)


# ---- One saved food or expense, opened from the logs ----

def saved_match(item):
    """The food a saved item came from, or None."""
    if item["source"] == "Your packet":
        return next((p for p in own_packets().values() if p["name"] == item["name"]), None)
    return food.named(item["name"], item["source"]) if item["source"] else None


def open_food(entry_id, item):
    state.pop("voice", None)  # or it would play again on the way back
    match = saved_match(item)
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
    st.button(f"{category}  \n**{title}**  \n:gray[{detail}]", key=f"card-{key}", width="stretch",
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
        if entry["kind"] == {CALORIES: "money", MONEY: "calories"}.get(TRACKS):
            continue
        same = tuple(sorted((i["name"].lower(), i["quantity"], i["unit"]) for i in entry["items"]))
        same = (entry["kind"], same or entry["raw_text"].strip().lower())
        counts[same] += 1
        latest.setdefault(same, entry)
    return [latest[same] for same, _ in counts.most_common(6)]


def log_again(entry):
    """Fill the pop-up with this entry, so anything can be changed before it's logged."""
    state.language, state.aloud = "en-IN", False
    state.mode = next(name for name, kind in KINDS.items() if kind == entry["kind"]) if TRACKS == BOTH else TRACKS
    items = [{**i, "food": saved_match(i)} for i in entry["items"]]
    start_draft(expense_title(entry) if state.mode == MONEY else entry["raw_text"], {"total_price_inr": entry["total_price_inr"] or 0, "items": [
        {**i, "options": [i["food"]] if i["food"] else []} for i in items]})
    state.draft["again"], state.category = True, category_of(entry)
    for item, before in zip(state.draft["items"], items):
        key, item["open"] = item["key"], False
        state[f"food-{key}"] = state[f"food-{key}"] or before["name"]
        state[f"grams-{key}"] = before["grams"] or state[f"grams-{key}"]
        if before["grams"] and before["quantity"]:
            item["before"] = {"portion": (state[f"food-{key}"], before["unit"]),
                              "each": before["grams"] / before["quantity"]}
        if not before["food"]:
            item["own"] = {"label": state[f"food-{key}"], "grams": state[f"grams-{key}"] or 1,
                           "values": {f: before[f] for f in MACROS}}
        update_nutrition(key)
    if entry["kind"] != "calories" and entry["total_price_inr"] is not None:
        state.price = float(entry["total_price_inr"])
        # with one food, a new amount changes the price too
        state.draft["price_suggested"] = "last time" if len(items) == 1 and state.price else False


@st.dialog("Log again", on_dismiss=close_draft)
def edit_and_log():
    if "draft" not in state:  # saved or cancelled
        st.rerun()
    show_draft_form()


def show_common():
    common = common_entries()
    if not common:
        return
    with st.container(key="panel-common"):
        panel_heading("Commonly used", "Tap to edit and log")
        with st.grid(3, min_column_width=140, gap="xsmall"):
            for entry in common:
                entry_card(entry, f"again-{entry['id']}")


def entry_card(entry, key):
    detail = []
    if TRACKS != MONEY and any(i["kcal"] is not None for i in entry["items"]):
        detail.append(f"{total_of(entry['items'], 'kcal'):.0f} kcal")
    if TRACKS != CALORIES and entry["kind"] != "calories" and entry["total_price_inr"] is not None:
        detail.append(rupees(entry["total_price_inr"]))
    quick_card(category_of(entry), expense_title(entry), ", ".join(detail) or "Add again", key, log_again, (entry,))


def show_start():
    """For an empty log: choose what to track, or look around with sample data first."""
    with st.container(key="panel-start"):
        panel_heading("Start here", "You can change this later")
        tracks_picker("start")
        with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center"):
            st.caption("Log something above, or look around with two weeks of made-up entries first.", width="stretch")
            st.button("Try with sample data", icon=":material/science:", key="try-demo", on_click=set_demo, args=(True,))


def total_of(items, field):
    return sum(i[field] or 0 for i in items)


def macro_share(items, field):
    """How much of the calories came from this macro, such as "50% of calories"."""
    energy = {"protein_g": 4, "carbs_g": 4, "fat_g": 9}
    total = sum(total_of(items, f) * each for f, each in energy.items())
    return f"{total_of(items, field) * energy[field] / total:.0%} of calories" if total else ""


def show_today():
    today = ist_today()
    recent = entries_from(min(today.replace(day=1), today - timedelta(days=6)))
    week = spent([e for e in recent if made_at(e).date() > today - timedelta(days=7)])
    month = spent([e for e in recent if made_at(e).date() >= today.replace(day=1)])
    entries = [e for e in recent if made_at(e).date() == today]
    items = [i for e in entries for i in e["items"]]
    kcal, paid = total_of(items, "kcal"), [e for e in entries if e["kind"] != "calories"]
    slot = st.empty()
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
        st.subheader("Today", anchor=False)
        st.button("Goals", type="tertiary", icon=":material/flag:", key="edit-goals", on_click=edit_goals)
    eaten = [with_goal("Calories", kcal_text(kcal), count(len(items), "food"), kcal, GOALS["kcal"], kcal_text),
             *((name, f"{total_of(items, f):.0f} g", macro_share(items, f)) for name, f in MACRO_FIELDS.items())]
    bought = [("Spent", rupees(spent(entries)), count(len(paid), "purchase")),
              with_goal(f"Spent in {today:%B}", rupees(month), "", month, GOALS["budget_inr"], rupees),
              ("Last 7 days", rupees(week), ""), ("A day, on average", rupees(round(week / 7)), "Last 7 days")]
    if TRACKS == BOTH:  # the two most useful of each
        eaten, bought = eaten[:2], [bought[0], bought[1] if GOALS["budget_inr"] else ("Last 7 days", rupees(week), f"{rupees(round(week / 7))} a day")]
    totals_strip((eaten if TRACKS != MONEY else []) + (bought if TRACKS != CALORIES else []))
    if state.pop("say_totals", False) and speaks():
        part = {BOTH: "day", CALORIES: "day_kcal", MONEY: "day_spent"}[TRACKS]
        say(reply(part, kcal=float(kcal), spent=float(spent(entries))))
    return slot


@st.dialog("Your goals")
def edit_goals():
    kcal, budget = GOALS["kcal"], GOALS["budget_inr"]
    with st.form("goals_form", border=False):
        if TRACKS != MONEY:
            kcal = st.number_input("Calories a day", min_value=0.0, step=50.0, format="%g", value=kcal,
                                   placeholder="No goal", key="goal-kcal")
        if TRACKS != CALORIES:
            budget = st.number_input("Budget a month (₹)", min_value=0.0, step=100.0, format="%g", value=budget,
                                     placeholder="No goal", key="goal-budget")
        st.caption("Leave a box empty if you don't want that goal.")
        if st.form_submit_button("Save goals", type="primary", width="stretch", key="go-goals"):
            storage.set_goals(visitor, kcal, budget)
            st.rerun()


@st.dialog("Add from a photo")
def add_from_photo():
    if "packet" in state:
        return check_packet()
    kind = st.segmented_control("What is it?", PHOTO_KINDS[:1] if TRACKS == MONEY else PHOTO_KINDS, default="Bill", key="photo-kind", required=True)
    typed = ""
    if kind == "Barcode":
        typed = st.text_input("Number under the barcode", placeholder="8901491101844", key="barcode")
    photo = st.file_uploader("Or a photo of it" if kind == "Barcode" else "Take or choose a photo", ["jpg", "jpeg", "png"],
                             key="photo", max_upload_size=10)
    st.caption("The photo goes to Sarvam to be read. This app doesn't keep it.")
    if not st.button("Look it up" if typed else "Read photo", type="primary", width="stretch", key="go-read-photo",
                     disabled=not (typed or photo)):
        return
    try:
        with st.spinner("Reading… this takes about 6 seconds."):
            read = {"barcode": typed} if typed else ai.read_photo(photo.getvalue(), photo.type, kind)
            if kind == "Barcode":
                code = packets.barcode_in(read.get("barcode"))
                if code is None:
                    st.error("That barcode number doesn't look right. Check the digits, or type them in.")
                    return
                state.packet = packets.look_up(code)
                if state.packet is None:
                    del state["packet"]
                    st.error("Open Food Facts doesn't have this packet. Try a photo of its nutrition label.")
                    return
            elif kind == "Packet label":
                state.packet = packets.from_label(read)
            else:
                if not start_from_bill(read):
                    st.error("I couldn't find any items or a total on that. Try a sharper photo.")
                    return
                st.rerun()
    except Exception as error:
        if type(error).__name__ in ("RerunException", "StopException"):
            raise
        print("photo failed:", repr(error))
        st.error(ai.problem(error))
        return
    st.rerun(scope="fragment")


def start_from_bill(read):
    """Open a bill as an entry to check: its foods and what was paid, or just the money if there's no food on it."""
    lines = [i for i in read.get("items") or [] if i.get("name")]
    total = read.get("total") or sum(i.get("amount") or 0 for i in lines)
    foods = [{"name": i["name"].lower(), "brand": i["name"].lower(), "quantity": i.get("quantity") or 1,
              "unit": "serving"} for i in lines if i.get("is_food")]
    if not foods and (not total or TRACKS == CALORIES):
        return False
    is_food = bool(foods)
    if TRACKS == MONEY:
        foods = []
    find_foods(foods)
    for item in foods:  # "1 masala dosa" on a bill is a piece, "1 dal" is a serving
        units = food.units_for(item["food"])
        item["unit"] = next(u for u in ("piece", "cup", "pack", "serving", *units) if u in units)
    state.language, state.aloud = "en-IN", False
    shop = read.get("shop") or "Bill"
    if state.mode == BOTH and not foods:
        state.mode = MONEY
    start_draft(shop, {"items": foods, "total_price_inr": total})
    state.category = "Food" if is_food else guess_category(f"{shop}: " + ", ".join(i["name"] for i in lines))
    return True


def check_packet():
    """The packet that was read, to correct before it's used."""
    packet = state.packet
    with st.form("packet_form", border=False):
        name = st.text_input("Name", packet["name"], key="packet-name")
        pack_g = st.number_input("Pack weight (g)", min_value=0.0, format="%g", value=packet["pack_g"], key="packet-g",
                                 placeholder="Not known")
        st.caption("Nutrition for 100 g")
        values = {}
        with st.grid(2, min_column_width=110, gap="small"):
            for field, label in MACROS.items():
                values[field] = st.number_input(label, min_value=0.0, format="%g", value=packet[field],
                                                key=f"packet-{field}", placeholder="Not known")
        use = st.form_submit_button("Use this food", type="primary", width="stretch", key="go-packet")
    if not use:
        return
    if not name.strip() or values["kcal"] is None:
        st.error("Add a name and the calories.")
        return
    packet.update(values, name=name.strip(), pack_g=pack_g or None)
    storage.save_packet(visitor, packet)
    for key in ("packet", "packets"):  # the list is read again with this one in it
        state.pop(key, None)
    saved = next(p for p in own_packets().values() if p["name"] == packet["name"])
    state.language, state.aloud = "en-IN", False
    start_draft(packet["name"], {"total_price_inr": 0, "items": [
        {"name": packet["name"], "brand": packet["brand"], "food": saved, "options": [saved], "quantity": None,
         "unit": "pack"}]})
    state.category = "Food"
    st.rerun()


def show_ai_page():
    if "clip" in state:
        state.turn += 1  # listen again, whatever comes of this
        hear(state.clip)
    if "pending" in state:
        with st.spinner("Reading…"):
            text = state.pending
            if state.get("hands_free") and re.fullmatch(r"(stop|band karo|बंद करो|बस)[.।!]?", text.strip(), re.I):
                state.pop("pending")
                set_hands_free(False)
                st.rerun()
            try:
                if "draft" in state:
                    take_answer(text)
                else:
                    read_entry(text)
            except Exception:
                state.pop("pending", None)
                raise
            state.pop("pending", None)
    if "draft" in state and not state.draft.get("again"):
        with st.container(key="draft"):
            return show_draft()
    if "draft" in state:
        try:
            edit_and_log()
        except StreamlitAPIException:  # another pop-up was tapped before this one opened
            close_draft()
    show_added()
    show_composer()
    show_answer()
    if not entries_from(ist_today() - timedelta(days=60)):
        show_start()
    show_common()
    return show_today()


# ---- Money page ----

def by_day(entries, value):
    """[(day, total)] for the last 7 days. value: what to add up from one entry"""
    today, totals = ist_today(), Counter()
    for entry in entries:
        totals[made_at(entry).date()] += value(entry)
    days = [today - timedelta(days=ago) for ago in range(6, -1, -1)]
    return [("Today" if day == today else f"{day:%a}", round(totals[day])) for day in days]


def show_week(rows, note, show, title="Last 7 days", lit="Today"):
    """Seven bars, with the one called lit in green. rows: [(day, total)], show: how to write a total"""
    most = max(value for _, value in rows)
    with st.container(key=f"panel-{title.replace(' ', '-').lower()}"):
        panel_heading(title, note)
        st.html('<ol class="week">' + "".join(
            f'<li{" class=lit" if day == lit else ""}><i><u style="height: {100 * value / most if most else 0:.0f}%"></u></i>'
            f'<b>{show(value)}</b>{day}</li>' for day, value in rows) + "</ol>")


def use_shortcut(shortcut):
    added(storage.save_entry(visitor, shortcut["name"], shortcut["price_inr"], [], "money", shortcut["category"]),
          f"{shortcut['name']}, {rupees(shortcut['price_inr'])}")


def show_shortcuts():
    shortcuts = storage.shortcuts(visitor)
    with st.container(key="panel-shortcuts"):
        with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False,
                          key="head-shortcuts"):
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
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False):
        st.caption(f"{count(len(found), 'purchase')}, {rupees(spent(found))} in total", width="content")
        st.download_button("CSV", as_csv(found), f"purchases-{today}.csv", "text/csv", icon=":material/download:",
                           size="small", on_click="ignore", help="Download these purchases as a spreadsheet file")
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


def as_csv(expenses):
    """The purchases as a file for Excel or Sheets."""
    file = io.StringIO()
    rows = csv.writer(file)
    rows.writerow(["Date", "Time", "What", "Category", "Paid (INR)", "Calories (kcal)"])
    for e in expenses:
        # a leading quote stops a spreadsheet from running text such as "=1+1" as a formula
        safe = "'" + expense_title(e) if expense_title(e)[:1] in ("=", "+", "-", "@") else expense_title(e)
        rows.writerow([f"{made_at(e):%Y-%m-%d}", f"{made_at(e):%H:%M}", safe, category_of(e), e["total_price_inr"],
                       round(total_of(e["items"], "kcal")) if e["items"] else ""])
    return file.getvalue().encode("utf-8-sig")


def show_patterns(expenses, today):
    """When, how much at a time, and on what, for the chosen period."""
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", key="patterns"):
        st.subheader("Your habits", anchor=False)
        days = PERIODS[st.segmented_control("Period", list(PERIODS), default="Last 30 days", key="habit_period",
                                            required=True, label_visibility="collapsed")]
    found = [e for e in expenses if days is None or made_at(e).date() > today - timedelta(days=days)]
    if not found:
        with st.container(key="panel-no-habits"):
            st.caption("Nothing bought in this period.")
        return
    left, right = st.columns([3, 2], gap="small")
    with left:
        rows = insights.by_weekday([(made_at(e).date(), e["total_price_inr"]) for e in found], today)
        most = max(rows, key=lambda row: row[1])[0]
        show_week(rows, f"Most on {most}", rupees, "Average by day of the week", most)
    with right, st.container(key="panel-sizes"):
        panel_heading("Purchase sizes", count(len(found), "purchase"))
        sizes = insights.by_size([e["total_price_inr"] for e in found])
        share_bars([(f"{name} ({times}×)", rupees(total), total / (spent(found) or 1)) for name, times, total in sizes])
    with st.container(key="panel-most"):
        panel_heading("What you buy most", "By number of times")
        rows = insights.most_bought([(expense_title(e), e["total_price_inr"]) for e in found])
        st.html('<table class="habits"><thead><tr><th>What</th><th>Times</th><th>Average</th><th>Share</th><th>Total</th></tr></thead><tbody>'
                + "".join(f"<tr><th>{escape(name)}</th><td>{times}×</td><td>{rupees(round(total / times))}</td>"
                          f"<td>{total / (spent(found) or 1):.0%}</td><td>{rupees(total)}</td></tr>" for name, times, total in rows)
                + "</tbody></table>")


def share_bars(rows):
    """rows: [(label, value, share of the full bar)]"""
    st.html('<div class="shares">' + "".join(
        f'<div><span>{escape(label)}</span><b>{value}</b><i><u style="width: {share:.1%}"></u></i></div>'
        for label, value, share in rows) + "</div>")


def show_categories(expenses):
    totals = Counter()
    for entry in expenses:
        totals[category_of(entry)] += entry["total_price_inr"]
    if not spent(expenses):
        return
    with st.container(key="panel-categories"):
        panel_heading("Where it went", f"{ist_today():%B}")
        share_bars([(category, rupees(total), total / spent(expenses))
                    for category, total in totals.most_common() if total])


def show_money_page():
    today = ist_today()
    expenses = [e for e in storage.entries_since(visitor, datetime.min.replace(year=2000, tzinfo=IST))
                if e["kind"] != "calories"]
    month = [e for e in expenses if made_at(e).date() >= today.replace(day=1)]
    rows = by_day(expenses, lambda entry: entry["total_price_inr"])
    week = sum(value for _, value in rows)
    page_heading("Money", "Add purchase", ":material/add:", add_purchase)
    show_added()
    totals_strip([with_goal(f"{today:%B}", rupees(round(spent(month))), count(len(month), "purchase"), spent(month),
                            GOALS["budget_inr"], lambda value: rupees(round(value))),
                  ("Today", rupees(rows[-1][1]), count(sum(made_at(e).date() == today for e in month), "purchase")),
                  ("Last 7 days", rupees(week), f"Most on {max(rows, key=lambda row: row[1])[0]}" if week else ""),
                  ("A day, on average", rupees(round(week / 7)), "Last 7 days")])
    left, right = st.columns([3, 2], gap="small")
    with left:
        show_week(rows, f"Most: {rupees(max(value for _, value in rows))}", rupees)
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
    if expenses:
        show_patterns(expenses, today)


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
    kcal = total_of(eaten, "kcal")
    totals_strip([with_goal("Calories", kcal_text(kcal), count(len(eaten), "food"), kcal, GOALS["kcal"], kcal_text),
                  *((name, f"{total_of(eaten, f):.0f} g", macro_share(eaten, f)) for name, f in MACRO_FIELDS.items())])
    if any(total_of(eaten, f) for f in MACRO_FIELDS.values()):
        st.html('<div class="macros">' + "".join(
            f'<i style="background: {MACRO_COLOURS[name]}; flex: {total_of(eaten, f) * (9 if name == "Fat" else 4):.1f}"></i>'
            for name, f in MACRO_FIELDS.items()) + "</div>")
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


    show_food_insights()


def show_food_insights():
    entries = entries_from(ist_today() - timedelta(days=29))
    if not any(e["items"] for e in entries):
        return
    left, right = st.columns(2, gap="small")
    with left:
        rows = by_day(entries, lambda entry: total_of(entry["items"], "kcal"))
        logged = [value for _, value in rows if value]
        show_week(rows, f"{sum(logged) / len(logged):,.0f} kcal a day" if logged else "", kcal_text)
    value = insights.protein_for_money(entries) if TRACKS == BOTH else None
    if value:
        protein, kcal, ranked = value
        with right, st.container(key="panel-value"):
            panel_heading("Protein for your money", "Last 30 days")
            st.markdown(f"₹10 spent on food got you **{protein:.1f} g of protein** and {kcal:.0f} kcal.")
            share_bars([(name, f"{each:.1f} g per ₹10", each / (ranked[0][1] or 1)) for name, each in ranked[:5]])


def show_meal(meal, eaten, can_add):
    if not eaten and (meal is None or not can_add):
        return
    with st.container(key=f"panel-meal-{meal}", gap="small"):
        if eaten:
            panel_heading(meal or "Other", f"{total_of([i for _, i in eaten], 'kcal'):,.0f} kcal")
        else:
            with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center",
                              wrap=False, key=f"head-{meal}"):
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
    for key in ("opened", "voice", "add_meal", "answered"):
        state.pop(key, None)


visitor = visitor_id()
DEMO = st.query_params.get("demo") == "1"
if DEMO:
    visitor = demo_id(visitor)
GOALS = storage.goals(visitor)
TRACKS = next(name for name, kind in KINDS.items() if kind == GOALS["tracks"])  # food and money, or just one of them
if "draft" not in state:
    state.mode = TRACKS  # when it's both, one entry can still go in only one log
pages = [name for name in PAGES if name != {CALORIES: "Money", MONEY: "Food"}.get(TRACKS)]
if state.get("page") not in pages:  # a refresh stays on the same page
    state.page = st.query_params.get("page") if st.query_params.get("page") in pages else "AI"
with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False,
                  key="top"):
    st.markdown(":material/receipt_long: **Food + expense tracker**", width="content")
    page = st.segmented_control("Page", pages, format_func=lambda name: f"{PAGES[name]} {name}", key="page",
                                required=True, on_change=page_changed, label_visibility="collapsed")
    today_so_far = entries_from(ist_today())
    so_far = [f'{total_of([i for e in today_so_far for i in e["items"]], "kcal"):,.0f} kcal'] if TRACKS != MONEY else []
    so_far += [rupees(spent(today_so_far))] if TRACKS != CALORIES else []
    st.html('<p class="so-far" title="Today so far">' + "".join(f"<span>{each}</span>" for each in so_far) + "</p>",
            width="content")
st.query_params["page"] = page
if "saved" in state:
    st.toast(state.pop("saved"), icon=":material/check_circle:")
if "draft" in state:
    keep_draft()
if DEMO:
    with st.container(horizontal=True, horizontal_alignment="distribute", vertical_alignment="center", wrap=False, key="demo-bar"):
        st.markdown("**Sample data.** Try anything here. Your own log stays as it is.", width="stretch")
        st.button("Exit", icon=":material/logout:", size="small", key="exit-demo", on_click=set_demo, args=(False,))
hands_free_slot = st.container()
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
        if page != "Money" and TRACKS != MONEY:
            st.caption("Nutrition values are estimates. Data: [Katori](https://getkatori.com/data) "
                       "and [Indian Packaged Foods](https://data.mendeley.com/datasets/rhswn9z9xr/1), both CC BY 4.0, "
                       "[INDB](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-), "
                       "[USDA](https://fdc.nal.usda.gov), [IFCT 2017](https://www.nin.res.in) "
                       "and [Open Food Facts](https://world.openfoodfacts.org) (ODbL).")
if not DEMO:
    sync_browser_copy()
if page == "AI" and "opened" not in state:
    play_reply(reply_slot)
    if state.get("hands_free"):
        show_hands_free(hands_free_slot)
