// Campus life: the mess menu, places to eat and what they charge, repeating a meal, and what's safe to spend.

// ---- The mess menu ----
// store.mess holds the foods as typed, by day of the week (0 is Sunday) and meal

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekday = (at = Date.now()) => new Date(at - DAY_ENDS).getDay();
const messAt = (meal, at = Date.now()) => store.tracks !== "money" && shows("mess") && store.mess[weekday(at)]?.[meal]?.trim() || "";
const messList = text => text.split(/[,;\n]+/).map(f => f.trim()).filter(Boolean).slice(0, 25);

// On the Add page: this meal's menu, until it's logged
function messLine() {
  const meal = usualMeal(), menu = messAt(meal);
  if (!menu || between(dayStart()).some(e => e.spot === "Mess" && e.items.some(i => i.meal === meal))) return "";
  return `<section class="panel mess">${line(`Mess ${meal.toLowerCase()}`, messList(menu).join(", "), "", meal, "mess-meal")}</section>`;
}

function messTile() {
  return tile("mess", "Mess", MESS_MEALS.filter(m => messAt(m)).find(m => MEALS.indexOf(m) >= MEALS.indexOf(usualMeal())) || "");
}

function messPage() {
  if (picked(spotNamed("Mess"))) return kindPage(spotNamed("Mess"));
  const day = state.messDay ?? weekday(), menu = store.mess[day] || {};
  return `${topBar("Mess")}${spotNamed("Mess") ? menuPanel(spotNamed("Mess"), "Live counter", "edit-counter") : ""}
    <h2>This week's menu</h2>
    <div class="chips days-of" role="group" aria-label="Day">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button data-do="mess-day" data-value="${d}" aria-pressed="${d === day}" aria-label="${WEEK[d]}">${WEEK[d].slice(0, 3)}</button>`).join("")}</div>
    <form class="grid" data-submit="mess" data-id="${day}">${MESS_MEALS.map(m => `<label class="wide">${m}<textarea name="${m}" rows="2" maxlength="400" placeholder="Foods, with commas between them">${esc(menu[m] || "")}</textarea></label>`).join("")}
      <button class="main go wide">Save ${WEEK[day]}</button></form>
    ${panel("Fill it from a photo", "", `<p class="note">Take a photo of the printed menu, and the whole week is filled in for you to check. This needs the free Gemini key.</p>
      <div class="buttons"><button data-do="menu-photo" data-value="mess">${icon("camera")}Photo of the menu</button></div>`)}
    ${panel("Your katori", "", `<p class="note">Fill one with water, pour it into a measuring cup, and enter the ml. Dal, sabzi and curd are then counted by it.</p>
      <form class="grid one" data-submit="katori">${field("One katori holds (ml or g)", "katori", store.katori, 'placeholder="150" max="600"')}<button>Save</button></form>`)}`;
}

function keepMess() {  // what's typed stays when another day is tapped
  const form = $('[data-submit="mess"]'), day = state.messDay ?? weekday();
  if (!form) return;
  const meals = Object.fromEntries(Object.entries(Object.fromEntries(new FormData(form))).map(([m, t]) => [m, t.trim()]).filter(m => m[1]));
  if (Object.keys(meals).length) store.mess[day] = meals; else delete store.mess[day];
  save();
}

// "had mess lunch yesterday with extra curd 20" -> {meal: "Lunch", at, rest: "curd 20"}, or null
function readMess(text) {
  const said = text.match(/^(?:i\s+)?(?:had\s+|ate\s+)?(?:the\s+|my\s+)?mess(?:\s+(?:ka|ki|food|khana))?\s+(breakfast|lunch|snacks?|dinner)\b|^(breakfast|lunch|snacks?|dinner)\s+(?:at|in|from)\s+(?:the\s+)?mess\b/i);
  if (!said) return null;
  const name = (said[1] || said[2]).toLowerCase(), meal = MESS_MEALS.find(m => name.startsWith(m.toLowerCase()));
  let rest = text.slice(said[0].length), day = 0;
  rest = rest.replace(/\b(yesterday|today)\b/i, w => { day = /^y/i.test(w) ? 1 : 0; return " "; }).replace(/^[\s,]*(?:and|with|plus|aur|\+)?\s*(?:extra\s+)?/i, "").trim();
  return {meal, at: day ? dayStart(Date.now(), -1) + {Breakfast: 5, Lunch: 9, Snack: 13, Dinner: 16}[meal] * 3600000 : Date.now(), rest};
}

// A mess meal on the check screen: everything on the menu, in the amounts had last time
async function logMess(meal, at = Date.now(), rest = "", said = "", method = null, paid = null) {
  const menu = messAt(meal, at);
  Object.assign(state, {typed: "", listening: false, trouble: null});
  if (!menu) {
    Object.assign(state, {page: "mess", messDay: weekday(at)});
    notice(`Add ${WEEK[weekday(at)]}'s ${meal.toLowerCase()} here first, then it's one tap.`);
    return draw();
  }
  state.busy = true; state.typed = `Mess ${meal.toLowerCase()}`; draw();
  const key = geminiKey(), entry = {items: messList(menu).flatMap(f => { const found = readSimply(f).items; return found.length === 1 ? found : [{name: f.toLowerCase(), brand: "", quantity: null, unit: "serving"}]; })};
  let more = null;
  try { await matchFoods(entry, key, Boolean(key)); if (rest) more = await readEntry(rest, key); } catch (error) { console.log("mess failed:", error); }
  state.busy = false; state.typed = "";
  const items = entry.items.map(i => Object.assign(draftItem(i), {guessed: false, open: false})), extra = (more?.items || []).map(i => draftItem(atPlace("Mess", i)));
  const listed = !more?.total && extra.length && store.tracks === "both" ? menuPrice("Mess", extra) : null, price = paid || more?.total || listed;
  startDraft({said, also: more?.also || [], text: `Mess ${meal.toLowerCase()}`, spot: "Mess", meal, at, back: state.page === "mess" ? "food" : state.page, kind: price && store.tracks === "both" ? "both" : "calories", price, menu: items, items: [...items, ...extra], ...(listed && {suggested: "From Mess's menu. Change it if you paid something else."}), ...(method && {method})});
  buzz("tap");
  draw();
}

// ---- The same meal again ----

const mealsOn = (day, meal) => between(day, dayStart(day, 1)).filter(e => e.items.some(i => i.meal === meal)).reverse();

function copyMeal(day, meal) {
  const entries = mealsOn(day, meal), paid = entries.filter(e => e.kind !== "calories" && e.price && e.items.every(i => i.meal === meal));
  startDraft({text: entries.map(titleOf).join(", ").slice(0, 300), meal, at: Date.now(), back: state.page, kind: paid.length && store.tracks === "both" ? "both" : store.tracks === "both" ? "calories" : store.tracks, price: paid.length ? sum(paid, e => e.price) : null,
    spot: entries[0].spot || null, ...(paid[0]?.method && {method: paid[0].method}), items: entries.flatMap(e => e.items.filter(i => i.meal === meal)).map(i => itemAgain(i, false))});
}

// ---- Places on campus ----

const visits = (name, entries = store.entries) => entries.filter(e => e.spot === name);
const NOT_A_SPOT = new Set(["mess", "amul", "vendi"]);  // also ordinary words or brands, so they need "at" or "from" before them, or to come first
const HEARD = {"domino's": ["dominos", "domino", "dominoes", "domino’s"], redi: ["ready", "reddy", "readi"], cnot: ["c not", "c-not", "c'not", "see not", "sea not", "connaught"], anc: ["a n c", "a.n.c", "a.n.c."], fm: ["f m", "f.m", "f.m."], vendi: ["vendy", "vending machine", "wendy"], dcc: ["d c c", "d.c.c", "d.c.c."]};

// "redi maggi 40" -> ["maggi 40", "Redi"]
function readSpot(text) {
  if (store.tracks === "calories" || !shows("spots")) return [text, null];
  const safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), tidyUp = s => s.replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, "");
  for (const {name} of [...store.spots].sort((a, b) => b.name.length - a.name.length)) {
    const key = name.toLowerCase(), heard = [key, ...(HEARD[key] || [])].map(safe).join("|"), ordinary = NOT_A_SPOT.has(key) || ALIASES.has(key) || BRANDS.has(key);
    for (const pattern of [`(?:\\b(?:at|from|in)|@)\\s+(?:the\\s+)?(?:${heard})(?![\\p{L}\\p{N}])`, ordinary ? key === "amul" ? null : `^${safe(key)}(?![\\p{L}\\p{N}])` : `(?<![\\p{L}\\p{N}])(?:${[key, ...(HEARD[key] || []).filter(h => /[ .'-]|^domino/.test(h))].map(safe).join("|")})(?![\\p{L}\\p{N}])`]) {
      const found = pattern && text.match(new RegExp(pattern, "iu"));
      if (!found) continue;
      text = tidyUp(text.slice(0, found.index) + " " + text.slice(found.index + found[0].length));
      // "cheese and corn" is one thing where that's on the menu
      for (const m of spotNamed(name).menu) { const pair = m.name.match(/(\p{L}+) (?:n|and|&) (\p{L}+)/iu); if (pair) text = text.replace(new RegExp(`\\b${pair[1]}\\s+(?:and|&)\\s+${pair[2]}\\b`, "i"), `${pair[1]} n ${pair[2]}`); }
      return [text, name];
    }
  }
  return [text, null];
}

// "dinner 600 split with rahul 200 and priya 150" says each one's share, and "rahul paid 600 for dinner, split with me" who paid.
// Returns the rest of the text, and {payer, split, shares} with what was said
const NOT_A_NAME = /^(?:i|we|you|he|she|they|who|me|my|us|it|was|is|have|has|had|just|all|and|then|friends?|someone|everyone|self|myself|cash|card|upi|su|id|parents?|mom|mum|mummy|dad|papa|mother|father)$/i;
function readShares(text) {
  const given = {};
  if (store.tracks === "calories" || !/\b(?:split|shared|divided)\b/i.test(text)) return [text, given];
  const paid = (pattern, put = " ") => { if (!given.payer) text = text.replace(pattern, (all, who) => { if (NOT_A_NAME.test(who)) return all; given.payer = namesIn(who)[0]; return put; }); };
  paid(/[\s,.]*\b(?:was\s+)?paid\s+by\s+([\p{L}\p{M}]+)(?![\p{L}\p{M}])/iu);
  paid(/(?:^|[\s,.]+(?:(?:and|but)\s+)?)([\p{L}\p{M}]+)\s+(?:has\s+|had\s+)?paid(?![\p{L}\p{M}])(?!\s+(?:me|back)\b)/iu);
  if (given.payer) text = text.replace(/[\s,]+(?:and\s+)?(?:we\s+)?(?:split|shared|divided)(?:\s+(?:it|this|the bill|equally))*\s*$/i, "").replace(/^\s*((?:₹|rs\.?)?\s*\d[\d.,]*\s*(?:rs\.?|rupees)?)\s+for\s+/i, "$1 ").trim();
  const amount = "(?:₹\\s*|rs\\.?\\s*)?\\d+(?:\\.\\d+)?(?:\\s*(?:rs\\.?|rupees|₹))?", one = `[\\p{L}\\p{M}]+(?:\\s+[\\p{L}\\p{M}]+)?\\s+${amount}`;
  text = text.replace(new RegExp(`[\\s,]+(?:and\\s+)?(?:split|shared|divided)\\s+(?:it\\s+)?(?:with|between|among)\\s+(${one}(?:(?:\\s*,\\s*and|\\s*,|\\s+and)\\s+${one})*)(?=\\s*$|\\s+(?:yesterday|today|last night|at|from)\\b)`, "iu"), (all, list, at) => {
    const shares = {}, names = [];
    for (const part of list.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)) { const n = +part.match(/\d+(?:\.\d+)?/)[0], [name] = namesIn(part.replace(/(?:₹|\brs\b\.?)?\s*\d.*$/i, "")); if (!NOT_A_NAME.test(name)) { names.push(name); shares[name.toLowerCase()] = n; } }
    const most = Math.max(0, ...(text.slice(0, at).match(/\d+(?:\.\d+)?/g) || []).map(Number));
    if (!names.length || most < Object.values(shares).reduce((a, b) => a + b, 0)) return all;  // "pizza split with rahul 300" is the price of the pizza
    Object.assign(given, {split: names.join(", "), ...(!given.payer && {shares})});
    return " ";
  });
  return [text.replace(/\s+/g, " ").trim(), given];
}

// "dinner 600 /3" or "split in 3" -> ["dinner 600", 3]
// "split with rahul and priya" names who owes. "Split with friends" gives "", to fill in, and "with 2 friends" a number of people.
// "rahul priya" are two people, if both are known by their first names
const firstNames = name => { const all = name.split(" "), known = people().map(p => p[0].toLowerCase()); return all.length > 1 && !known.includes(name.toLowerCase()) && all.every(w => known.includes(w.toLowerCase())) ? all.flatMap(namesIn) : [name]; };
function readFriends(text) {
  let friends = null;
  if (store.tracks === "calories") return [text, null];
  text = text.replace(/[\s,]+(?:and\s+)?(?:split|shared|divided)\s+(?:it\s+|this\s+|the bill\s+)?(?:with|between|among)\s+(?:my\s+)?([\p{L}\d][\p{L}\d ,&.']*?)(?=\s*$|\s+(?:₹\s*|rs\.?\s*)?\d|\s+(?:yesterday|today|last night|for|at|from|by|on)\b)/iu, (all, who) => {
    const many = who.match(/^(\d|[a-z]+)\s+(?:friends|people|others|roommates)$/i), n = many && (+many[1] || NUMBER_WORDS[many[1].toLowerCase()]);
    if (/^\d+$/.test(who)) return all;
    friends = n >= 1 ? Math.min(n, 8) + 1 : /^(?:friends?|roommates?|everyone|others|them|all|us)$/i.test(who) || many ? "" : namesIn(who.replace(/\b(?:me|myself|i|us)\b/gi, ",")).flatMap(firstNames).join(", ");
    return " ";
  });
  return [text.replace(/\s+/g, " ").trim(), friends];
}

function readWays(text) {
  let ways = null;
  text = text.replace(/(?<!(?:^|\s)[1-3])\s*(?:\/|÷)\s*([2-9])\s*$|[\s,]+(?:and\s+)?(?:split|divided|shared)\s+(?:by|in|into|between|among)\s+(?:us\s+)?([2-9]|two|three|four|five|six)(?:\s+(?:ways|people|friends|of us))?\s*$|[\s,]+split\s+([2-9]|two|three|four|five|six)\s+ways\s*$/i, (_, a, b, c) => { const n = b || c; ways = +(a || NUMBER_WORDS[n.toLowerCase()] || n); return ""; });
  return [text, store.tracks === "calories" ? null : ways];
}

// What these foods cost by this place's menu, or null if one isn't on it
function menuPrice(name, items) {
  const spot = spotNamed(name);
  let total = 0;
  for (const i of items) {
    const listed = spot && i.unit !== "gram" && [i.said, i.name].map(n => n && onMenu(spot, n)).find(Boolean);
    if (!listed) return null;
    total += listed.price * (i.unit === "slice" ? 1 : i.quantity || 1);  // the whole pizza was paid for
  }
  return items.length ? Math.round(total * 100) / 100 : null;
}

// One food bought by itself tells what it costs there, so menus fill up as you log
function learnPrice(d) {
  const spot = spotNamed(d.spot), [i] = d.items;
  if (!spot || d.items.length !== 1 || !i.quantity || ["gram", "slice"].includes(i.unit) || d.spot === "Mess") return;
  const price = Math.round(d.price / i.quantity * 100) / 100, name = (i.said || i.name).slice(0, 60), listed = onMenu(spot, i.said || i.name) || onMenu(spot, i.name);
  if (listed) listed.price = price; else spot.menu.push({name: name[0].toUpperCase() + name.slice(1), price});
}

const inSpots = () => { const month = purchases(between(monthStart())); return store.spots.map(({name}) => { const all = visits(name, month); return [name, all.length, sum(all, e => e.price)]; }).sort((a, b) => b[2] - a[2] || b[1] - a[1]); };
function spotsTile() {
  const rows = inSpots(), all = sum(rows, r => r[2]);
  return tile("spots", "Eateries", all ? rupees(all) : "");
}
function spotsPage() {
  const rows = inSpots();
  return subPage("Eateries", "", `<p class="note">Spent in ${monthName()}. Tap one to log something there.</p>
    <div class="cards spots">${rows.map(([name, n, paid]) => `<button class="card" data-do="spot" data-id="${esc(name)}"><b>${esc(name)}</b>${n ? `<span>${rupees(paid)}</span>` : ""}<small>${n ? count(n, "visit") : "No visits yet"}</small></button>`).join("")}</div>
    ${state.spotForm === "new" ? `<form class="grid edit" data-submit="spot"><label class="wide">Name<input name="name" required maxlength="30" autocomplete="off"></label><button class="main go">Save</button><button type="button" data-do="spot-form">Cancel</button></form>` :
      `<button class="link more" data-do="spot-form" data-value="new">${icon("add")}Add an eatery</button>`}`);
}

// The sizes of one item go on one line, as in "Pizza: Farmhouse, small 200, large 400"
const menuText = menu => menu.map((m, n) => { const kin = x => x?.size && m.size && x.name === m.name && x.group === m.group, lead = m.group ? `${m.group}: ` : "";
  if (!m.size) return `${lead}${m.name} ${m.price}`;
  return menu.findIndex(kin) < n ? null : `${lead}${m.name}, ${menu.filter(kin).map(x => `${x.size.toLowerCase()} ${x.price}`).join(", ")}`; }).filter(Boolean).join("\n");
// "Cheese maggi 50", "Cheese maggi - ₹50" or "Cheese maggi: 50/-", one on each line
const readMenuLine = line => { const m = line.trim().match(/^(.*?\p{L}.*?)[\s:.₹-]*(?:rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:\/-|rs\.?|₹)?$/iu); return m && +m[2] > 0 ? {name: m[1].trim().slice(0, 60), price: +m[2]} : null; };
function readMenuText(text) {
  return text.split("\n").flatMap(line => {
    const kind = line.match(/^\s*([^:,]*\p{L}[^:,]*?)\s*:\s*(.+)$/u), grouped = kind && !/\b\d+\b/.test(kind[1]) && /\p{L}/u.test(kind[2].replace(/\brs\b/i, "")) ? kind : null, rest = grouped ? grouped[2] : line, group = grouped && {group: grouped[1].trim().slice(0, 30)};
    const [name, ...parts] = rest.split(",").map(p => p.trim()), sizes = parts.map(readMenuLine);
    if (sizes.length && sizes.every(Boolean) && !/\d$/.test(name) && (group || sizes.length > 1 || /^(mini|small|medium|regular|large|jumbo|half|full|single|double|hand tossed|fresh pan)$/i.test(sizes[0].name))) return sizes.map(z => ({name: name.slice(0, 60), price: z.price, ...group, size: z.name[0].toUpperCase() + z.name.slice(1, 20)}));
    const one = readMenuLine(rest);
    return one ? [{...one, ...group}] : [];
  }).slice(0, 400);
}

// ---- What a place sells ----

const rulesOf = (place, m) => { const p = PLACES[place]; return p ? {bought: p.bought.includes(m.name), food: p.made?.[fullName(m)] || p.foods[m.name], none: Boolean(p.onlyListed) && !p.made?.[fullName(m)] && !p.foods[m.name]} : {}; };
// "Country Feast pizza, medium", "Oreo shake"
const fullName = m => m.size ? `${m.name}${m.group ? ` ${m.group.toLowerCase().replace(/s$/, "")}` : ""}, ${m.size.toLowerCase()}` : m.name;
function foodAt(place, m) {
  const name = fullName(m), {food, none} = rulesOf(place, m);
  return ownNamed(name) || LEARNED.get(name.toLowerCase()) || (food?.name ? food : food ? exactFood(food) : none ? null : exactFood(name));
}

// A food read from a sentence, when it's from a place whose menu is known: that place's own portion, or no estimate
function atPlace(place, item) {
  const spot = spotNamed(place);
  if (!PLACES[place] || !spot || item.food?.own || item.unit === "gram") return item;
  let name = item.name.toLowerCase().replace(/\bgravy\b/, "curry"), {quantity} = item;
  if (/\bhalf\b/.test(name) || quantity === 0.5) {  // a half plate on the menu isn't half of a full one
    const half = `half ${name.replace(/\bhalf\b/, " ").replace(/\s+/g, " ").trim()}`;
    if (onMenu(spot, half)) [name, quantity] = [half, 1];
  }
  if (PLACES[place].onlyListed && !onMenu(spot, name)) {  // "latte" is enough when there's one latte
    const wanted = wordsOf(name), close = spot.menu.filter(m => !m.size && wanted.length && wanted.every(w => wordsOf(m.name).some(o => same(w, o))));
    if (close.length === 1 && 2 * wanted.length >= menuWords(close[0].name.replace(/\b\d+ ?ml\b/i, "")).length) name = close[0].name;
  }
  const m = onMenu(spot, name) || sizesOf(spot, name)[0];
  if (!m) {
    const {brand} = PLACES[place], own = brand && exactFood(`${brand} ${name}`, brand);
    return own ? {...item, name: own.name, brand, food: own, options: [own], quantity: quantity || 1, unit: "pack"} : item;
  }
  const {food: listed, none} = rulesOf(place, m), food = foodAt(place, m), known = onMenu(spot, name) ? fullName(m) : item.name;
  return none && !food ? {...item, name: known, food: null, options: [], none: true, quantity: quantity || 1, unit: "serving"} : listed ? {...item, name: known, food, options: [food], quantity: quantity || 1, unit: food.slices && item.unit === "slice" ? "slice" : servedAs(food)} : item;
}

// "rajbhog kulfi 30" at Amul is Amul's own. What could be several things on the menu is left for the menu to ask.
function ofBrand(place, text) {
  const {brand} = PLACES[place] || {}, name = brand && text.replace(/₹|\b(?:rs|rupees?|of|an?|one|two|three)\b\.?|\d[\d.]*/gi, " ").replace(/\s+/g, " ").trim();
  return name && text.includes(name) && (/\d/.test(text.replace(/^\D*[1-9]\b(?=\s+\p{L})/u, "")) || !leftOpen(spotNamed(place), name)) && exactFood(`${brand} ${name}`, brand) ? text.replace(name, `${brand} ${name}`) : text;
}

// Every size of what was named without one: "country feast pizza"
function sizesOf(spot, name) {
  const wanted = menuWords(name);
  return spot.menu.filter(m => { const has = menuWords(m.name), kind = wordsOf(m.group || ""); return m.size && wanted.length && has.every(w => wanted.some(o => same(w, o))) && wanted.every(w => [...has, ...kind].some(o => same(w, o))); });
}
// A sentence that leaves the size or the type open, so it's chosen on the menu: {group, type}, or null
function leftOpen(spot, name) {
  const wanted = wordsOf(name), sizes = sizesOf(spot, name), group = wanted.length && spot.menu.find(m => m.group && wanted.every(w => wordsOf(m.group).some(o => same(w, o))))?.group;
  return sizes.length ? {group: sizes[0].group || "", type: sizes[0].name} : group && !onMenu(spot, name) ? {group, type: null} : null;
}

const cardOf = (place, m, n, name = fullName(m)) => { const paid = store.tracks !== "calories", food = PLACES[place] && !rulesOf(place, m).bought && foodAt(place, m), kcal = food ? nutrition(food, unitWeight(food, servedAs(food))[0]).kcal : null;
  return `<button class="card" data-do="menu-item" data-id="${n}"><b>${esc(name)}</b>${paid ? `<span>${rupees(m.price)}</span>` : ""}${kcal === null ? "" : `<small>${fmt(kcal)} kcal</small>`}</button>`; };

// Groups of things a place sells, each on its own note in a stack. Crusts of the same pizzas share one.
const groupOf = m => m.group || (m.size ? m.name : "");
const crustsOf = (place, kind) => PLACES[place]?.crusts?.[kind] || {};
const familyOf = (place, kind) => Object.entries(PLACES[place]?.crusts || {}).find(([, crusts]) => kind in crusts)?.[0] || kind;
const soldAt = spot => spot.menu.map((m, n) => [m, n]).filter(([m]) => store.tracks !== "calories" || !rulesOf(spot.name, m).bought);
function menuPanel(spot, title, edit) {
  const sold = soldAt(spot), kinds = new Map(), paid = store.tracks !== "calories", about = PLACES[spot.name]?.about;
  for (const [m] of sold) if (groupOf(m)) { const kind = familyOf(spot.name, groupOf(m)); kinds.set(kind, [...(kinds.get(kind) || []), m]); }
  const singles = sold.filter(([m]) => !groupOf(m));
  return panel(title, `<button class="link" data-do="${edit}" data-value="menu">Edit</button>`, !sold.length ? `<p class="note">Add what they sell, or just log things here. Prices are remembered as you go.</p>` :
    `${kinds.size ? `<div class="stack menu">${[...kinds].map(([kind, all]) => { const types = new Set(all.map(m => m.name)).size, low = Math.min(...all.map(m => m.price)), same = all.every(m => m.price === low);
      return `<button class="slip" data-do="pick" data-value="${esc(kind)}"><span><b>${esc(kind)}</b><small>${types > 1 ? count(types, "type") : count(all.length, "size")}</small></span>${paid ? `<strong>${same ? "" : "<small>from</small> "}${rupees(low)}</strong>` : ""}</button>`; }).join("")}</div>` : ""}
    ${singles.length ? `<div class="cards">${singles.map(([m, n]) => cardOf(spot.name, m, n)).join("")}</div>` : ""}${about && paid ? `<p class="note">${about}</p>` : ""}`);
}

// What's picked in a group: {kind, all, crusts, crust, types, type}, or null. Something is always chosen, so its prices show at once.
function picked(spot) {
  if (!spot || !state.pick) return null;
  const {group, type: named, crust: asked} = state.pick, kind = familyOf(spot.name, group || named), all = soldAt(spot).filter(([m]) => familyOf(spot.name, groupOf(m)) === kind);
  if (!all.length) return null;
  const names = crustsOf(spot.name, kind), crusts = Object.keys(names).filter(c => all.some(([m]) => m.group === c)).map(c => [c, names[c]]);
  const crust = crusts.length > 1 ? [asked, group].find(c => crusts.some(x => x[0] === c)) || crusts[0][0] : "", here = crust ? all.filter(([m]) => m.group === crust) : all;
  const types = [...new Set(here.map(([m]) => m.name))], type = types.includes(named) ? named : types[0];
  return {kind, all: here, crusts, crust, types, type};
}

// A size is a plate: the bigger the size, the bigger the plate, cut into its slices if we know how many
function dish(place, m, n, width) {
  const food = PLACES[place] ? foodAt(place, m) : null, kcal = food ? nutrition(food, unitWeight(food, servedAs(food))[0]).kcal : null, slices = food?.slices || 0;
  const cuts = Array.from({length: slices}, (_, i) => { const a = 2 * Math.PI * i / slices - Math.PI / 2; return `M50 50L${(50 + 50 * Math.cos(a)).toFixed(1)} ${(50 + 50 * Math.sin(a)).toFixed(1)}`; }).join("");
  return `<button class="dish" data-do="menu-item" data-id="${n}" style="width:${width}%"><i><u>${cuts ? `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${cuts}"/></svg>` : ""}<b>${store.tracks !== "calories" ? rupees(m.price) : kcal === null ? "?" : fmt(kcal)}</b></u></i>
    <strong>${esc(m.size)}</strong>${slices ? `<small>${slices} slices</small>` : ""}${kcal === null ? "" : `<small>${fmt(kcal)} kcal</small>`}</button>`;
}
function kindPage(spot) {
  const {kind, all, crusts, crust, types, type} = picked(spot), sized = all.some(([m]) => m.size), chosen = all.filter(([m]) => m.name === type), crustName = crusts.find(c => c[0] === crust)?.[1];
  const alike = chosen.every(([m]) => /^(hand tossed|fresh pan)$/i.test(m.size)), widths = chosen.length === 1 ? [36] : alike || chosen.length > 3 ? chosen.map(() => Math.min(33, 92 / chosen.length)) : chosen.length === 2 ? [28, 36] : [24.5, 30, 36];
  const plates = chosen.map(([m, n], i) => [m, n, widths[i]]);
  return `<section><div class="head top"><button class="plain back" data-do="pick" aria-label="Back">${icon("left")}</button><h1>${esc(kind)}</h1><span>${esc(spot.name)}</span></div></section>
    ${sized ? `${panel(`${types.length > 1 ? type : "Size"}${crustName ? `, ${crustName.toLowerCase()}` : ""}`, "", `<div class="dishes" role="group" aria-label="Size" aria-live="polite">${plates.map(([m, n, width]) => dish(spot.name, m, n, width)).join("")}</div>
      ${chosen.some(([m]) => rulesOf(spot.name, m).none) ? `<p class="note">No calories, since an estimate would be a guess.</p>` : ""}`)}
    ${crusts.length > 1 ? panel("Crust", "", chips("Crust", crusts, crust, "pick-crust")) : ""}
    ${types.length > 1 ? panel("Type", "", chips("Type", types.map(t => [t, t]), type, "pick-type")) : ""}` :
    `<div class="cards">${all.map(([m, n]) => cardOf(spot.name, m, n)).join("")}</div>`}`;
}

// A tap on something a place sells. A whole mess meal brings that day's menu with it.
function order(place, n) {
  const m = spotNamed(place).menu[n], name = fullName(m), {bought, none} = rulesOf(place, m), meal = place === "Mess" && MESS_MEALS.find(x => x.toLowerCase() === name.toLowerCase()), back = state.page;
  state.pick = null;
  if (meal && messAt(meal)) { logMess(meal, Date.now(), "", "", null, m.price); return false; }
  const food = bought ? null : foodAt(place, m), options = food ? [food] : none || bought ? [] : candidates(name), money = bought || store.tracks === "money";
  startDraft({text: bought ? `${place} ${name.toLowerCase()}` : name, spot: place, price: store.tracks === "calories" ? null : m.price, back, kind: money ? "money" : store.tracks, ...(meal && {meal}),
    items: money ? [] : [Object.assign(draftItem({name, food, options, none: none && !food, quantity: 1, unit: food ? servedAs(food) : "serving"}), {guessed: false})]});
}

function spotPage() {
  const spot = spotNamed(state.spot);
  if (!spot) { state.page = "spots"; return spotsPage(); }
  if (!state.spotForm && picked(spot)) return kindPage(spot);
  const all = visits(spot.name), paid = purchases(all), month = paid.filter(e => e.at >= monthStart()), often = new Map(), editing = state.spotForm;
  for (const e of all) for (const i of e.items) often.set(i.name, (often.get(i.name) || 0) + 1);
  const top = [...often].sort((a, b) => b[1] - a[1]).slice(0, 5), first = all.at(-1);
  return `${topBar(spot.name)}
    ${strip([cell(monthName(), rupees(sum(month, e => e.price)), count(month.length, "visit")), cell("In all", rupees(sum(paid, e => e.price)), first ? `${count(all.length, "visit")} since ${new Date(first.at).toLocaleDateString("en-IN", {day: "numeric", month: "short"})}` : "No visits yet")])}
    ${editing ? panel("Menu", "", `<form class="grid edit" data-submit="menu"><label class="wide">Name<input name="name" required maxlength="30" value="${esc(spot.name)}"></label>
        <label class="wide">One item on each line, with its price. To group items, write it like this: Pizza: Farmhouse, small 200, large 400<textarea name="menu" rows="10" placeholder="Cheese maggi 50">${esc(typeof editing === "object" ? editing.text : menuText(spot.menu))}</textarea></label>
        <button class="main go">Save</button><button type="button" data-do="spot-form">Cancel</button><button type="button" class="wide" data-do="menu-photo" data-value="${esc(spot.name)}">${icon("camera")}Fill from a photo of the menu</button>
        <button type="button" class="danger wide" data-do="drop-spot">Remove this eatery</button></form>`) : menuPanel(spot, "Menu", "spot-form")}
    ${top.length ? panel("What you have most", "", bars(top.map(([name, n]) => [name, count(n, "time"), n / top[0][1]]))) : ""}
    ${paid.length ? panel("Purchases", count(paid.length, "purchase"), byDay(paid, state.shown, e => line(titleOf(e), `${byOthers(e) ? `${e.method} · ` : ""}${clock(e.at)}`, rupees(e.price), e.id)) + (paid.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : "")) : ""}`;
}

// What Gemini read from a photo of a menu, put where it can be checked. False if there was nothing.
function menuRead(what, seen) {
  if (what === "mess") {
    const meals = (seen.meals || []).filter(m => m.foods?.length), put = (day, meal, foods) => {
      const has = messList(store.mess[day]?.[meal] || ""), text = [...new Set([...(fresh.has(day + meal) ? has : []), ...foods.map(f => f.replace(/[,;\n]/g, " ").trim())])].filter(Boolean).join(", ").slice(0, 400);
      fresh.add(day + meal); (store.mess[day] ??= {})[meal] = text;
    }, fresh = new Set();
    if (!meals.length) return false;
    for (const m of [...meals].sort((a, b) => (a.day === "Every day") - (b.day === "Every day"))) for (const day of m.day === "Every day" ? [0, 1, 2, 3, 4, 5, 6] : [WEEK.indexOf(m.day)]) if (day >= 0 && MESS_MEALS.includes(m.meal)) put(day, m.meal, m.foods);
    save();
    ACTIONS.page("mess");
    notice("Menu filled in. Check each day.", null, true);
  } else {
    const items = (seen.items || []).filter(i => i.name?.trim() && i.price_inr > 0).map(i => ({name: i.name.replace(/\s+/g, " ").trim().slice(0, 60), price: i.price_inr})), spot = spotNamed(what);
    if (!items.length || !spot) return false;
    ACTIONS.page("spot");
    Object.assign(state, {spot: what, spotForm: {text: menuText([...spot.menu.filter(m => !onMenu({menu: items}, `${m.name} ${m.size || ""}`)), ...items])}});
    notice("Check the prices, then save.");
  }
  buzz("done");
  draw();
  return true;
}

// ---- What's safe to spend ----

// The next day money comes in: the date they gave, then the same day of every month
function nextPayday() {
  if (!store.payday) return null;
  const monthly = {every: "month", from: store.payday};
  for (let n = 0; n < 600; n++) if (dueAt(monthly, n) >= dayStart(Date.now(), 1)) return dayStart(dueAt(monthly, n));
  return null;
}

// {each: for a day, today: what's left of today's share, due: recurring payments before then, until}, or null
function safeToSpend() {
  const until = nextPayday(), left = balanceNow();
  if (!until || left === null) return null;
  const days = Math.max(1, Math.round((until - dayStart()) / 86400000)), spent = sum(ownMoney(between(Math.max(dayStart(), store.balance.at))), e => e.price);
  let due = 0;
  for (const r of store.recurring) for (let n = r.n; n < r.n + 60 && dueAt(r, n) < until; n++) due += r.price;
  const each = (left + spent - due - putAside()) / days;
  return {each, today: each - spent, due, until, spent};
}
const until = at => new Date(at).toLocaleDateString("en-IN", {day: "numeric", month: "short"});


function safePanel(s) {
  if (state.payday) return `<form class="grid edit" data-submit="payday"><label class="wide">When does money come in next?<input type="date" name="payday" required min="${isoDay(dayStart(Date.now(), 1))}" value="${s ? isoDay(s.until) : ""}"></label>
    <p class="note wide">After that day, the same day of each month is used.</p><button class="main go">Save</button><button type="button" data-do="payday">Cancel</button>${store.payday ? `<button type="button" class="danger wide" data-do="drop-payday">Stop showing this</button>` : ""}</form>`;
  if (!store.balance) return "";
  if (!s) return `<button class="link start" data-do="payday">Work out what I can spend each day</button>`;
  const kept = [s.due && `${rupees(s.due)} kept for recurring payments`, putAside() && `${rupees(putAside())} for your savings`].filter(Boolean), more = kept.length ? `, with ${kept.join(" and ")}` : "";
  return `<div class="says"><p>${s.each <= 0 ? `<b>Nothing is left to spend</b> until ${until(s.until)}${more}.` : s.today < 0 ? `You're <b>${rupees(Math.ceil(-s.today))} over</b> today's share of ${rupees(Math.floor(s.each))}.` : `<b>${rupees(Math.floor(s.each))} a day</b> is safe to spend until ${until(s.until)}${more}.`}</p><button class="link" data-do="payday">Change</button></div>`;
}

// The places' own menus. A new log starts with them. One from before gets each of them once, and what's changed after that stays changed.
const putMenu = (spots, place) => { let spot = spots.find(s => s.name.toLowerCase() === place.toLowerCase()); if (!spot) spots.push(spot = {name: place, menu: []});
  for (const [name, price] of PLACES[place].instead || []) spot.menu = spot.menu.filter(m => m.group || m.size || m.name !== name || m.price !== price);
  for (const m of readMenuText(PLACES[place].menu)) { const here = spot.menu.find(x => sameLine(x, m)) || spot.menu.find(x => !x.group && !x.size && !m.size && x.name.toLowerCase() === m.name.toLowerCase()); if (here) Object.assign(here, m); else spot.menu.push(m); } };
const MESS_REMOVED = place => place === "Mess" && !spotNamed("Mess");
if (!broken) for (const place of Object.keys(PLACES)) if (store.menus?.[place] !== PLACES[place].from) { if (!MESS_REMOVED(place)) putMenu(store.spots, place); store.menus = {...store.menus, [place]: PLACES[place].from}; }
for (const place of Object.keys(PLACES)) putMenu(EMPTY.spots, place);
