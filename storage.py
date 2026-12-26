"""Save and read entries in data/entries.db, a local file that Git ignores."""
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

DB = Path(__file__).parent / "data" / "entries.db"
ITEM_FIELDS = ("name", "quantity", "unit", "grams", "kcal", "protein_g", "carbs_g", "fat_g",
               "source", "confidence")


def _connect():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    con.executescript("""
        create table if not exists entries (id integer primary key, visitor_id text not null,
            created_at text not null, raw_text text not null, total_price_inr real not null);
        create table if not exists entry_items (id integer primary key,
            entry_id integer not null references entries(id), name text not null,
            quantity real not null, unit text not null, grams real, kcal real, protein_g real,
            carbs_g real, fat_g real, source text, confidence text);
    """)
    have = {row["name"] for row in con.execute("pragma table_info(entry_items)")}
    for column in {"carbs_g", "fat_g"} - have:  # files made before these columns existed
        con.execute(f"alter table entry_items add column {column} real")
    return con


def save_entry(visitor, text, total, items):
    """Save the entry and its items together: both logs update, or neither does."""
    with closing(_connect()) as con, con:
        entry_id = con.execute(
            "insert into entries (visitor_id, created_at, raw_text, total_price_inr) values (?,?,?,?)",
            (visitor, datetime.now(timezone.utc).isoformat(), text, total)).lastrowid
        con.executemany(
            f"insert into entry_items (entry_id, {', '.join(ITEM_FIELDS)}) values ({', '.join('?' * (len(ITEM_FIELDS) + 1))})",
            [(entry_id, *(item[f] for f in ITEM_FIELDS)) for item in items])


def entries_since(visitor, start):
    """Entries newest first, each with its list of items."""
    with closing(_connect()) as con:
        entries = [dict(r) for r in con.execute(
            "select * from entries where visitor_id = ? and created_at >= ? order by created_at desc",
            (visitor, start.astimezone(timezone.utc).isoformat()))]
        for entry in entries:
            entry["items"] = [dict(r) for r in con.execute(
                "select * from entry_items where entry_id = ? order by id", (entry["id"],))]
    return entries
