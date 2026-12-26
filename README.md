# Food + expense tracker

Say or type what you ate and what it cost. One entry updates both your calorie log and your expense log.

Built for the Sarvam Year-End Hackathon 2026 with:

- **Saaras v4**: speech to text
- **Sarvam 105B**: entry to items, quantities and prices
- **Sarvam Prism**: picks the matching food, and asks the user when it isn't sure

## Run it

1. `pip install -r requirements.txt`
2. Copy `.streamlit/secrets.toml.example` to `.streamlit/secrets.toml` and fill it in
3. `streamlit run app.py`

Entries are saved on your computer in `data/entries.db`, which Git ignores.

`data/food.db` is already built. To rebuild it, follow the steps at the top of `scripts/build_food_db.py`.

## Data credit

- Dishes: [Katori](https://getkatori.com/data), CC BY 4.0
- Packaged foods: [Indian Packaged Foods](https://data.mendeley.com/datasets/rhswn9z9xr/1), CC BY 4.0, converted to per 100 g with suspect rows left out
- More dishes: [Indian Nutrient Databank (INDB)](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-), with suspect rows left out

All values are estimates.
