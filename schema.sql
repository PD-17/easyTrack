create table entries (
  id bigint generated always as identity primary key,
  visitor_id uuid not null,
  created_at timestamptz not null default now(),
  raw_text text not null,
  total_price_inr numeric not null check (total_price_inr >= 0)
);

create table entry_items (
  id bigint generated always as identity primary key,
  entry_id bigint not null references entries(id) on delete cascade,
  name text not null,
  quantity numeric not null check (quantity > 0),
  unit text not null,
  grams numeric,
  kcal numeric,
  protein_g numeric,
  source text,
  confidence text
);

-- Private copy of INDB, values per 100 g. Filled by scripts/load_indb.py.
create table indb_dishes (
  food_code text primary key,
  name text not null,
  kcal_100g numeric not null,
  protein_100g numeric not null,
  carbs_100g numeric not null,
  fat_100g numeric not null,
  flagged boolean not null default false
);

alter table entries enable row level security;
alter table entry_items enable row level security;
alter table indb_dishes enable row level security;

-- One function call = one transaction, so both logs save or neither does.
create function save_entry(p_visitor uuid, p_text text, p_total numeric, p_items jsonb)
returns bigint language plpgsql set search_path = public as $$
declare new_id bigint;
begin
  insert into entries (visitor_id, raw_text, total_price_inr)
  values (p_visitor, p_text, p_total) returning id into new_id;

  insert into entry_items
    (entry_id, name, quantity, unit, grams, kcal, protein_g, source, confidence)
  select new_id, name, quantity, unit, grams, kcal, protein_g, source, confidence
  from jsonb_to_recordset(p_items) as x(
    name text, quantity numeric, unit text, grams numeric,
    kcal numeric, protein_g numeric, source text, confidence text);
  return new_id;
end $$;

-- Only the server-side secret key may touch these.
revoke all on entries, entry_items, indb_dishes from anon, authenticated;
revoke execute on function save_entry from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on entries, entry_items, indb_dishes to service_role;
grant execute on function save_entry to service_role;
