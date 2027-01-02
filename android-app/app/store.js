// Everything the person saves. It stays in this app's own storage on the phone.
const EMPTY = {entries: [], shortcuts: [], goals: {kcal: null, budget: null}, budgets: {}, recurring: [], notAgain: [], foods: [], moves: [], balance: null, categories: [], weights: [], water: {}, hide: [], turnedOn: [], savings: [], body: null, method: null, semesters: [], ready: false, tracks: "both",
  mess: {}, katori: null, names: {}, payday: null, skipped: [], labels: {sodexo: {said: "Sodexo", name: "ANC", category: "Food", part: true}, vendingbrothers: {said: "Vending Brothers", name: "Vendi", category: "Food", part: true}},  // skipped: lines of a statement the person left out
  // Places on campus, with what they sell. The prices are from the person's own screenshot of 27 Dec 2026, and change as they log.
  spots: [["Redi", [["Maggi", 40]]], ["ANC"], ["FM"], ["Cnot", [["Choco lava", 50]]], ["Amul"], ["Vendi"], ["Mess"]].map(([name, menu = []]) => ({name, menu: menu.map(([name, price]) => ({name, price}))}))};
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// In the app the log is in a database on the Android side (Log.java): a row for each entry and each move of money, and one for
// each of the other things. In a browser, and in the app before version 2.2, it's one text in the page's own storage.
const LOG = "easytrack", DRAFT = `${LOG}-draft`;  // where a browser keeps it
const LISTS = {entries: "entry", moves: "move"};
const rowsRead = window.Phone?.logRead?.(), inDatabase = typeof rowsRead === "string";
let inRows = new Map();  // what the database holds: "entry abc" -> its text
let broken = "";        // why the log couldn't be opened. Nothing is saved until the person chooses what to do.
let unsaved = false;    // the last change didn't reach the phone's storage
let unread = 0;         // rows that were damaged
let draftKept = null;

function readRows(text) {
  if (text[0] === "!") throw new Error(text.slice(1));
  const found = {entries: [], moves: []};
  unread = 0;
  for (const [kind, id, value] of JSON.parse(text)) {
    if (kind === "draft") { draftKept = value; continue; }
    try {
      const thing = JSON.parse(value), list = Object.keys(LISTS).find(l => LISTS[l] === kind);
      if (list) found[list].push(thing); else found[id] = thing;
      inRows.set(`${kind} ${id}`, value);
    } catch { unread++; }  // one damaged row doesn't take the rest with it. It stays in the database.
  }
  if (unread && !inRows.size) throw new Error("none of it could be read");
  for (const list of Object.keys(LISTS)) found[list].sort((a, b) => b.at - a.at);
  return found;
}

function openLog() {
  try {
    if (!inDatabase) return JSON.parse(localStorage.getItem(LOG) || "{}");
    const found = readRows(rowsRead);
    if (inRows.size) return found;
    return JSON.parse(localStorage.getItem(LOG) || "{}");  // the first time after an update from before 2.2
  } catch (error) {
    broken = String(error.message || error).slice(0, 200);
    return {};
  }
}
const store = {...JSON.parse(JSON.stringify(EMPTY)), ...openLog()};

// Returns whether it's on the phone's storage. If not, everything is still here, and the next save tries all of it again.
function save() {
  if (broken) return false;
  try {
    if (inDatabase) writeRows(); else localStorage.setItem(LOG, JSON.stringify(store));
    unsaved = false;
  } catch (error) { console.log("not saved:", error); unsaved = true; }
  if (!unsaved) { window.changed?.(); window.healthChanged?.(); }  // to Google Drive when signed in, and to Health Connect when it's on
  return !unsaved;
}

function writeRows() {
  const now = new Map(), put = [], drop = [];
  for (const [name, value] of Object.entries(store)) {
    if (!LISTS[name]) { now.set(`rest ${name}`, JSON.stringify(value)); continue; }
    for (const thing of value) {
      while (!thing.id || now.has(`${LISTS[name]} ${thing.id}`)) thing.id = newId();  // two with one id would become one row
      now.set(`${LISTS[name]} ${thing.id}`, JSON.stringify(thing));
    }
  }
  const split = key => [key.slice(0, key.indexOf(" ")), key.slice(key.indexOf(" ") + 1)];
  for (const [key, text] of now) if (text !== undefined && inRows.get(key) !== text) put.push([...split(key), text]);
  for (const key of inRows.keys()) if (!now.has(key)) drop.push(split(key));
  if (!put.length && !drop.length) return;
  const problem = window.Phone.logWrite(JSON.stringify({put, drop}));
  if (problem !== "") throw new Error(problem);
  inRows = now;
}

// An update from before 2.2: move the log into the database, and check that all of it arrived before the old copy is retired
if (inDatabase && !broken && !inRows.size && localStorage.getItem(LOG)) {
  const text = localStorage.getItem(LOG);
  if (save()) {
    const arrived = inRows;
    inRows = new Map();
    try {
      const back = readRows(window.Phone.logRead());
      if (back.entries.length !== store.entries.length || back.moves.length !== store.moves.length || [...arrived].some(([key, value]) => inRows.get(key) !== value)) throw new Error("not all of it arrived");
      localStorage.setItem("easytrack-before-2.2", text);
      localStorage.removeItem(LOG);
    } catch (error) { console.log("log not moved:", error); }
    inRows = arrived;
  }
}

// The log can't be read and the person goes on without it, or with a backup. The damaged one is kept, out of the way.
function startOver() {
  if (inDatabase) window.Phone.logSetAside?.();
  const old = localStorage.getItem(LOG);
  if (old) { localStorage.setItem("easytrack-damaged", old); localStorage.removeItem(LOG); }
  cloud.last && Object.assign(cloud.last, {base: {}, prev: {}});  // or an empty log would look like everything was deleted
  window.Phone?.stopBackup?.();  // or the next automatic backup would replace the good one with an empty log
  inRows = new Map();
  broken = "";
  return save();
}

// The entry being checked when the app was left
function keepDraftText(text) {
  if (broken) return;
  if (inDatabase) { localStorage.removeItem(DRAFT); window.Phone.logWrite(JSON.stringify(text ? {put: [["draft", "now", text]], drop: []} : {put: [], drop: [["draft", "now"]]})); }
  else if (text) localStorage.setItem(DRAFT, text); else localStorage.removeItem(DRAFT);
}
const draftText = () => inDatabase && draftKept || localStorage.getItem(DRAFT);

// Kept apart from the log, so it's never in a backup
const keyInApp = typeof window.Phone?.geminiKey?.() === "string";
function keepGeminiKey(key) {
  localStorage.removeItem("gemini-limits");  // they belonged to the old key
  if (keyInApp) return window.Phone.keepGeminiKey(key);
  if (key) localStorage.setItem("gemini-key", key); else localStorage.removeItem("gemini-key");
  return true;
}
const geminiKey = () => keyInApp ? window.Phone.geminiKey() : localStorage.getItem("gemini-key") || "";
if (keyInApp && localStorage.getItem("gemini-key") && window.Phone.keepGeminiKey(localStorage.getItem("gemini-key"))) localStorage.removeItem("gemini-key");

function saveEntry(entry) {
  const at = store.entries.findIndex(e => e.id === entry.id);
  if (at >= 0) store.entries[at] = entry; else store.entries.push(entry);
  store.entries.sort((a, b) => b.at - a.at);  // newest first
  save();
}

// Also removes what others owed from splitting it. Returns those, in case it's put back.
function deleteEntry(id) {
  const shares = store.moves.filter(m => m.from === id);
  store.entries = store.entries.filter(e => e.id !== id);
  store.moves = store.moves.filter(m => m.from !== id);
  save();
  return shares;
}

// The person's own categories join the built-in ones everywhere, with Other last
const BUILT_IN = {...CATEGORIES};
function applyCategories() {
  for (const name of Object.keys(CATEGORIES)) delete CATEGORIES[name];
  const {Other, ...rest} = BUILT_IN;
  Object.assign(CATEGORIES, rest, Object.fromEntries(store.categories.map(name => [name, "a category they made themselves, for what its name says"])), {Other});
  ENTRY_SCHEMA.properties.category.enum = ENTRY_SCHEMA.properties.other.items.properties.category.enum = PHOTO_SCHEMA.properties.category.enum = Object.keys(CATEGORIES);
}
const categoryName = v => { const name = words(v, 30).replace(/\s+/g, " ").trim(); return /^[\p{L}\p{N}]/u.test(name) ? name[0].toUpperCase() + name.slice(1) : ""; };
applyCategories();

const number = v => typeof v === "number" && isFinite(v) ? v : null;
const words = (v, most) => typeof v === "string" ? v.slice(0, most) : "";

const itemsIn = items => (Array.isArray(items) ? items : []).slice(0, 50).map(i => ({
  name: words(i.name, 200), quantity: number(i.quantity), unit: UNITS.includes(i.unit) || i.unit === "pizza" ? i.unit : "serving",
  meal: MEALS.includes(i.meal) ? i.meal : "Snack", source: words(i.source, 100) || null, estimated: Boolean(i.estimated),
  ...Object.fromEntries(["grams", ...MACROS].map(f => [f, number(i[f])])), ...Object.fromEntries(MORE.filter(f => i[f] !== undefined).map(f => [f, number(i[f])])), ...(i.edited === true && {edited: true})}));

// Read a backup. The file comes from outside, so only known fields of the right kind are kept.
function readBackup(text) {
  const data = JSON.parse(text);
  if (!Array.isArray(data?.entries)) throw new Error("not a backup");
  const added = (Array.isArray(data.categories) ? data.categories : []).map(categoryName).filter(Boolean).slice(0, 30);
  for (const name of added) if (!Object.keys(CATEGORIES).some(c => c.toLowerCase() === name.toLowerCase())) store.categories.push(name);
  applyCategories();
  const positive = v => number(v) > 0 ? v : null, aDay = v => /^20\d\d-\d\d-\d\d$/.test(v) && !isNaN(new Date(v)) ? v : null;
  return {
    entries: data.entries.filter(e => number(e?.at) !== null).map(e => ({
      id: words(e.id, 40).replace(/[^\w-]/g, "") || newId(), at: e.at, text: words(e.text, 500),
      kind: ["both", "calories", "money"].includes(e.kind) ? e.kind : "both", price: number(e.price), ...(METHODS.includes(e.method) && {method: e.method}),
      ...(positive(e.bill) && {bill: e.bill}), ...Object.fromEntries(["spot", "ref", "payee", "payer", "among"].map(f => [f, words(e[f], f === "among" ? 300 : 80)]).filter(f => f[1])), ...(typeof e.label === "string" && {label: e.label.slice(0, 40)}),
      category: Object.hasOwn(CATEGORIES, e.category) ? e.category : "Other",
      items: itemsIn(e.items)})).sort((a, b) => b.at - a.at),
    shortcuts: (Array.isArray(data.shortcuts) ? data.shortcuts : []).slice(0, 100).map(s => ({
      id: newId(), name: words(s?.name, 100), price: s?.price === null ? null : number(s?.price) || 0, ...Object.fromEntries(["spot", "label"].map(f => [f, words(s?.[f], 40)]).filter(f => f[1])), ...(s?.label === "" && {label: ""}), ...(MEALS.includes(s?.meal) && {meal: s.meal}), ...(number(s?.rank) !== null && {rank: s.rank}), ...(s?.items?.length && {kind: s.kind === "calories" ? "calories" : "both", items: itemsIn(s.items)}),
      category: Object.hasOwn(CATEGORIES, s?.category) ? s.category : "Other", ...(METHODS.includes(s?.method) && {method: s.method})})),
    spots: (Array.isArray(data.spots) ? data.spots : []).slice(0, 60).filter(s => spotName(s?.name)).map(s => ({name: spotName(s.name), menu: (Array.isArray(s.menu) ? s.menu : []).slice(0, 400)
      .filter(m => words(m?.name, 60).trim() && positive(m.price)).map(m => ({name: words(m.name, 60), price: m.price, ...(words(m.group, 30).trim() && {group: words(m.group, 30).trim()}), ...(words(m.size, 20).trim() && {size: words(m.size, 20).trim()})}))})),
    mess: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(day => [day, Object.fromEntries(MESS_MEALS.map(meal => [meal, words(data.mess?.[day]?.[meal], 400)]).filter(m => m[1].trim()))]).filter(d => Object.keys(d[1]).length)),
    names: Object.fromEntries(Object.entries(data.names || {}).slice(0, 2000).filter(([said, food]) => said.length <= 100 && Array.isArray(food)).map(([said, food]) => [said, [words(food[0], 200), words(food[1], 100)]])),
    labels: isThing(data.labels) ? Object.fromEntries(Object.values(data.labels).slice(0, 1000).filter(l => words(l?.name, 40).trim() && (!l.said || oneWord(words(l.said, 80)).length > 2)).map(l => !l.said ? [labelKey(words(l.name, 40).trim()), {said: "", name: words(l.name, 40).trim()}] : [oneWord(words(l.said, 80)), {said: words(l.said, 80), name: words(l.name, 40).trim(),
      category: Object.hasOwn(CATEGORIES, l.category) ? l.category : "Other", ...(l.part === true && {part: true})}])) : {},
    katori: positive(data.katori), payday: /^20\d\d-\d\d-\d\d$/.test(data.payday) && !isNaN(new Date(data.payday)) ? data.payday : null,
    skipped: (Array.isArray(data.skipped) ? data.skipped : []).map(k => words(k, 80)).filter(Boolean).slice(-3000),
    semesters: (Array.isArray(data.semesters) ? data.semesters : []).filter(d => /^20\d\d-\d\d-\d\d$/.test(d) && !isNaN(new Date(d))).slice(0, 40),
    notAgain: (Array.isArray(data.notAgain) ? data.notAgain : []).map(k => words(k, 300)).filter(Boolean).slice(-500),
    hide: (Array.isArray(data.hide) ? data.hide : []).filter(h => Object.hasOwn(EXTRAS, h)), turnedOn: (Array.isArray(data.turnedOn) ? data.turnedOn : []).filter(h => OFF_AT_FIRST.includes(h)),
    savings: (Array.isArray(data.savings) ? data.savings : []).slice(0, 100).filter(g => words(g?.name, 60).trim() && positive(g.target)).map(g => ({id: words(g.id, 20).replace(/\W/g, "") || newId(), name: words(g.name, 60).trim(), target: g.target, by: aDay(g.by), ...(words(g.entry, 40) && {entry: words(g.entry, 40).replace(/[^\w-]/g, "")})})),
    method: METHODS.includes(data.method) && !byOthers(data) ? data.method : null, body: bodyOf(data.body),
    goals: Object.fromEntries(["kcal", "budget", "protein", "carbs", "fat", "fibre", "sugar", "water", "weight", "weightFrom"].map(g => [g, positive(data.goals?.[g])])),
    weights: (Array.isArray(data.weights) ? data.weights : []).filter(w => /^20\d\d-\d\d-\d\d$/.test(w?.day) && positive(w.kg)).map(w => ({day: w.day, kg: w.kg, ...(w.from === "health" && {from: "health"})})),
    water: Object.fromEntries(Object.entries(data.water || {}).filter(([day, n]) => /^20\d\d-\d\d-\d\d$/.test(day) && positive(n))),
    budgets: Object.fromEntries(Object.keys(CATEGORIES).map(c => [c, number(data.budgets?.[c])]).filter(b => b[1] > 0)),
    recurring: (Array.isArray(data.recurring) ? data.recurring : []).slice(0, 100).filter(r =>
      Object.hasOwn(EVERY, r?.every) && /^20\d\d-\d\d-\d\d$/.test(r.from) && !isNaN(new Date(r.from))).map(r => ({
      id: words(r.id, 20).replace(/\W/g, "") || newId(), name: words(r.name, 100), price: number(r.price) || 0,
      category: Object.hasOwn(CATEGORIES, r.category) ? r.category : "Other", every: r.every, from: r.from, n: Math.max(0, Math.floor(number(r.n) || 0))})),
    foods: (Array.isArray(data.foods) ? data.foods : []).slice(0, 500).filter(f => words(f?.name, 100).trim() && number(f.kcal) !== null).map(f => ({
      id: words(f.id, 20).replace(/\W/g, "") || newId(), name: words(f.name, 100), unit: f.unit === "pack" ? "pack" : "serving", grams: f.grams > 0 ? number(f.grams) : null, serving: f.serving > 0 ? number(f.serving) : null, noPack: Boolean(f.noPack),
      ...Object.fromEntries([...SAVED, "price"].map(n => [n, number(f[n])])), barcode: words(f.barcode, 14).replace(/\D/g, "") || null, scanned: Boolean(f.scanned)})),
    moves: (Array.isArray(data.moves) ? data.moves : []).filter(m => Object.hasOwn(MOVES, m?.type) && number(m.at) !== null && number(m.price) !== null).map(m => ({
      id: words(m.id, 20).replace(/\W/g, "") || newId(), at: m.at, type: m.type, price: m.price, text: words(m.text, 100), ...(m.who && {who: words(m.who, 50)}), ...(m.ref && {ref: words(m.ref, 80)}), ...(m.from && {from: words(m.from, 40).replace(/[^\w-]/g, "")}), ...(m.goal && {goal: words(m.goal, 20).replace(/\W/g, "")})})),
    balance: number(data.balance?.amount) !== null && number(data.balance?.at) !== null ? {amount: data.balance.amount, at: data.balance.at} : null,
    tracks: ["calories", "money"].includes(data.tracks) ? data.tracks : "both"};
}

// The answers to the calorie goal questions, or null
const bodyOf = b => b && [b.age, b.height, b.kg].every(n => number(n) > 0) && ["male", "female"].includes(b.sex) && ACTIVITY.some(a => a[0] === b.activity) && AIMS.some(a => a[0] === b.aim) ?
  {age: b.age, sex: b.sex, height: b.height, kg: b.kg, activity: b.activity, aim: b.aim} : null;

// Add a backup to what's here. An entry that is in both stays as it is on this phone.
function restore(text) {
  const kept = readBackup(text), have = new Set(store.entries.map(e => e.id));
  const added = kept.entries.filter(e => !have.has(e.id) && have.add(e.id));
  if (!store.entries.length) Object.assign(store, {tracks: kept.tracks, hide: kept.hide});  // a new phone: show what the old one did
  store.method ??= kept.method; store.body ??= kept.body;
  store.entries = [...store.entries, ...added].sort((a, b) => b.at - a.at);
  if (!store.shortcuts.length) store.shortcuts = kept.shortcuts;
  store.notAgain = [...new Set([...store.notAgain, ...kept.notAgain])];
  if (!store.recurring.length) store.recurring = kept.recurring;
  for (const g of Object.keys(kept.goals)) store.goals[g] ??= kept.goals[g];
  store.weights = [...store.weights, ...kept.weights.filter(w => !store.weights.some(x => x.day === w.day))].sort((a, b) => compare(b.day, a.day));
  store.semesters = [...new Set([...store.semesters, ...kept.semesters])].sort();
  store.water = {...kept.water, ...store.water};
  store.ready = true;
  store.turnedOn = [...new Set([...store.turnedOn, ...kept.turnedOn])];
  store.savings.push(...kept.savings.filter(g => !store.savings.some(x => x.id === g.id)));
  store.budgets = {...kept.budgets, ...store.budgets};
  store.foods.push(...kept.foods.filter(f => !store.foods.some(x => x.id === f.id || f.barcode && x.barcode === f.barcode)));
  store.moves = [...store.moves, ...kept.moves.filter(m => !store.moves.some(x => x.id === m.id))].sort((a, b) => b.at - a.at);
  store.balance ??= kept.balance;
  // Logging fills menus by itself, so the backup's are added to what's here
  for (const s of kept.spots) { const here = spotNamed(s.name); if (here) here.menu.push(...s.menu.filter(m => !(m.group ? here.menu.some(x => sameLine(x, m)) : onMenu(here, `${m.name} ${m.size || ""}`)))); else store.spots.push(s); }
  store.mess = {...kept.mess, ...store.mess};
  store.names = {...kept.names, ...store.names};
  store.labels = {...kept.labels, ...store.labels};
  store.katori ??= kept.katori;
  store.payday ??= kept.payday;
  store.skipped = [...new Set([...store.skipped, ...kept.skipped])];
  learnNames();
  addOwnFoods();
  save();
  return added.length;
}

// ---- Your own foods ----

// Put them in the food list, in the same form as the rest: nutrients for 100 g. Without a weight, one serving counts as 100 g.
function addOwnFoods() {
  for (let i = FOODS.length; i--;) if (FOODS[i].own) FOODS.splice(i, 1);
  OWN.splice(0, OWN.length, ...store.foods.map(f => {
    const grams = f.grams || 100;
    return {own: true, id: f.id, name: f.name, brand: null, category: "DISH", serving_unit: f.unit, serving_g: f.unit === "pack" ? f.serving || null : grams, piece_g: null, pack_g: f.unit === "pack" ? grams : null, price_inr: null,
      ...Object.fromEntries(SAVED.map(n => [n, f[n] == null ? null : f[n] * 100 / grams])), source: f.scanned ? "Open Food Facts" : "Your foods", confidence: f.scanned ? "medium" : "your own",
      version_of: null, words: wordsOf(f.name), noWeight: !f.grams, noPack: f.noPack, barcode: f.barcode, price_own: f.price};
  }));
  FOODS.push(...OWN);
  lookedUp.clear();
}
addOwnFoods();

// Names the person once had to choose a food for
function learnNames() {
  LEARNED.clear();
  for (const [said, [name, source]] of Object.entries(store.names)) { const food = foodNamed(name, source); if (food) LEARNED.set(said, food); }
  katori = store.katori || 0;
}
learnNames();

const MESS_MEALS = ["Breakfast", "Lunch", "Snack", "Dinner"];
const spotName = v => words(v, 30).replace(/\s+/g, " ").trim();
const spotNamed = name => store.spots.find(s => s.name.toLowerCase() === String(name || "").toLowerCase()) || null;
const oneWord = text => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");  // "Kit Kat shake" and "KitKat shake" are the same
// The line of a spot's menu for this food, or undefined. Every word has to fit, in any order.
// The kind (pizza) may be left out, but not the size, since that decides the price.
const sameLine = (a, b) => ["name", "size", "group"].every(k => (a[k] || "").toLowerCase() === (b[k] || "").toLowerCase());
const menuWords = text => wordsOf(text).filter(w => w !== "n");  // "cheese n corn", "cheese and corn"
const onMenu = (spot, name) => { const wanted = menuWords(name); return wanted.length ? spot.menu.find(m => { const has = menuWords(`${m.name.replace(/\b\d+ ?ml\b/i, "")} ${m.size || ""}`), kind = wordsOf(m.group || "");
  return !m.size && oneWord(m.name) === oneWord(name) || has.every(w => wanted.some(other => same(w, other))) && wanted.every(w => has.some(other => same(w, other)) || kind.some(other => same(w, other))) && (m.group || has.length === wanted.length); }) : undefined; };

// ---- Recurring payments ----
// Each one starts on the day `from`, and n of them are logged so far. Days between payments, or months.
const EVERY = {week: {name: "Every week", days: 7}, "28 days": {name: "Every 28 days", days: 28}, month: {name: "Every month", months: 1},
  "84 days": {name: "Every 84 days", days: 84}, year: {name: "Every year", months: 12}};

function dueAt(r, n = r.n) {
  const [year, month, day] = r.from.split("-").map(Number), {days, months} = EVERY[r.every];
  if (days) return new Date(year, month - 1, day + days * n, 9).getTime();
  const last = new Date(year, month + months * n, 0).getDate();  // the 31st becomes the last day of a shorter month
  return new Date(year, month - 1 + months * n, Math.min(day, last), 9).getTime();
}

// Log every payment that has come due since the app was last open, on its own date. Returns their names.
function logRecurring() {
  const names = [], have = new Set(store.entries.map(e => e.id));
  if (store.tracks === "calories") return names;
  for (const r of store.recurring) {
    for (let most = 600; most && dayStart(dueAt(r)) <= Date.now(); most--, r.n++) {
      const id = `r-${r.id}-${isoDay(dueAt(r)).replaceAll("-", "")}`;  // from the date, so restoring a backup can't log it twice
      if (have.has(id)) continue;
      store.entries.push({id, at: Math.min(dueAt(r), Date.now()), text: r.name, kind: "money", price: r.price, category: r.category, items: []});
      names.push(r.name);
    }
  }
  if (names.length) { store.entries.sort((a, b) => b.at - a.at); save(); }
  return names;
}

// ---- What past entries say ----

// Every word must start a word of the entry: its name, category, meal, price or date
const plain = text => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}.]+/gu, " ").trim();
function findEntries(query) {
  const wanted = plain(query).split(" ").filter(Boolean), names = wanted.filter(w => !LITTLE_WORDS.has(w));
  if (!wanted.length) return [];
  const found = entriesWith(wanted);
  return found.length || !names.length ? found : entriesWith(names);  // "shoes in october"
}
function entriesWith(wanted) {
  return store.entries.filter(e => {
    if (store.tracks === "money" ? e.kind === "calories" : store.tracks === "calories" && !e.items.length) return false;
    const about = " " + plain([e.text, ...e.items.flatMap(i => [i.name, i.meal]), ...(e.kind === "calories" ? [] : [e.category, e.price, e.method || ""]), e.spot || "", e.payee || "", labelOf(e),
      new Date(e.at - DAY_ENDS).toLocaleDateString("en-IN", {weekday: "long", day: "numeric", month: "long", year: "numeric"})].join(" ")) + " ";
    return wanted.every(w => about.includes(w === "su" ? " su " : " " + w));  // not Sunday or sugar
  });
}

const foodsKey = items => JSON.stringify(items.map(i => [i.name.toLowerCase(), i.quantity, i.unit]).sort());

// What these foods cost last time, or null. The same foods together count first, then each one by itself.
function lastPrice(items) {
  if (!items.length) return null;
  const paid = store.entries.filter(e => e.kind === "both" && e.price && e.items.length);
  const together = paid.find(e => foodsKey(e.items) === foodsKey(items));
  if (together) return together.price;
  let total = 0;
  for (const item of items) {
    const alone = paid.find(e => e.items.length === 1 && e.items[0].quantity && e.items[0].unit === item.unit &&
      e.items[0].name.toLowerCase() === item.name.toLowerCase());
    if (!alone || !item.quantity) return null;
    total += alone.price / alone.items[0].quantity * item.quantity;
  }
  return Math.round(total * 100) / 100;
}

const lastAmount = name => store.entries.flatMap(e => e.items).find(i => i.name === name && i.quantity) || null;

// The entries logged most often in the last 60 days, without the ones that were taken off the Add page or are a shortcut already
const againKey = e => (e.kind + (e.items.length ? foodsKey(e.items) : e.text.trim().toLowerCase())).slice(0, 300);
function commonEntries(most = 6) {
  const off = new Set([...store.notAgain, ...store.shortcuts.map(s => againKey({kind: "money", items: [], ...s, text: s.name}))]);
  const since = Date.now() - 60 * 86400000, counts = new Map();
  for (const e of store.entries) {
    if (e.at < since || e.id.startsWith("r-") || e.kind === {calories: "money", money: "calories"}[store.tracks]) continue;
    const key = againKey(e);
    if (off.has(key)) continue;
    counts.set(key, {entry: counts.get(key)?.entry || e, times: (counts.get(key)?.times || 0) + 1});
  }
  return [...counts.values()].sort((a, b) => b.times - a.times).slice(0, most).map(c => c.entry);
}

function proteinForMoney(entries) {
  const groups = {};
  let paid = 0, protein = 0;
  for (const e of entries) {
    if (e.kind !== "both" || !e.price || !e.items.length || e.items.some(i => i.protein_g === null)) continue;
    const group = groups[e.items.map(i => i.name).sort().join(", ")] ??= [0, 0];
    const has = sum(e.items, i => i.protein_g);
    group[0] += e.price; group[1] += has; paid += e.price; protein += has;
  }
  return paid ? {each: 10 * protein / paid, best: Object.entries(groups).map(([name, [p, g]]) => [name, 10 * g / p])
    .sort((a, b) => b[1] - a[1]).slice(0, 5)} : null;
}

const sum = (list, value) => list.reduce((total, x) => total + (value(x) || 0), 0);
