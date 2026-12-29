"""Finds a packet's weight and price on the internet, for packets food.db doesn't know well enough.

The search is Tavily's and needs TAVILY_API_KEY in the secrets. Without a key, or when anything goes wrong,
nothing is found and the app carries on with its own estimate.
"""
import json
import math
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from statistics import median_low
from urllib.parse import quote, urlsplit

import streamlit as st

import ai
import packets

SEARCH = "https://api.tavily.com/search"
# Grocery shops that list one pack's weight and price. Marketplaces and other sites mix in sets, resellers and old prices.
SHOPS = ["bigbasket.com", "blinkit.com", "zepto.com", "zeptonow.com", "jiomart.com", "dmart.in", "swiggy.com"]
NEAR = 0.25  # packs within about 25% count as the same size or price


def ready():
    return bool(_key())


def _key():
    try:
        return st.secrets.get("TAVILY_API_KEY", "").strip()
    except FileNotFoundError:  # no secrets at all
        return ""


@st.cache_data(show_spinner=False, ttl="7d", max_entries=500)
def _packs(name):
    """Every pack of this product that the first few search results mention, with its weight and price."""
    query = {"query": f"{name} pack MRP price net weight", "max_results": 6, "include_domains": SHOPS}
    request = urllib.request.Request(SEARCH, json.dumps(query).encode(), {
        "Content-Type": "application/json", "Authorization": f"Bearer {_key()}"})
    with urllib.request.urlopen(request, timeout=8) as answer:
        results = json.load(answer)["results"]
    pages = [f"{r['title']}\n{r['content']}"[:1500] for r in results]
    found = []
    for pack in ai.read_packs(name, pages) if pages else []:
        grams, price, url = packets.grams(pack["weight"]), pack["price_inr"], results[pack["result"]]["url"]
        if grams and 3 <= grams <= 3000 and url.startswith("https://"):
            fair = 1 <= price <= 3000 and 0.03 <= price / grams <= 2.2
            found.append({"pack_g": grams, "price_inr": price if fair else None, "url": quote(url, safe=":/?&=%#+,;@~"),
                          "site": urlsplit(url).hostname.removeprefix("www.")})
    rates = [p["price_inr"] / p["pack_g"] for p in found if p["price_inr"]]
    for pack in found:  # far dearer than the others for the same amount: most likely a set of several packs
        if pack["price_inr"] and pack["price_inr"] / pack["pack_g"] > 2 * median_low(rates):
            pack["price_inr"] = None
    return found


def _pick(packs, weight, price, typical):
    """The pack that fits what we know: its weight, or else its price, or else the most ordinary size for one person."""
    def off(a, b):
        return abs(math.log(a / b))
    if weight:
        same = [p for p in packs if p["price_inr"] and off(p["pack_g"], weight) <= NEAR]
        return min(same, key=lambda p: (off(p["pack_g"], weight), p["price_inr"]), default=None)
    if price:
        same = [p for p in packs if p["price_inr"] and off(p["price_inr"], price) <= NEAR]
        if same:
            return min(same, key=lambda p: off(p["price_inr"], price))
    return min(packs, key=lambda p: (not p["price_inr"], off(p["pack_g"], typical) * (1.5 if p["pack_g"] > typical else 1),
                                      p["price_inr"] or 0),
               default=None)


def _find(wanted):
    try:
        return _pick(_packs(wanted["name"].lower()), wanted["weight"], wanted["price"], wanted["typical"])
    except Exception as error:
        print("web search failed:", repr(error))
        return None


def find(wanted):
    """The best pack for each packet, or None. wanted: a name, the weight and price we know, and a typical weight"""
    if not wanted or not ready():
        return [None] * len(wanted)
    with ThreadPoolExecutor(3) as pool:
        return list(pool.map(_find, wanted))
