# Food + Expense Tracker (Sarvam Year-End Hackathon 2026)

Project brief exported from a planning chat on 26 Dec 2026. App code was started the same day.

## What we're building

An app where the user says or types what they ate, how much, and what it cost. One entry updates **both** the calorie log and the expense log.

Example: "Do samose aur ek chai, 40 rupaye" -> parsed into items, calories looked up, Rs 40 recorded, both logs updated.

## Status of decisions

**Decided**
- Combined calorie + expense tracking from a single entry
- Look up a local food database first, then fall back to web search for estimates
- Voice mode as well as typing. It must recognise Indian regional languages (see "Voice mode and languages")
- A good Indian dish database
- A separate database for common Indian packaged foods (Balaji, Too Yumm, The Theatre Project, etc.)
- Stack: Streamlit, hosted on Streamlit Community Cloud. No Supabase (decided 26 Dec): all food data is in `data/food.db`, and user entries are in a local SQLite file, `data/entries.db`

**Open: ask before assuming**
- Track: Hit the Gym (suggested) or Save More Money
- App name
- INDB licence: `data/food.db` and the Git history now contain INDB, which has no licence file. Before publishing the repo, get the authors' permission or remove INDB from both.
- Hosted entries: Streamlit Community Cloud can wipe `data/entries.db` when the app restarts. Decide where entries are saved before relying on the live link.

**Suggested, not yet confirmed**
- Main hook: insights that join both logs, such as "protein per rupee"
- Voice mode is tap to talk with spoken replies. Hands-free, always-listening mode is left out because it needs live streaming, which is harder in Streamlit.
- Skip for now: logins, bill scanning, native app. A mobile-friendly web app is enough.

## Hackathon constraints

- Ends **12 AM IST on 30 Dec 2026**, so 29 Dec is the last full day
- Must use at least one Sarvam AI product
- Pick one track at submission. A team can win only one track.
- Team of up to 4, all registered on Luma before it closed
- Final submission names the teammates, problem statement and track. Submission details will be posted on Discord.
- Judges' review is 90% of the score, the leaderboard 10%
- Leaderboard points: Sarvam products used in public code, daily commits, Indian languages, live link, demo video, README, social posts, product feedback form
- Leaderboard updates need a **public GitHub repo**
- 1,000 Sarvam credits per participant
- Official page: https://www.sarvam.ai/year-end-hackathon
- FAQ: https://www.sarvam.ai/year-end-hackathon/faq

## Hosting and storage

- **App:** Streamlit Community Cloud, deployed from the public GitHub repo
- **User data:** `data/entries.db`, a local SQLite file that Git ignores. On Community Cloud a reboot resets local files, so entries there can be lost (unresolved, see Open).
- **Food data:** `data/food.db`, a read-only SQLite file committed to the repo. It holds Katori, the packaged foods dataset and INDB, plus our aliases, portions and pack weights.
- **INDB:** in `food.db` with the others. Its licence is unresolved (see Open), so don't push the repo publicly until that is settled.
- **Web-search cache:** not built yet
- **Secrets:** `.streamlit/secrets.toml` locally (add it to `.gitignore`) and the app's secrets settings on Community Cloud
- **No logins yet:** give each visitor a random ID and filter every query by it, so people don't see each other's entries. Offer sample data for the demo.
- **Sleep:** the app sleeps after 12 hours without visitors. Open it before judging.
- Deploy a bare "hello" version on day one, then keep `main` deployable.

## Proposed flow

1. The user taps the mic (`st.audio_input`) and speaks, or types. Typed entries skip to step 3.
2. **Saaras v4** (speech to text) detects the language and transcribes the clip.
3. **Sarvam 105B** extracts JSON: item, quantity, unit, price. If something is missing, the app asks for it in the user's language.
4. Code looks up nutrition and does all the arithmetic.
5. **Bulbul v4 Flash** (text to speech) reads back the parsed entry and asks the user to confirm.
6. The user confirms by voice or button, or edits the entry. Both logs are then written in one transaction.
7. Bulbul can also read back the day's totals.
8. Optional: **Document AI Extract** reads a photographed nutrition label when a packaged food is missing.

## Voice mode and languages

| Languages | Input | Reply |
|---|---|---|
| Hindi `hi-IN`, Bengali `bn-IN`, Gujarati `gu-IN`, Kannada `kn-IN`, Malayalam `ml-IN`, Marathi `mr-IN`, Odia `od-IN`, Punjabi `pa-IN`, Tamil `ta-IN`, Telugu `te-IN`, English `en-IN` | Voice or text | Voice and text |
| Assamese `as-IN`, Urdu `ur-IN`, Nepali `ne-IN`, Konkani `kok-IN`, Kashmiri `ks-IN`, Sindhi `sd-IN`, Sanskrit `sa-IN`, Santali `sat-IN`, Manipuri `mni-IN`, Bodo `brx-IN`, Maithili `mai-IN`, Dogri `doi-IN` | Voice | Text only, because Bulbul doesn't speak these |

- For the second group, use Saaras `mode="translate"` to get English before parsing, since Sarvam 105B covers only the first group. Use Sarvam-Translate for the text reply.
- Omit `language_code` to auto-detect. The response then includes `language_probability`. Also offer a manual language picker, since detection may struggle on very short clips.
- The Saaras REST API takes clips of up to 30 seconds.
- Add regional dish names to the alias table, or a correct transcript still won't find a match.
- Test Hindi, English and one or two languages the team speaks first.

## Sarvam products

Checked against the Sarvam docs on 26 Dec 2026, but not yet called. Prices are pay-as-you-go before GST. Set `model` explicitly, because defaults can change.

| Product | Model | Use here | Price | Status |
|---|---|---|---|---|
| Saaras v4 | `saaras:v4` | Voice entry to text | Rs 0.49/min | Core |
| Sarvam 105B | `sarvam-105b` | Entry to JSON, using `response_format` with `json_schema` | Rs 10 in, Rs 25 out per 1M tokens | Core |
| Bulbul v4 Flash | `bulbul:v4-flash` | Spoken questions, confirmations and totals | Rs 2 per 1,000 characters | Core |
| Document AI Extract | `sarvam-vision-v1` | Nutrition label photos | From Rs 1/page | Optional |
| Sarvam-Translate / Mayura | `sarvam-translate:v1` / `mayura:v1` | App text and replies. Translate covers 22 Indian languages, Mayura 10 | Rs 2 per 1,000 characters | Needed for the text-only languages |
| Sarvam Prism | `sarvam-prism` | Pick the best database match, with a probability | Rs 4 per 1M tokens | Suggested |
| Dictate | `dictate-v1-2026-11-05` | Alternative to Saaras: digits, custom vocabulary, JSON output | Rs 0.50/min | Compare with Saaras |

- No built-in web search was found in the chat API docs. The web fallback needs a separate search service.
- Don't use `saarika:v2.5` or `saaras:v2.5` (deprecated), or `sarvam-m` or `sarvam-30b` (removed).
- Docs: https://docs.sarvam.ai/api/getting-started/models and https://docs.sarvam.ai/api/getting-started/pricing

Possible parser output:

```json
{
  "items": [
    {"name": "samosa", "quantity": 2, "unit": "piece", "price_inr": null},
    {"name": "chai", "quantity": 1, "unit": "cup", "price_inr": null}
  ],
  "total_price_inr": 40
}
```

## Rules for the code

- The LLM parses. It never supplies calorie numbers or does the maths.
- Never guess a price from the web. Use the stated price, then the user's own past price for that item, then ask.
- Dataset prices for packaged food are only an editable suggestion.
- Store the source and a confidence level with every nutrition value. Show estimates as a range.
- Label web-search results as estimates and cache them.
- Convert Indian portions (katori, plate, roti, glass, piece) to grams through one portion table.
- Use an alias table for names and spellings, e.g. chole = chana masala = chickpea curry; paratha = parantha.
- Never commit keys or `.streamlit/secrets.toml`. The repo is public.

## Lookup order

1. The user's own past entries
2. Katori (common dishes)
3. INDB per-100 g values x our own portion weights
4. Packaged foods table
5. Open Food Facts
6. Web search

If the entry names a brand, check the packaged sources first.

## Data sources

The first three files were opened and checked in the planning chat.

### 1. Katori: common dishes
- `git clone https://github.com/Vshivam01/indian-food-nutrition-dataset.git`
- Use `katori-indian-food-dataset.csv`: 63 dishes, 128 rows (home, restaurant and dhaba versions)
- Columns: `dish, slug, family, preparation, serving, serving_g, serving_ml, kcal, protein_g, carbs_g, fat_g, kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g, fdc_ids, confidence, updated, url`
- Licence: CC BY 4.0. Credit Katori with a link to https://getkatori.com/data
- Includes jalebi, pani puri and chana masala. No momos.

### 2. INDB (Indian Nutrient Databank): breadth
- `git clone https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-.git`
- Use `INDB.xlsx`: 1,014 recipes, 82 columns
- Key columns: `food_code, food_name, energy_kcal, carb_g, protein_g, fat_g, fibre_g, servings_unit, unit_serving_energy_kcal`
- The unprefixed nutrient columns are per 100 g
- **Do not trust the `unit_serving_*` values.** Examples: paneer pulao 4,876 kcal per plate, raw banana kofta curry 4,561 per bowl, aloo samosa 814 each.
- 97 recipes have no serving unit
- Some per-100 g values also need a sanity check, e.g. dal stuffed poori at 785 kcal
- No match for momo, jalebi, pani puri, "chole" or "chana"
- Licence: the authors call it open-access, but the repo has no licence file. Its values are in `food.db` for now; settle the licence before publishing the repo (see Open). Don't commit `INDB.xlsx` itself. Credit the authors.

### 3. Indian Packaged Foods (2026)
- Original: https://data.mendeley.com/datasets/rhswn9z9xr/1 (DOI 10.17632/rhswn9z9xr.1), CC BY 4.0
- GitHub copy that was checked: `git clone https://github.com/sarthakmeher/Indian-Packaged-Foods-Decision-Tree-Classification.git`, file `packaged_foods_india-Ieivcg.csv`
- 852 products, 25 columns. Key ones: `Item name, Brand_Name, Category, Serving_Size_g, Calories_kcal, Carbohydrates_g, Proteins_g, Total_Fat_g, Price_INR`
- Products found by name search: Britannia 34, Cadbury 30, Parle 26, Amul 24, Haldiram's 16, Too Yumm 13, Balaji 8, Maggi 7, Kurkure 3, The Theatre Project 1, Bikaji 1, Coca-Cola 1, Pepsi 0, Cornitos 0
- **There is no pack-weight column.** `Serving_Size_g` is 100 for 780 rows, meaning the values are per 100 g. Pack weights must be added separately.
- For the other 72 rows, check whether values are per serving or per 100 g before normalising
- 49 of 843 rows have calories that differ from 4 x carbs + 4 x protein + 9 x fat by over 20%. Flag them for review.
- Some prices are wrong, e.g. a Maggi pack at Rs 1.20

### 4. Open Food Facts: packaged food gaps
- Docs: https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/
- Has barcodes and often pack sizes. Over 10,000 Indian products.
- Full CSV (about 0.9 GB compressed): https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz
- Filter to India while streaming the file, and don't commit the dump
- Licence: ODbL. Keep it in its own table, with credit.
- Not tested: it was blocked in the planning workspace

### Seed values from product listings
Recheck against the pack where possible.

| Product | kcal/100 g | Pack | MRP |
|---|---|---|---|
| Balaji Masala Masti | 539 | 30 g | Rs 10 |
| Balaji Tomato Twist | 556 | 35 g | Rs 10 |
| The Theatre Project popcorn, Cheddar Cheese | 490.3 | 60 g | Rs 60 |
| The Theatre Project popcorn, Movie Theatre Butter | 504.8 | unknown | Rs 30 |
| The Theatre Project kettle chips, Hot & Sweet Chilli | 518.7 | 82 g | Rs 60 |

Listings disagree with each other. Tomato Twist also appears at 501 and 545 kcal, so store the source.

## Suggested tables

**In `data/food.db` (SQLite, read-only, committed)**
- `foods`: name, brand, category, serving and piece grams, per-100 g kcal and protein, source, confidence, flagged. Holds Katori, packaged foods and INDB.
- `aliases`: alias, food id
- `portions`: food word, unit, grams
- Open Food Facts, if added: its own table, because of its licence

**In `data/entries.db` (SQLite, local, ignored by Git)**
- `entries`: visitor id, time, raw text, total price
- `entry_items`: entry id, name, quantity, unit, grams, kcal, protein, source, confidence

`entries` + `entry_items` feed both the calorie and expense views, so the two logs can't drift apart.

## Build plan

- **26 Dec:** food database, then text -> JSON -> lookup -> both logs
- **27 Dec:** voice mode (mic, language detection, spoken replies), portions, aliases including regional dish names, web fallback
- **28 Dec:** dashboard, protein per rupee, mobile layout check on the live link
- **29 Dec:** testing, README with data credits, demo video, submission

## Start here

1. Ask about the open decisions above.
2. Create the Streamlit skeleton, `requirements.txt` and `.gitignore`. Walk the user through deploying to Community Cloud once the open points are settled.
3. Write `scripts/build_food_db.py` to download sources 1 to 3, normalise to per 100 g and flag bad rows. Write all three to `data/food.db`.
4. Add aliases, portion weights, pack weights for about 50 popular snacks, and missing foods such as momos.
5. Test lookups for: 2 samosa, 1 katori chole, 1 plate momos, Rs 10 Balaji Masala Masti, 1 Maggi, 2 roti + dal. Test voice entries in Hindi, English and one or two regional languages too.
