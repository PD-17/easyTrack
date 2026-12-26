"""Save, read and change entries in data/entries.db, a local file that Git ignores."""
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

DB = Path(__file__).parent / "data" / "entries.db"
ITEM_FIELDS = ("name", "quantity", "unit", "grams", "kcal", "protein_g", "carbs_g", "fat_g",
               "source", "confidence", "meal", "estimated")
# Columns added after the first version, so older files keep working.
NEW_COLUMNS = {"entries": {"kind": "text not null default 'both'"},  # both, calories or money
               "entry_items": {"carbs_g": "real", "fat_g": "real", "meal": "text",
                               "estimated": "integer not null default 0"}}


def _connect():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    con.executescript("""
        create table if not exists entries (id integer primary key, visitor_id text not null,
            created_at text not null, raw_text text not null, total_price_inr real not null);
        create table if not exists entry_items (id integer primary key,
            entry_id integer not null references entries(id), name text not null,
            quantity real not null, unit text not null, grams real, kcal real, protein_g real,
            source text, confidence text);
    """)
    for table, columns in NEW_COLUMNS.items():
        have = {row["name"] for row in con.execute(f"pragma table_info({table})")}
        for column, kind in columns.items():
            if column not in have:
                con.execute(f"alter table {table} add column {column} {kind}")
    return con


def save_entry(visitor, text, total, items, kind="both"):
    """Save the entry and its items together: every log updates, or none does."""
    with closing(_connect()) as con, con:
        entry_id = con.execute(
            "insert into entries (visitor_id, created_at, raw_text, total_price_inr, kind) values (?,?,?,?,?)",
            (visitor, datetime.now(timezone.utc).isoformat(), text, total, kind)).lastrowid
        marks = ", ".join("?" * (len(ITEM_FIELDS) + 1))
        con.executemany(
            f"insert into entry_items (entry_id, {', '.join(ITEM_FIELDS)}) values ({marks})",
            [(entry_id, *(item[f] for f in ITEM_FIELDS)) for item in items])


def _with_items(con, rows):
    entries = [dict(r) for r in rows]
    for entry in entries:
        entry["items"] = [dict(r) for r in con.execute(
            "select * from entry_items where entry_id = ? order by id", (entry["id"],))]
    return entries


def entries_since(visitor, start):
    """Entries newest first, each with its list of items."""
    with closing(_connect()) as con:
        return _with_items(con, con.execute(
            "select * from entries where visitor_id = ? and created_at >= ? order by created_at desc",
            (visitor, start.astimezone(timezone.utc).isoformat())))


def get_entry(visitor, entry_id):
    """One entry with its items, or None if it's gone or belongs to someone else."""
    with closing(_connect()) as con:
        found = _with_items(con, con.execute(
            "select * from entries where id = ? and visitor_id = ?", (entry_id, visitor)))
        return found[0] if found else None


def update_item(visitor, item_id, item):
    with closing(_connect()) as con, con:
        con.execute(
            f"update entry_items set {', '.join(f'{f} = ?' for f in ITEM_FIELDS)}"
            " where id = ? and entry_id in (select id from entries where visitor_id = ?)",
            (*(item[f] for f in ITEM_FIELDS), item_id, visitor))


def update_expense(visitor, entry_id, text, total):
    with closing(_connect()) as con, con:
        con.execute("update entries set raw_text = ?, total_price_inr = ? where id = ? and visitor_id = ?",
                    (text, total, entry_id, visitor))


def delete_entry(visitor, entry_id):
    with closing(_connect()) as con, con:
        if con.execute("delete from entries where id = ? and visitor_id = ?", (entry_id, visitor)).rowcount:
            con.execute("delete from entry_items where entry_id = ?", (entry_id,))


def delete_item(visitor, entry_id, item_id):
    """Take a food out of the calorie log. What was paid stays in the expense log."""
    entry = get_entry(visitor, entry_id)
    if entry is None:
        return
    if len(entry["items"]) == 1 and (entry["kind"] == "calories" or not entry["total_price_inr"]):
        delete_entry(visitor, entry_id)
        return
    with closing(_connect()) as con, con:
        con.execute("delete from entry_items where id = ? and entry_id = ?", (item_id, entry_id))
        if len(entry["items"]) == 1:
            con.execute("update entries set kind = 'money' where id = ?", (entry_id,))


def delete_expense(visitor, entry_id):
    """Take an entry out of the expense log. Its foods stay in the calorie log."""
    entry = get_entry(visitor, entry_id)
    if entry and entry["items"]:
        with closing(_connect()) as con, con:
            con.execute("update entries set kind = 'calories', total_price_inr = 0 where id = ?", (entry_id,))
    elif entry:
        delete_entry(visitor, entry_id)
