import streamlit as st
from supabase import create_client

st.title("Food + expense tracker")
db = create_client(st.secrets["SUPABASE_URL"], st.secrets["SUPABASE_KEY"])
rows = db.table("entries").select("id").limit(1).execute()
st.success(f"Connected to Supabase. Rows found: {len(rows.data)}")
