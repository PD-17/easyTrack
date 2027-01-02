"""Turns packets.txt into ../app/packets.js. Run it from this folder after changing packets.txt.
packets_extra.json has sugar, saturated fat, fibre and sodium from label photos. packets_old.json lists older entries these replace."""
import json, re

HERE = __file__.rsplit("/", 1)[0] if "/" in __file__ else "."
num = lambda x: int(x) if float(x) == int(float(x)) else float(x)
extra = json.load(open(HERE + "/packets_extra.json"))
products, names, brand, category = [], set(), "", ""
for line in open(HERE + "/packets.txt", encoding="utf-8"):
    line = line.strip()
    if not line or line[0] == "#":
        continue
    if line[0] == "[":
        brand, category = [x.strip() for x in line.strip("[]").split("|")]
        continue
    name, figures, where, sizes, others = [x.strip() for x in line.split("|")]
    full = f"{brand} {name}"
    assert full not in names, full
    names.add(full)
    figures, per = figures.split(" "), 100
    if figures[-1][0] == "/":
        per = float(figures.pop()[1:])
    kcal, protein, carbs, fat = [round(float(x) * 100 / per, 1) for x in figures]
    energy = 4 * protein + 4 * carbs + 9 * fat
    places = 0 if where == "S" else len(where)
    sure = places > 1 and abs(energy - kcal) <= 0.06 * kcal
    packs = []
    for size in re.findall(r"(~?)([\d.]+)@([\d.]+|-)\*?(?:=(.+?))?(?=\s+~?[\d.]+@|$)", sizes):
        packs.append([num(size[1]), None if size[2] == "-" else num(size[2]), size[3] or f"{num(size[1])} g", 1 if size[0] else 0])
    assert packs, full
    products.append([brand, category, full, [num(x) for x in (kcal, protein, carbs, fat)], extra.get(full) if places else None,
                     min(places, 2), "high" if sure else "medium" if places else "low", packs, [o.strip() for o in others.split(",") if o.strip()]])

old = json.load(open(HERE + "/packets_old.json"))
assert all(not v or v in names for v in old.values()), [v for v in old.values() if v and v not in names]
rows = ",\n".join(json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in products)
open(HERE + "/../app/packets.js", "w", encoding="utf-8").write(f"""// Packaged snacks and ice creams, added to the big list before food.js reads it.
// Made by tools/make_packets.py from tools/packets.txt: change that file, not this one.
{{
  // [brand, category, name, [kcal, protein, carbs, fat] in 100 g, [saturated fat, sugar, fibre, sodium], places that agree, confidence, [[grams, rupees, size, 1 if the weight is worked out]], other names]
  const PACKETS = [
{rows}];
  // Older entries of the same products: [name: the one that replaces it, or ""]. They stay for what's already in the log, but aren't found any more.
  const OLD = {json.dumps(old, ensure_ascii=False, separators=(",", ":"))};
  const {{columns, rows, aliases, sources, portions}} = FOOD_DATA, at = Object.fromEntries(columns.map((c, i) => [c, i]));
  columns.push("size", "rough", "hidden");
  portions.push(["ICEREAMES", "cup", 67]);
  const first = sources.length, dish = at.category, called = {{}};
  sources.push("a similar pack of the same brand", "packet figures found in 1 place", "packet figures checked in 2 places");
  rows.forEach(row => {{ if (row[dish] !== "DISH" && Object.hasOwn(OLD, row[at.name])) row[columns.length - 1] = true; }});
  const begin = rows.length;
  for (const [brand, category, name, per100, more, places, confidence, packs, others] of PACKETS) {{
    called[name] = rows.length;
    packs.forEach(([grams, price, size, rough], i) => {{
      const row = Array(columns.length).fill(null), set = values => Object.entries(values).forEach(([c, v]) => row[columns.indexOf(c)] = v);
      set({{name: i ? `${{name}} (${{size}})` : name, brand, category, serving_unit: "pack", pack_g: grams, price_inr: price, kcal: per100[0], protein_g: per100[1], carbs_g: per100[2], fat_g: per100[3],
        source: first + places, confidence, version_of: i ? name : null, size, rough: Boolean(rough)}});
      if (more) set({{sat_fat_g: more[0], sugar_g: more[1], fibre_g: more[2], sodium_mg: more[3]}});
      rows.push(row);
    }});
  }}
  for (const [alias, n] of Object.entries(aliases)) if (n < begin && rows[n].at(-1) === true && rows[n].length === columns.length) {{
    const now = OLD[rows[n][at.name]];
    if (now) aliases[alias] = called[now]; else delete aliases[alias];
  }}
  for (const [, , name, , , , , , others] of PACKETS) for (const alias of [name, ...others].map(a => a.toLowerCase()))
    if (!(alias in aliases) || rows[aliases[alias]][dish] !== "DISH") aliases[alias] = called[name];
}}
""")
print(len(products), "products,", sum(len(p[7]) for p in products), "pack sizes")
