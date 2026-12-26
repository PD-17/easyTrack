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
        "items": [food.look_up(i["name"], i["quantity"], i["unit"]) for i in parsed["items"]]}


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
    for item in draft["items"]:
        amount = f"{item['quantity']:g} {item['unit']}"
        if item["kcal"] is None:
            st.warning(f"{item['name']} ({amount}): not in the food database yet, "
                       "so it saves without calories.")
        else:
            st.write(f"**{item['name']}** ({amount}): about {item['kcal']} kcal. "
                     f"Source: {item['source']}, {item['confidence']} confidence")
    price = st.number_input("Total paid (₹)", min_value=0.0, step=5.0,
                            value=draft["price"], key=f"price-{draft['id']}")
    if price == 0:
        st.info("No price heard. Enter it above, or save as ₹0.")
    save, discard = st.columns(2)
    if save.button("Save", type="primary", width="stretch"):
        try:
            db().rpc("save_entry", {"p_visitor": visitor, "p_text": draft["text"],
                                    "p_total": price, "p_items": draft["items"]}).execute()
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
st.caption("Nutrition values are estimates. Dish data: [Katori](https://getkatori.com/data), CC BY 4.0.")
