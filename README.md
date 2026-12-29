# easyTrack

**Say what you ate and what it cost. One sentence updates your calorie log and your expense log.**

### [Try the live demo with sample data](https://easytrack-pd17.streamlit.app/?demo=1)

No sign-in needed. Built for the Sarvam Year-End Hackathon 2026.

![The AI, Money and Food pages of easyTrack, with sample data](docs/screens.png)

## The problem

Tracking food and tracking money usually means two apps and a lot of typing, and many calorie apps struggle with Indian dishes, portions and languages. easyTrack does both from one sentence, in the language you already speak.

> "Do samose aur ek chai, chaalis rupaye"

becomes 2 samosas and 1 cup of tea in the food log, with calories, protein, carbs and fat, and ₹40 in the expense log. You check it, change anything you like, then save by saying "haan".

## Try this

1. Open the [demo](https://easytrack-pd17.streamlit.app/?demo=1). It has two weeks of sample data.
2. Type or say **2 samosa aur chai 40 rs**, check it, and save it.
3. Ask **Is hafte chai pe kitna kharcha hua?**
4. Tap **What should I eat?** for meals that fit the calories and money you have left today.
5. Open **Money** and **Food** to see your spending, your macros and how much protein ₹10 buys you.

## What it does

- **Voice or typing.** Speak in 23 languages, including Hindi, Gujarati, Tamil, Bengali and English. The app replies aloud in 11 of them and in text in the rest.
- **Hands-free mode.** It listens, replies and listens again until you say "band karo".
- **Follow-up questions.** If you leave out an amount or a price, it asks. "Nahi, teen samose the" corrects the entry.
- **Ask your log.** Questions about your food and spending get an answer worked out from your own entries.
- **Photos.** It reads bills, nutrition labels and barcodes.
- **Packets.** "1 pack Kurkure" is turned into grams. If a packet's weight or price isn't in our database, the app looks it up online and shows the source.
- **Food only, money only, or both.** Each side works without the other.

## How it uses Sarvam

| Step | Sarvam product |
|---|---|
| Turn speech into text | **Saaras v4** |
| Turn a sentence into foods, amounts and prices, and understand questions | **Sarvam 105B** |
| Pick the right food from the database, or ask when unsure | **Sarvam Prism** |
| Read entries, answers and totals aloud | **Bulbul v4 Flash** |
| Read bills, labels and barcodes from photos | **Sarvam Document AI** |
| Reply in 12 more languages | **Sarvam Translate** |

```mermaid
flowchart LR
    A[Voice] --> B[Saaras v4] --> D[Sarvam 105B]
    C[Text] --> D
    D --> E[Sarvam Prism] --> F[(Food database)]
    F --> G[Check and edit] --> H[Food log]
    G --> I[Expense log]
    G --> J[Bulbul v4 Flash reads it back]
```

**The AI never makes up the numbers.** Sarvam reads what you said. The calories come from the food database or your packet's label, and plain code does the maths. Anything assumed or found online is marked as an estimate, and you can change it.

## Run it yourself

You need Python 3.12 and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
git clone https://github.com/PD-17/easyTrack.git
cd easyTrack
pip install -r requirements.txt
cp .streamlit/secrets.toml.example .streamlit/secrets.toml   # then add your key
streamlit run app.py
```

A [Tavily](https://tavily.com) key is optional. Without it, the app skips the online packet search.

## What's in the code

| File | What it does |
|---|---|
| `app.py`, `style.css` | The screens and their look |
| `ai.py` | Every call to Sarvam |
| `food.py`, `data/food.db` | Finds foods and works out nutrition from a built-in database |
| `asklog.py`, `insights.py` | Answers questions, and finds patterns such as protein for your money |
| `handsfree.py`, `replies.py` | Hands-free mode, and the wording of replies in 11 languages |
| `packets.py`, `websearch.py` | Barcodes, and the online search for pack weights and prices |
| `storage.py`, `browser.py` | Saves entries, and keeps a copy in your browser |
| `demo.py` | The sample data |
| `scripts/` | Builds `food.db` from the sources below |

Entries are saved in `data/entries.db`, which Git ignores. There are no accounts: each browser has its own log, and the browser's copy brings it back if the server restarts.

## Good to know

- All nutrition values are estimates. Many street foods and home dishes are worked out from typical ingredients.
- Prices found online can be off, because shops also sell multipacks.
- Your log is tied to the link in your browser's address bar, so don't share that link. Share the demo link instead.

## Data credits

- Dishes: [Katori](https://getkatori.com/data), CC BY 4.0
- Packaged foods: [Indian Packaged Foods](https://data.mendeley.com/datasets/rhswn9z9xr/1), CC BY 4.0, converted to per 100 g with suspect rows left out
- More dishes: [Indian Nutrient Databank (INDB)](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-), with suspect rows left out
- Everyday foods: [USDA Standard Reference 28](https://fdc.nal.usda.gov), public domain, and Indian Food Composition Tables 2017 (National Institute of Nutrition)
- Packets with pack weights: [Open Food Facts](https://world.openfoodfacts.org) contributors, under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), kept in its own table, `open_food_facts`
- Our own estimates for many street foods and home dishes are in `scripts/our_foods.py`. Plain momos and biscuits copy a packet's label
