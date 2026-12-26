# Food + expense tracker

Say or type what you ate and what it cost. One entry updates both your calorie log and your expense log.

Built for the Sarvam Year-End Hackathon 2026 with Saaras v4 (speech to text) and Sarvam 105B (entry to JSON).

## Run it

1. `pip install -r requirements.txt`
2. Run `schema.sql` in the Supabase SQL Editor
3. Copy `.streamlit/secrets.toml.example` to `.streamlit/secrets.toml` and fill it in
4. `streamlit run app.py`

To rebuild `data/food.db`, clone https://github.com/Vshivam01/indian-food-nutrition-dataset into `sources/`, then run `python scripts/build_food_db.py`.

## Data credit

Dish nutrition: [Katori](https://getkatori.com/data), CC BY 4.0. Values are estimates.
