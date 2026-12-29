"""Everything that calls Sarvam."""
import base64
import json
import re

import streamlit as st
from sarvamai import SarvamAI

# Words Saaras should listen for. Add dishes and brands it gets wrong (50 at most).
KEYTERMS = ["samosa", "chai", "roti", "chole", "dal", "idli", "dosa", "poha", "pani puri",
            "Balaji Masala Masti", "Tomato Twist", "Theatre Project"]

# Bulbul voices that suit a language. The default voice speaks all 11.
VOICE = "shubh_enhi_ads"
VOICES = {"hi-IN": "ritu_hi_conversation", "gu-IN": "pooja_gu_conversational"}

UNITS = ["piece", "pack", "serving", "plate", "bowl", "katori", "cup", "glass", "gram"]

SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "brand": {"type": "string"},
                    "amount_said": {"type": "string"},
                    "quantity": {"type": "number"},
                    "unit": {"type": "string", "enum": UNITS},
                    "price_said": {"type": "string"},
                    "price_inr": {"type": "number"},
                    "price_is_for": {"type": "string", "enum": ["one", "all"]},
                },
                "required": ["name", "brand", "amount_said", "quantity", "unit", "price_said", "price_inr", "price_is_for"],
                "additionalProperties": False,
            },
        },
        "total_price_inr": {"type": "number"},
    },
    "required": ["items", "total_price_inr"],
    "additionalProperties": False,
}

PROMPT = """You turn a food diary entry, in any Indian language, into JSON. Entries are often typed quickly, with no grammar.
- items: one item for every separate food. Split foods joined by "and", "with", "aur" or just a space: "dal chawal" is dal and rice, "roti sabzi" is roti and sabzi, "pasta with fries" is pasta and french fries. Keep a dish that has one name together: chole bhature, pav bhaji, vada pav, pani puri, masala dosa.
- name: the common dish name in English letters, singular, lowercase: samosa, chai, roti, chana masala. Keep brand names in it.
- brand: the company or branded product they named, such as "maggi", "lays", "kurkure", "parle-g", "amul", "burger king". Use "" for plain foods such as chips, noodles, biscuit, cookie, cold drink or paneer. Never guess a brand.
- amount_said: copy the words that give this item's amount: "2", "ek", "a bowl", "aadha plate", "x3", "100g". Use "" if they gave no amount for it. A price is not an amount.
- quantity: amount_said as a number. "ek", "a" and "one" are 1, "do" is 2, "aadha" is 0.5, "100g" is 100, "half kg" is 500. Use 1 if amount_said is "".
- unit: "gram" for a weight. If they say plate (प्लेट), katori (कटोरी), bowl, glass, cup or pack, keep it. Otherwise use "piece" for countable food, "cup" for tea and coffee, "pack" for packets, "serving" for the rest.
- price_said: copy the words that give this item's own price: "90", "20 rs", "@ 60". Use "" if it has none.
- price_inr: price_said as a number, or 0. "rs", "rupaye", "₹" and "@" mark a price, and so does a bare number of 10 or more at the end: "momos 60" cost 60.
- price_is_for: "one" if that price is for each piece ("each", "@", "ka ek"), otherwise "all".
- total_price_inr: only a total they state for the whole entry, otherwise 0. If several foods come before a single price, that price is the total. Do not add anything up.
Every number they say belongs somewhere: an amount, a price or the total.
Only food and drink are items. For anything else, such as travel or shopping, give no items and put the price in total_price_inr.
Never add a food that was not mentioned. Never estimate amounts, calories or prices."""


def _example(name, brand, said, quantity, unit, price=0, price_is_for="all", price_said=None):
    return {"name": name, "brand": brand, "amount_said": said, "quantity": quantity, "unit": unit,
            "price_said": price_said or (str(price) if price else ""), "price_inr": price,
            "price_is_for": price_is_for}


EXAMPLES = [
    ("noodles with manchurian around 150g, 200 rs",
     [_example("noodles", "", "around 150g", 150, "gram"),
      _example("manchurian", "", "", 1, "serving")], 200),
    ("idli x3 @ 15", [_example("idli", "", "x3", 3, "piece", 15, "one", "@ 15")], 0),
    ("kurkure 20", [_example("kurkure", "kurkure", "", 1, "pack", 20)], 0),
    ("ate thali 150", [_example("thali", "", "", 1, "serving", 150)], 0),
    ("3 puri bhaji 50",
     [_example("puri", "", "3", 3, "piece"), _example("bhaji", "", "", 1, "serving")], 50),
    ("2 dosa 80 and a lassi 30",  # a price after each food
     [_example("dosa", "", "2", 2, "piece", 80), _example("lassi", "", "a", 1, "glass", 30)], 0),
    ("auto 50 rs", [], 50),
    ("एक समोसा और दो चाय",
     [_example("samosa", "", "एक", 1, "piece"), _example("chai", "", "दो", 2, "cup")], 0),
]


@st.cache_resource
def client():
    return SarvamAI(api_subscription_key=st.secrets["SARVAM_API_KEY"])


def transcribe(audio_bytes, language):
    """(text, language code). language is a code such as 'hi-IN', or 'unknown' to auto-detect."""
    result = client().speech_to_text.transcribe(
        file=("entry.wav", audio_bytes, "audio/wav"),
        model="saaras:v4", mode="transcribe", language_code=language,
        keyterms=KEYTERMS)
    return result.transcript, result.language_code or language


def speak(text, language):
    """MP3 audio of the text, from Bulbul."""
    result = client().text_to_speech.convert(
        text=text[:1000], language_code=language, model="bulbul:v4-flash", speaker=VOICES.get(language, VOICE),
        enable_preprocessing=True, output_audio_codec="mp3", request_options={"timeout_in_seconds": 15})
    return base64.b64decode("".join(result.audios))


SURE = 0.6  # below this, the app asks instead of picking a food by itself


def total_price(data):
    """The stated total, or the item prices added up. 0 means no price was stated."""
    if data["total_price_inr"] > 0:
        return data["total_price_inr"]
    return sum(max(0, i["price_inr"]) * ((i["quantity"] or 1) if i["price_is_for"] == "one" else 1)
               for i in data["items"])


def choose(questions):
    """questions: {name: [food, ...]}. Returns {name: (match or None, foods most likely first)}.

    Sarvam Prism gives every option a probability, so unsure matches can go to the user.
    """
    asked = {}
    for n, (name, foods) in enumerate(questions.items()):
        criteria = {str(i): f["name"] + (f" (packaged, brand {f['brand']})" if f["brand"] else "")
                    for i, f in enumerate(foods, 1)}
        criteria["0"] = "None of the other options is the same food as what they ate"
        asked[str(n)] = {
            "type": "choice", "criteria": criteria,
            "instructions": f'Someone in India says they ate "{name}". Which food database entry is '
                            "that same food? Spelling and language may differ. Sharing only a word "
                            "is not enough: milk is not milk cake."}
    answers = client().decisions.create(
        model="sarvam-prism", questions=asked,
        state="Matching foods from an Indian food diary to database entries.").answers

    results = {}
    for n, (name, foods) in enumerate(questions.items()):
        answer = answers[str(n)]
        chance = answer.probabilities
        order = sorted(range(1, len(foods) + 1), key=lambda i: -chance[str(i)])
        sure = answer.choice != "0" and chance[answer.choice] >= SURE
        results[name] = (foods[int(answer.choice) - 1] if sure else None, [foods[i - 1] for i in order])
    return results


def category(text, categories):
    """The spending category that fits a purchase such as "auto 50 rs". categories: {name: what it covers}"""
    names = list(categories)
    answer = client().decisions.create(
        model="sarvam-prism", state=f'Someone in India wrote this in their expense log: "{text}"',
        questions={"category": {"type": "choice", "instructions": "Which kind of spending is this?",
                                "criteria": {str(i): categories[name] for i, name in enumerate(names)}}},
    ).answers["category"]
    return names[int(answer.choice)]


def _tidy(item):
    """Weights are read by code, not by the model, and a missing amount becomes None."""
    said = item.pop("amount_said").strip().lower()
    weight = re.search(r"(\d+(?:\.\d+)?)\s*(kg|kilo|g|gm|gms|gram|grams)\b", said)
    if weight:
        item["unit"] = "gram"
        item["quantity"] = float(weight[1]) * (1000 if weight[2].startswith("k") else 1)
    elif not said or item["quantity"] <= 0:
        item["quantity"] = None
        if item["unit"] == "gram":
            item["unit"] = "serving"
    if item["brand"].lower() not in item["name"].lower():
        item["name"] = f"{item['brand']} {item['name']}"
    return item


def _missed_price(item, text):
    """The model sometimes skips a price that follows its food: "fries 90 and a coke 40"."""
    said = re.escape(item["name"])
    price = re.search(rf"(?<!\w){said}\s*(?:for|rs\.?|₹|@|-)?\s*(\d+(?:\.\d+)?)(?:\s*(?:rs|rupees|rupaye|rupay|₹)\b\.?|\s*/-)?"
                      r"(?=\s*(?:$|,|\+|&|(?:and|aur|or|plus|ne|और)\s))", text, re.I)
    return float(price[1]) if price and float(price[1]) >= 5 else 0


def _ask(text):
    messages = [{"role": "system", "content": PROMPT}]
    for said, items, total in EXAMPLES:
        answer = json.dumps({"items": items, "total_price_inr": total}, ensure_ascii=False)
        messages += [{"role": "user", "content": said}, {"role": "assistant", "content": answer}]
    response = client().chat.completions(
        model="sarvam-105b",
        messages=[*messages, {"role": "user", "content": text}],
        temperature=0.1,
        reasoning_effort=None,
        max_tokens=1000,
        response_format={"type": "json_schema", "json_schema": {
            "name": "food_entry", "strict": True, "schema": SCHEMA}})
    return json.loads(response.choices[0].message.content)


def parse(text):
    """Items and the stated total. An item's quantity is None when no amount was mentioned."""
    try:
        data = _ask(text)
    except json.JSONDecodeError:  # now and then the model never finishes its JSON
        data = _ask(text)
    data["items"] = [_tidy(i) for i in data["items"] if i["name"].strip()]
    if any(i["price_inr"] for i in data["items"]):  # only when prices are given food by food
        numbers = [float(n) for n in re.findall(r"\d+(?:\.\d+)?", text)]
        for item in data["items"]:
            missed = 0 if item["price_inr"] else _missed_price(item, text)
            used = sum(i["price_inr"] == missed for i in data["items"])
            if missed and numbers.count(missed) > used:  # "fafda jalebi 80" has one price, not two
                item["price_inr"], item["price_is_for"] = missed, "all"
                added = total_price({**data, "total_price_inr": 0})
                data["total_price_inr"] = max(data["total_price_inr"], added)  # it may have left this out
    data["total_price_inr"] = total_price(data)
    return data
