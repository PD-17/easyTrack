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
  return `<section class="panel">${line(`Mess ${meal.toLowerCase()}`, messList(menu).join(", "), "", meal, "mess-meal")}</section>`;
}

function messPanel() {
  const today = messAt("Breakfast") || messAt("Lunch") || messAt("Snack") || messAt("Dinner"), set = Object.keys(store.mess).length;
  return panel("Mess menu", "", `${set ? "" : `<p class="note">Save your mess's weekly menu once. Then log a mess meal in one tap, and only take off what you skipped.</p>`}
    ${today ? MESS_MEALS.filter(m => messAt(m)).map(m => line(m, messList(messAt(m)).join(", "), "", m, "mess-meal")).join("") : ""}
    <button class="link more" data-do="page" data-value="mess">${set ? "Edit the menu" : `${icon("add")}Add the menu`}</button>`);
}

function messPage() {
  const day = state.messDay ?? weekday(), menu = store.mess[day] || {};
  return `<div class="title"><h1>Mess menu</h1></div>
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
async function logMess(meal, at = Date.now(), rest = "", said = "", method = null) {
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
  const items = entry.items.map(i => Object.assign(draftItem(i), {guessed: false, open: false})), price = more?.total || null;
  startDraft({said, also: more?.also || [], text: `Mess ${meal.toLowerCase()}`, spot: "Mess", meal, at, back: state.page === "mess" ? "food" : state.page, kind: price && store.tracks === "both" ? "both" : "calories", price, menu: items, items: [...items, ...(more?.items || []).map(draftItem)], ...(method && {method})});
  buzz("tap");
  draw();
}

// ---- The same meal again ----

const mealsOn = (day, meal) => between(day, dayStart(day, 1)).filter(e => e.items.some(i => i.meal === meal)).reverse();

function copyMeal(day, meal) {
  const entries = mealsOn(day, meal), paid = entries.filter(e => e.kind !== "calories" && e.price && e.items.every(i => i.meal === meal));
  startDraft({text: entries.map(titleOf).join(", ").slice(0, 300), meal, back: state.page, kind: paid.length && store.tracks === "both" ? "both" : store.tracks === "both" ? "calories" : store.tracks, price: paid.length ? sum(paid, e => e.price) : null,
    spot: entries[0].spot || null, ...(paid[0]?.method && {method: paid[0].method}), items: entries.flatMap(e => e.items.filter(i => i.meal === meal)).map(i => itemAgain(i, false))});
}

// ---- Places on campus ----

const visits = (name, entries = store.entries) => entries.filter(e => e.spot === name);
const NOT_A_SPOT = new Set(["mess", "amul", "vendi"]);  // also ordinary words or brands, so they need "at" or "from" before them, or to come first
const HEARD = {redi: ["ready", "reddy", "readi"], cnot: ["c not", "c-not", "c'not", "see not", "sea not", "connaught"], anc: ["a n c", "a.n.c", "a.n.c."], fm: ["f m", "f.m", "f.m."], vendi: ["vendy", "vending machine", "wendy"]};

// "redi maggi 40" -> ["maggi 40", "Redi"]
function readSpot(text) {
  if (store.tracks === "calories" || !shows("spots")) return [text, null];
  const safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), tidyUp = s => s.replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, "");
  for (const {name} of [...store.spots].sort((a, b) => b.name.length - a.name.length)) {
    const key = name.toLowerCase(), heard = [key, ...(HEARD[key] || [])].map(safe).join("|"), ordinary = NOT_A_SPOT.has(key) || ALIASES.has(key) || BRANDS.has(key);
    for (const pattern of [`(?:\\b(?:at|from|in)|@)\\s+(?:the\\s+)?(?:${heard})(?![\\p{L}\\p{N}])`, ordinary ? key === "amul" ? null : `^${safe(key)}(?![\\p{L}\\p{N}])` : `(?<![\\p{L}\\p{N}])(?:${[key, ...(HEARD[key] || []).filter(h => /[ .'-]/.test(h))].map(safe).join("|")})(?![\\p{L}\\p{N}])`]) {
      const found = pattern && text.match(new RegExp(pattern, "iu"));
      if (found) return [tidyUp(text.slice(0, found.index) + " " + text.slice(found.index + found[0].length)), name];
    }
  }
  return [text, null];
}

// "dinner 600 /3" or "split in 3" -> ["dinner 600", 3]
function readWays(text) {
  let ways = null;
  text = text.replace(/\s*(?:\/|÷)\s*([2-9])\s*$|[\s,]+(?:and\s+)?(?:split|divided|shared)\s+(?:by|in|into|between|among)\s+(?:us\s+)?([2-9]|two|three|four|five|six)(?:\s+(?:ways|people|friends|of us))?\s*$/i, (_, a, b) => { ways = +(a || NUMBER_WORDS[b.toLowerCase()] || b); return ""; });
  return [text, store.tracks === "calories" ? null : ways];
}

// What these foods cost by this place's menu, or null if one isn't on it
function menuPrice(name, items) {
  const spot = spotNamed(name);
  let total = 0;
  for (const i of items) {
    const listed = spot && i.unit !== "gram" && [i.said, i.name].map(n => n && onMenu(spot, n)).find(Boolean);
    if (!listed) return null;
    total += listed.price * (i.quantity || 1);
  }
  return items.length ? Math.round(total * 100) / 100 : null;
}

// One food bought by itself tells what it costs there, so menus fill up as you log
function learnPrice(d) {
  const spot = spotNamed(d.spot), [i] = d.items;
  if (!spot || d.items.length !== 1 || !i.quantity || i.unit === "gram" || d.spot === "Mess") return;
  const price = Math.round(d.price / i.quantity * 100) / 100, name = (i.said || i.name).slice(0, 60), listed = onMenu(spot, i.said || i.name) || onMenu(spot, i.name);
  if (listed) listed.price = price; else spot.menu.push({name: name[0].toUpperCase() + name.slice(1), price});
}

function spotsPanel() {
  const month = purchases(between(monthStart())), rows = store.spots.map(({name}) => { const all = visits(name, month); return [name, all.length, sum(all, e => e.price)]; }).sort((a, b) => b[2] - a[2] || b[1] - a[1]);
  return panel("Campus spots", rows.some(r => r[1]) ? `In ${monthName()}` : "", `${rows.slice(0, state.allSpots ? 99 : 5).map(([name, n, paid]) => line(name, n ? count(n, "visit") : "", paid ? rupees(paid) : "", name, "spot")).join("")}
    ${rows.length > 5 && !state.allSpots ? `<button class="link start" data-do="all-spots">Show all ${rows.length}</button>` : ""}
    ${state.spotForm === "new" ? `<form class="grid edit" data-submit="spot"><label class="wide">Name<input name="name" required maxlength="30" autocomplete="off"></label><button class="main go">Save</button><button type="button" data-do="spot-form">Cancel</button></form>` :
      `<button class="link more" data-do="spot-form" data-value="new">${icon("add")}Add a place</button>`}`);
}

const menuText = menu => menu.map(m => `${m.name} ${m.price}`).join("\n");
// "Cheese maggi 50", "Cheese maggi - ₹50" or "Cheese maggi: 50/-", one on each line
const readMenuText = text => text.split("\n").map(l => l.trim().match(/^(.*?\p{L}.*?)[\s:.₹-]*(?:rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:\/-|rs\.?|₹)?$/iu)).filter(m => m && +m[2] > 0).map(m => ({name: m[1].trim().slice(0, 60), price: +m[2]})).slice(0, 200);

function spotPage() {
  const spot = spotNamed(state.spot);
  if (!spot) { state.page = "money"; return moneyPage(); }
  const all = visits(spot.name), paid = purchases(all), month = paid.filter(e => e.at >= monthStart()), often = new Map(), editing = state.spotForm;
  for (const e of all) for (const i of e.items) often.set(i.name, (often.get(i.name) || 0) + 1);
  const top = [...often].sort((a, b) => b[1] - a[1]).slice(0, 5), first = all.at(-1);
  return `<div class="title"><h1>${esc(spot.name)}</h1></div>
    ${strip([cell(monthName(), rupees(sum(month, e => e.price)), count(month.length, "visit")), cell("In all", rupees(sum(paid, e => e.price)), first ? `${count(all.length, "visit")} since ${new Date(first.at).toLocaleDateString("en-IN", {day: "numeric", month: "short"})}` : "No visits yet")])}
    ${panel("Menu", editing ? "" : `<button class="link" data-do="spot-form" data-value="menu">Edit</button>`, editing ? `<form class="grid edit" data-submit="menu"><label class="wide">Name<input name="name" required maxlength="30" value="${esc(spot.name)}"></label>
        <label class="wide">One item on each line, with its price<textarea name="menu" rows="10" placeholder="Cheese maggi 50">${esc(typeof editing === "object" ? editing.text : menuText(spot.menu))}</textarea></label>
        <button class="main go">Save</button><button type="button" data-do="spot-form">Cancel</button><button type="button" class="wide" data-do="menu-photo" data-value="${esc(spot.name)}">${icon("camera")}Fill from a photo of the menu</button>
        <button type="button" class="danger wide" data-do="drop-spot">Remove this place</button></form>` :
      spot.menu.length ? `<div class="cards">${spot.menu.map((m, n) => `<button class="card" data-do="menu-item" data-id="${n}"><b>${esc(m.name)}</b><span>${rupees(m.price)}</span></button>`).join("")}</div>` :
      `<p class="note">Add what they sell, or just log things here. Prices are remembered as you go.</p>`)}
    ${top.length ? panel("What you have most", "", bars(top.map(([name, n]) => [name, count(n, "time"), n / top[0][1]]))) : ""}
    ${paid.length ? panel("Purchases", count(paid.length, "purchase"), paid.slice(0, state.shown).map(e => line(titleOf(e), `${byOthers(e) ? `${e.method} · ` : ""}${dayName(e.at)}, ${clock(e.at)}`, rupees(e.price), e.id)).join("") + (paid.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : "")) : ""}`;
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
    Object.assign(state, {spot: what, spotForm: {text: menuText([...spot.menu.filter(m => !onMenu({menu: items}, m.name)), ...items])}});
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
  const each = (left + spent - due) / days;
  return {each, today: each - spent, due, until, spent};
}
const until = at => new Date(at).toLocaleDateString("en-IN", {day: "numeric", month: "short"});

function safeCell() {
  const s = shows("balance") && safeToSpend();
  return s ? cell("Safe to spend today", rupees(Math.max(0, Math.floor(s.today))), s.each > 0 ? `${rupees(Math.floor(s.each))} a day until ${until(s.until)}` : `Until ${until(s.until)}`) : "";
}

function safePanel(s) {
  if (state.payday) return `<form class="grid edit" data-submit="payday"><label class="wide">When does money come in next?<input type="date" name="payday" required min="${isoDay(dayStart(Date.now(), 1))}" value="${s ? isoDay(s.until) : ""}"></label>
    <p class="note wide">After that day, the same day of each month is used.</p><button class="main go">Save</button><button type="button" data-do="payday">Cancel</button>${store.payday ? `<button type="button" class="danger wide" data-do="drop-payday">Stop showing this</button>` : ""}</form>`;
  if (!store.balance) return "";
  if (!s) return `<button class="link start" data-do="payday">Work out what I can spend each day</button>`;
  const more = s.due ? `, with ${rupees(s.due)} kept for recurring payments` : "";
  return `<p>${s.each <= 0 ? `<b>Nothing is left to spend</b> until ${until(s.until)}${more}.` : s.today < 0 ? `You're <b>${rupees(Math.ceil(-s.today))} over</b> today's share of ${rupees(Math.floor(s.each))}.` : `<b>${rupees(Math.floor(s.each))} a day</b> is safe to spend until ${until(s.until)}${more}.`} <button class="link" data-do="payday">Change</button></p>`;
}
