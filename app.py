import uuid
from datetime import datetime, time
from zoneinfo import ZoneInfo

import streamlit as st
from supabase import create_client

import ai
import food

IST = ZoneInfo("Asia/Kolkata")
LANGUAGES = {"Detect for me": "unknown", "Hindi": "hi-IN", "English": "en-IN",
             "Marathi": "mr-IN", "Gujarati": "gu-IN", "Bengali": "bn-IN", "Punjabi": "pa-IN",
             "Tamil": "ta-IN", "Telugu": "te-IN", "Kannada": "kn-IN", "Malayalam": "ml-IN",
             "Odia": "od-IN"}

st.set_page_config(page_title="Food + expense tracker", page_icon="🍛")


@st.cache_resource
def db():
    return create_client(st.secrets["SUPABASE_URL"], st.secrets["SUPABASE_KEY"])


@st.cache_data(ttl=3600, show_spinner=False)
def load_indb():
    """INDB lives only in Supabase. Supabase returns at most 1,000 rows a time."""
    rows = []
    while True:
        page = (db().table("indb_dishes").select("name, kcal_100g, protein_100g")
                .eq("flagged", False).order("food_code")
                .range(len(rows), len(rows) + 999).execute().data)
        rows += page
        if len(page) < 1000:
            break
    return [food.from_indb(r) for r in rows]


def indb_foods():
    try:
        return load_indb()
    except Exception as error:  # the other databases still work
        print("INDB not available:", repr(error))
        return []


def find_foods(names):
    """Exact names first, then a search of every database, with Sarvam picking the match."""
    indb = indb_foods()
    found, unsure = {}, {}
    for name in names:
        found[name] = {"food": food.exact(name, indb), "options": []}
        if found[name]["food"] is None:
            options = food.candidates(name, indb)
            if options:
                unsure[name] = options
    if unsure:
        for name, (match, options) in ai.choose(unsure).items():
            found[name] = {"food": match, "options": options}
    return found


def visitor_id():
    """A random ID kept in the page address, so a refresh keeps your entries."""
    try:
        return str(uuid.UUID(st.query_params.get("v", "")))
    except ValueError:
        st.query_params["v"] = str(uuid.uuid4())
        return st.query_params["v"]


def make_draft(text):
    try:
        parsed = ai.parse(text)
        foods = find_foods([i["name"] for i in parsed["items"]])
    except Exception as error:
        print("parse failed:", repr(error))
        st.error("Couldn't read that entry. Please try again.")
        return
    if not parsed["items"]:
        st.warning("I didn't find any food in that. Try: 2 samosa and 1 chai, 40 rupees")
        return
    st.session_state.draft = {
        "id": str(uuid.uuid4()),
        "text": text,
        "price": float(parsed["total_price_inr"]),
        "items": [{**i, **foods[i["name"]]} for i in parsed["items"]]}


visitor = visitor_id()
st.title("🍛 Food + expense tracker")
if st.session_state.pop("saved", False):
    st.success("Saved to both logs.")

# 1. Type or speak
with st.form("typed", clear_on_submit=True):
    typed = st.text_input("What did you eat, and what did it cost?",
                          placeholder="Do samose aur ek chai, 40 rupaye")
    if st.form_submit_button("Add") and typed.strip():
        make_draft(typed.strip())

language = st.selectbox("Speaking in", list(LANGUAGES))
clip = st.audio_input("Or tap to speak (up to 30 seconds)")
if clip and st.button("Use this recording"):
    try:
        heard = ai.transcribe(clip.getvalue(), LANGUAGES[language])
    except Exception as error:
        print("transcribe failed:", repr(error))
        st.error("Couldn't hear that. Please record again, or type it.")
    else:
        if heard.strip():
            make_draft(heard.strip())
        else:
            st.warning("The recording was silent. Please try again.")

# 2. Check, then save
draft = st.session_state.get("draft")
if draft:
    st.subheader("Check before saving")
    st.caption(f"I understood: {draft['text']}")
    log_rows = []
    for n, item in enumerate(draft["items"]):
        match, unit, quantity = item["food"], item["unit"], item["quantity"]
        amount = f"{quantity:g} {unit}"
        if item["options"]:  # not an exact name, so let the user correct the match
            choices = [None, *item["options"]]
            match = st.selectbox(
                f"Which food is \"{item['name']}\"?", choices,
                index=choices.index(match), key=f"match-{draft['id']}-{n}",
                format_func=lambda f: f"{f['name']} ({f['source']})" if f else "None of these")
        grams = food.grams_for(match, quantity, unit) if match else None
        if match and grams is None:
            each = st.number_input(f"{match['name']}: grams in one {unit}? (check the pack)",
                                   min_value=0.0, step=5.0, key=f"grams-{draft['id']}-{n}")
            grams = quantity * each or None
        row = food.log_row(item["name"], quantity, unit, match, grams)
        log_rows.append(row)
        if match is None:
            st.warning(f"{row['name']} ({amount}): no match yet, "
                       "so it saves without calories.")
        elif row["kcal"] is None:
            st.warning(f"{row['name']} ({amount}): add the weight above to count its calories.")
        else:
            st.write(f"**{row['name']}** ({amount}, {row['grams']:g} g): about {row['kcal']} kcal. "
                     f"Source: {row['source']}, {row['confidence']} confidence")
    price = st.number_input("Total paid (₹)", min_value=0.0, step=5.0,
                            value=draft["price"], key=f"price-{draft['id']}")
    if price == 0:
        st.info("No price heard. Enter it above, or save as ₹0.")
    save, discard = st.columns(2)
    if save.button("Save", type="primary", width="stretch"):
        try:
            db().rpc("save_entry", {"p_visitor": visitor, "p_text": draft["text"],
                                    "p_total": price, "p_items": log_rows}).execute()
        except Exception as error:
            print("save failed:", repr(error))
            st.error("Couldn't save. Your entry is still here, so try again.")
        else:
            del st.session_state["draft"]
            st.session_state.saved = True
            st.rerun()
    if discard.button("Discard", width="stretch"):
        del st.session_state["draft"]
        st.rerun()

# 3. Today's logs, both read from the same saved entries
start = datetime.combine(datetime.now(IST).date(), time.min, IST)
entries = (db().table("entries").select("*, entry_items(*)").eq("visitor_id", visitor)
           .gte("created_at", start.isoformat()).order("created_at", desc=True).execute().data)
items = [i for e in entries for i in e["entry_items"]]

st.subheader("Today")
kcal, protein, spent = st.columns(3)
kcal.metric("Calories", f"{sum(i['kcal'] or 0 for i in items):.0f} kcal")
protein.metric("Protein", f"{sum(i['protein_g'] or 0 for i in items):.0f} g")
spent.metric("Spent", f"₹{sum(e['total_price_inr'] for e in entries):.0f}")
missing = sum(i["kcal"] is None for i in items)
if missing:
    st.caption(f"{missing} item(s) have no calories yet, so the real total is higher.")

calorie_log, expense_log = st.tabs(["Calorie log", "Expense log"])
calorie_log.dataframe([{"Food": i["name"], "Quantity": f"{i['quantity']:g} {i['unit']}",
                        "kcal": i["kcal"], "Protein (g)": i["protein_g"]} for i in items],
                      hide_index=True)
expense_log.dataframe([{"Entry": e["raw_text"], "₹": e["total_price_inr"]} for e in entries],
                      hide_index=True)
st.caption("Nutrition values are estimates. Data: [Katori](https://getkatori.com/data) "
           "and [Indian Packaged Foods](https://data.mendeley.com/datasets/rhswn9z9xr/1), both CC BY 4.0, "
           "and [INDB](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-).")
