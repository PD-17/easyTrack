"""Everything that calls Sarvam."""
import json

import streamlit as st
from sarvamai import SarvamAI

# Words Saaras should listen for. Add dishes and brands it gets wrong (50 at most).
KEYTERMS = ["samosa", "chai", "roti", "chole", "dal", "idli", "dosa", "poha", "pani puri",
            "Balaji Masala Masti", "Tomato Twist", "Theatre Project"]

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
                    "quantity": {"type": "number"},
                    "unit": {"type": "string", "enum": UNITS},
                    "price_inr": {"type": "number"},
                    "price_is_for": {"type": "string", "enum": ["one", "all"]},
                },
                "required": ["name", "quantity", "unit", "price_inr", "price_is_for"],
                "additionalProperties": False,
            },
        },
        "total_price_inr": {"type": "number"},
    },
    "required": ["items", "total_price_inr"],
    "additionalProperties": False,
}

PROMPT = """You turn a food diary entry, in any Indian language, into JSON.
- name: the common dish name in English letters, singular, lowercase: samosa, chai, roti, chana masala. Keep brand names.
- quantity: a number. "ek" is 1, "do" is 2, "aadha" is 0.5. Use 1 if not stated.
- unit: if they say one, always keep it: plate (प्लेट), katori (कटोरी), bowl, glass, cup, pack, gram. If they don't, use "piece" for countable food, "cup" for tea, "pack" for packets, "serving" otherwise.
- price_inr: the price stated for that item, or 0 if none was stated for it.
- price_is_for: "one" if that price is for each piece, otherwise "all".
- total_price_inr: only a total they state for the whole entry, otherwise 0. Do not add anything up.
Never add a food that was not mentioned. Never estimate calories or prices."""


@st.cache_resource
def client():
    return SarvamAI(api_subscription_key=st.secrets["SARVAM_API_KEY"])


def transcribe(audio_bytes, language):
    """language is a code such as 'hi-IN', or 'unknown' to auto-detect."""
    result = client().speech_to_text.transcribe(
        file=("entry.wav", audio_bytes, "audio/wav"),
        model="saaras:v4", mode="transcribe", language_code=language,
        keyterms=KEYTERMS)
    return result.transcript


def total_price(data):
    """The stated total, or the item prices added up. 0 means no price was stated."""
    if data["total_price_inr"] > 0:
        return data["total_price_inr"]
    return sum(max(0, i["price_inr"]) * (i["quantity"] if i["price_is_for"] == "one" else 1)
               for i in data["items"])


def parse(text):
    response = client().chat.completions(
        model="sarvam-105b",
        messages=[{"role": "system", "content": PROMPT}, {"role": "user", "content": text}],
        temperature=0.1,
        reasoning_effort=None,
        max_tokens=1000,
        response_format={"type": "json_schema", "json_schema": {
            "name": "food_entry", "strict": True, "schema": SCHEMA}})
    data = json.loads(response.choices[0].message.content)
    data["items"] = [i for i in data["items"] if i["name"].strip() and i["quantity"] > 0]
    data["total_price_inr"] = total_price(data)
    return data
