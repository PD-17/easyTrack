// The screens. Each one is drawn from the state below, and drawn again when something changes.
const MEALS = ["Breakfast", "Lunch", "Snack", "Dinner", "Late night"];
const DAY_ENDS = 4 * 3600000;  // a day runs until 4 AM, so a snack at 1 AM counts towards the day before
const KINDS = {both: "Both", calories: "Only calories", money: "Only money"};
const ASKS = {both: ["What did you eat or buy?", "2 samosa, 1 chai, 40 rs"], calories: ["What did you eat?", "2 samosa and 1 chai"],
  money: ["What did you buy?", "Auto to college, 60 rs"]};
const QUICK = [["½", 0.5], ["1", 1], ["2", 2], ["3", 3]];
const LABEL_ROWS = [["Fat", "fat_g", "g"], ["Saturated fat", "sat_fat_g", "g", 1], ["Monounsaturated fat", "mono_fat_g", "g", 1],
  ["Polyunsaturated fat", "poly_fat_g", "g", 1], ["Trans fat", "trans_fat_g", "g", 1], ["Carbohydrates", "carbs_g", "g"],
  ["Sugar", "sugar_g", "g", 1], ["Fibre", "fibre_g", "g", 1], ["Protein", "protein_g", "g"], ["Sodium", "sodium_mg", "mg"],
  ["Cholesterol", "cholesterol_mg", "mg"], ["Potassium", "potassium_mg", "mg"]];
const ICONS = {
  mic: '<path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21"/>',
  keys: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8.5 14h7"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.7-4.7"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 8.5v7M11 8.5v7M13.5 8.5v7M16 8.5v7"/>',
  minus: '<path d="M5 12h14"/>', camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2.5h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.5"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', add: '<path d="M12 5v14M5 12h14"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H4.5M16 13.5h.01"/>',
  food: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2 0-3-2-3-5.5S15.5 3 17 3z"/>',
  down: '<path d="M5 9l7 7 7-7"/>', up: '<path d="M5 15l7-7 7 7"/>', check: '<path d="M5 12.5l5 5 9-11"/>',
  blocked: '<path d="M4 4l16 16M9 9.5V12a3 3 0 0 0 4.5 2.6M15 11V6a3 3 0 0 0-5.7-1.3M6 11.5a6 6 0 0 0 9.5 4.9M18 11.5a6 6 0 0 1-.5 2.4M12 17.5V21"/>',
  offline: '<path d="M4 4l16 16M7.5 9A5 5 0 0 0 7 19h11M10 6.3A5.5 5.5 0 0 1 17.4 11 4 4 0 0 1 20.5 17"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  unclear: '<path d="M12 7v6M12 17h.01"/><circle cx="12" cy="12" r="9"/>'};

const state = {page: broken ? "broken" : store.ready || store.entries.length ? "ai" : "setup", typed: "", typing: false, open: [], busy: false, listening: false, trouble: null, draft: null, day: null, shown: 15, editShortcuts: false, query: "", month: 0, editBudgets: false, recur: null, ownFood: null, editFoods: false, move: null, saving: null, reply: null, listed: false, scan: null, person: null, category: null, calc: null, semester: false, spot: null, spotForm: null, messDay: null, scanFor: null, file: null, payday: false};
const phone = window.Phone || null;  // the Android side: voice and files. Missing when opened in a browser.

const $ = selector => document.querySelector(selector);
const esc = text => String(text ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
// A fork and a rupee sign, as in the app's icon. tools/make_icon.py draws that one
const LOGO = `<svg class="logo" viewBox="21 37 54.4 33.2" aria-hidden="true"><path transform="translate(-4)" d="M28 37.6a2.4 2.4 0 0 1 2.4 2.4v10.5H25.6V40a2.4 2.4 0 0 1 2.4-2.4ZM35.4 37.6a2.4 2.4 0 0 1 2.4 2.4v10.5H33V40a2.4 2.4 0 0 1 2.4-2.4ZM42.8 37.6a2.4 2.4 0 0 1 2.4 2.4v10.5H40.4V40a2.4 2.4 0 0 1 2.4-2.4ZM25.6 50.5H45.2C45.2 55.8 42.6 58.4 38.6 59.3L39.4 66.2A3.4 3.4 0 0 1 36 69.9H34.8A3.4 3.4 0 0 1 31.4 66.2L32.2 59.3C28.2 58.4 25.6 55.8 25.6 50.5Z"/><path class="rupee" d="M74.35 37.55H50.92L51.35 43.08H74.78ZM71.5 69.17 67.7 64.78Q66.6 63.5 65.65 62.42Q64.7 61.35 63.61 60.36Q62.52 59.38 61 58.4L60.95 56.1L51.23 53.58V60.15L54.42 60.62L60.98 69.5H71.5ZM60 42.35Q61.35 43.55 61.89 44.81Q62.42 46.08 62.42 47.67V49.25Q62.42 51.38 61.15 52.48Q59.88 53.58 56.6 53.58H51.23L56.95 60L59.27 59.9Q65.35 59.62 68.17 57.11Q71 54.6 71 50.08V48.97Q71 46.95 70.45 45.31Q69.9 43.67 68.65 42.35ZM74.35 45.47H50.92L51.35 51H74.78Z"/></svg>`;
const fmt = (n, places = 0) => n === null || n === undefined ? "?" : n.toLocaleString("en-IN", {maximumFractionDigits: places});
const rupees = n => "₹" + (Number.isInteger(n) ? fmt(n) : n.toLocaleString("en-IN", {minimumFractionDigits: 2, maximumFractionDigits: 2}));
const brief = n => n < 100000 ? rupees(Math.round(n)) : `₹${fmt(n / 100000, 1)}L`;  // under a bar, where a long number doesn't fit
const count = (n, thing) => `${n} ${thing}${n === 1 ? "" : "s"}`;
const dayStart = (when = Date.now(), add = 0) => { const d = new Date(when - DAY_ENDS); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add, 4).getTime(); };
const monthStart = (add = 0) => { const d = new Date(Date.now() - DAY_ENDS); return new Date(d.getFullYear(), d.getMonth() + add, 1, 4).getTime(); };
const monthName = (add = 0) => new Date(monthStart(add)).toLocaleDateString("en-IN", {month: "long"});
const clock = at => new Date(at).toLocaleTimeString("en-IN", {hour: "numeric", minute: "2-digit", hour12: true}).toUpperCase();
const isoDay = at => { const d = new Date(at); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); };
const logDay = at => isoDay(at - DAY_ENDS);  // the day it counts towards
const dayName = at => dayStart(at) === dayStart() ? "Today" : dayStart(at) === dayStart(Date.now(), -1) ? "Yesterday" :
  new Date(at - DAY_ENDS).toLocaleDateString("en-IN", {weekday: "short", day: "numeric", month: "short", ...(Date.now() - at > 300 * 86400000 && {year: "numeric"})});
const between = (from, to = Infinity) => store.entries.filter(e => e.at >= from && e.at < to);
const foodsIn = entries => entries.flatMap(e => e.items);
const purchases = entries => entries.filter(e => e.kind !== "calories" && e.price !== null);
const titleOf = e => e.items.map(i => i.name).join(", ") || e.text;
const amount = (quantity, unit) => unit === "gram" ? `${fmt(quantity, 1)} g` : `${fmt(quantity, 2)} ${unit}${quantity > 1 ? "s" : ""}`;
const amountAndWeight = i => !i.quantity ? "" : amount(i.quantity, i.unit) +
  (i.grams && i.unit !== "gram" ? ` · ${i.estimated ? "about " : ""}${fmt(i.grams)} g` : "");
const usualMeal = (hour = new Date().getHours()) => hour >= 4 && hour < 11 ? "Breakfast" : hour >= 11 && hour < 16 ? "Lunch" :
  hour >= 16 && hour < 19 ? "Snack" : hour >= 19 && hour < 23 ? "Dinner" : "Late night";

let noticeTimer;
function notice(text, undo, done, time = 6000) {
  if (text && unsaved) [text, undo, done] = ["That isn't saved yet. See the top of the page.", null, false];
  $("#notice").innerHTML = text ? `${done ? `<b class="done">${icon("check")}</b>` : ""}<span>${esc(text)}</span>${undo ? `<button data-do="undo" data-id="${undo}">Undo</button>` : ""}` : "";
  clearTimeout(noticeTimer);
  if (text) noticeTimer = setTimeout(() => notice(""), time);
}

// ---- Parts ----

const chips = (name, options, chosen, action) => `<div class="chips" role="group" aria-label="${esc(name)}">${options.map(([value, label]) =>
  `<button data-do="${action}" data-value="${esc(value)}" aria-pressed="${value === chosen}">${esc(label)}</button>`).join("")}</div>`;

function cell(label, value, note, used, goal, colour) {
  const bar = goal ? `<i class="goal${used > goal ? " over" : ""}"><u style="width:${Math.min(100, 100 * used / goal)}%"></u></i>` : "";
  return `<div><dt>${colour ? `<i style="background:${colour}"></i>` : ""}${esc(label)}</dt><dd class="big" data-count="${esc(label)}">${esc(value)}</dd><dd>${esc(note)}</dd>${bar}</div>`;
}
const strip = cells => `<dl class="totals">${cells.join("")}</dl>`;
const leftOf = (used, goal, show, otherwise) => !goal ? otherwise :
  used <= goal ? `${show(goal - used)} left of ${show(goal)}` : `${show(used - goal)} over ${show(goal)}`;

const panel = (title, note, body) => `<section class="panel"><div class="head"><h2>${esc(title)}</h2><span>${note}</span></div>${body}</section>`;

const line = (title, detail, value, id, action = "open") => `<button class="line" data-do="${action}" data-id="${esc(id)}">
  <span><b>${esc(title)}</b>${detail ? `<small>${esc(detail)}</small>` : ""}</span><span class="value">${esc(value)}</span></button>`;

// Each of the last seven days: [when it starts, its total]
const lastDays = valueOf => [...Array(7)].map((_, n) => { const from = dayStart(Date.now(), n - 6); return [from, valueOf(between(from, dayStart(Date.now(), n - 5)))]; });

function week(valueOf, show) {
  const days = lastDays(valueOf);
  const most = Math.max(...days.map(d => d[1]), 1);
  if (!days.some(d => d[1])) return `<p class="note">Nothing in the last 7 days.</p>`;
  return `<ol class="week">${days.map(([at, value], n) => `<li class="${n === 6 ? "lit" : ""}"><i><u style="height:${100 * value / most}%"></u></i>
    <b>${show(value)}</b>${n === 6 ? "Today" : new Date(at).toLocaleDateString("en-IN", {weekday: "short"})}</li>`).join("")}</ol>`;
}

const spark = days => { const most = Math.max(...days.map(d => d[1]), 1); return `<i class="spark">${days.map(d => `<u style="height:${100 * d[1] / most}%"></u>`).join("")}</i>`; };

// A button on the Money or Food page that opens its own page, with the number that matters most there
const tile = (page, name, value = "") => `<button class="tile" data-do="page" data-value="${page}"><span>${esc(name)}</span>${value ? `<b>${esc(value)}</b>` : ""}</button>`;
// One of the notes stacked on the Money page. Each opens the page of the same colour. Without a number yet, it says how to start.
const slip = (page, name, note, value, look) => `<button class="slip ${look}" data-do="page" data-value="${page}"><span><b>${esc(name)}</b><small>${esc(note)}</small></span>${value ? `<strong data-count="${page}">${esc(value)}</strong>` : icon("right")}</button>`;

// Five bowls on a plate, one for each meal. A bowl fills up once something is logged for it.
function plate(eaten, centre = "", tappable = false) {
  const had = MEALS.map(meal => { const items = eaten.filter(i => i.meal === meal); return [meal, items.length, items.length && items.every(i => i.kcal === null) ? "?" : fmt(sum(items, i => i.kcal))]; });
  return `<div class="plate${centre ? " big" : ""}"${centre ? "" : ` role="img" aria-label="${had.filter(m => m[1]).map(m => `${m[0]}, ${m[2]} kcal`).join(". ") || "Nothing eaten yet"}"`}>${had.map(([meal, n, kcal], i) => {
    const turn = Math.PI * (0.4 * i - 0.5), at = `left:${(35.8 + 31.2 * Math.cos(turn)).toFixed(2)}%;top:${(35.8 + 31.2 * Math.sin(turn)).toFixed(2)}%`, inside = centre ? `<span>${meal}</span>${n ? `<b>${kcal}</b>` : tappable ? icon("add") : "<b>–</b>"}` : "";
    return tappable ? `<button class="bowl${n ? " full" : ""}" style="${at}" data-do="open-meal" data-value="${meal}" aria-label="${meal}, ${n ? `${kcal} kcal` : "nothing yet"}">${inside}</button>` : `<i class="bowl${n ? " full" : ""}" style="${at}">${inside}</i>`;
  }).join("")}${centre ? `<div class="centre">${centre}</div>` : ""}</div>`;
}

// A list with a heading for each day, and what was spent that day
const byDay = (all, show, row, total) => { let last; return all.slice(0, show).map(e => {
  const day = dayStart(e.at), there = day === last ? [] : all.filter(x => dayStart(x.at) === day), paid = sum(ownMoney(there), x => x.price), head = day === last ? "" : `<h3><span>${dayName(e.at)}</span>${total ? total(there) : paid ? rupees(paid) : ""}</h3>`;
  last = day; return head + row(e); }).join(""); };

// What can be picked on the check screen: it shows the choice, and the phone's own list opens over it
const pill = (label, name, options, chosen, empty = "") => `<label class="pill${chosen ? "" : " unset"}"><span>${esc(chosen ? options.find(o => o[0] === chosen)?.[1] ?? chosen : empty)}</span>${icon("down")}<select name="${name}" aria-label="${esc(label)}">${options.map(([value, text]) =>
  `<option value="${esc(value)}" ${value === chosen ? "selected" : ""}>${esc(text)}</option>`).join("")}</select></label>`;

// The page each page goes back to. Money, Add and Food are at the top.
const UP = {su: "money", balance: "money", people: "money", spots: "money", spot: "spots", budgets: "money", history: "money", recurring: "money", shortcuts: "money", statement: "money", savings: "money", labels: "money", label: "labels", update: "settings",
  get list() { return inFood(state.list) ? "food" : "history"; }, meal: "food", activity: "food", foods: "food", mess: "food", week: "food", weight: "food"};
const tabOf = page => UP[page] ? tabOf(UP[page]) : page;
const topBar = (title, note = "") => `<div class="head top"><button class="plain back" data-do="page" data-value="${UP[state.page]}" aria-label="Back">${icon("left")}</button><h1>${esc(title)}</h1><span>${note}</span></div>`;
// Settings, Search and Scan open from anywhere, so their arrow returns to the page before them
const backBar = title => `<div class="head top"><button class="plain back" data-do="back" aria-label="Back">${icon("left")}</button><h1>${esc(title)}</h1></div>`;
const subPage = (title, note, body) => `<section class="panel">${topBar(title, note)}${body}</section>`;

// opens: what a bar is made of, shown on a page of its own (see listPage)
const bars = rows => `<div class="shares">${rows.map(([name, value, share, note, over, opens]) => `<${opens ? `button data-do="open-list" data-value="${esc(JSON.stringify(opens))}"` : "div"}><span>${esc(name)}${note ? `<small>${esc(note)}</small>` : ""}</span><b>${esc(value)}${opens ? icon("right") : ""}</b>
  <i class="${over ? "over" : ""}"><u style="width:${Math.min(100, 100 * share)}%"></u></i></${opens ? "button" : "div"}>`).join("")}</div>`;

const MOST = 99999999;  // ten crore. More than that is a slip of the finger
const field = (label, name, value, extra = "") => `<label>${esc(label)}<input name="${name}" type="number" inputmode="decimal" min="0" step="any"
  value="${value ?? ""}" ${extra}${extra.includes("max=") ? "" : ` max="${MOST}"`}></label>`;
const select = (label, name, options, chosen) => `<label>${esc(label)}<select name="${name}">${options.map(([value, text]) =>
  `<option value="${esc(value)}" ${value === chosen ? "selected" : ""}>${esc(text)}</option>`).join("")}</select></label>`;

// ---- Pages ----

function drawTop() {
  const tabs = [["money", "Money", "wallet"], ["ai", "Add", "plus"], ["food", "Food", "food"]].filter(([id]) => id !== {calories: "money", money: "food"}[store.tracks]), tab = tabOf(state.page);
  // The colours: blue for money, yellow for food, lavender for SU
  Object.assign(document.body.dataset, {page: state.draft ? "draft" : state.page, tint: state.draft ? "" : state.page === "su" ? "su" : tab});
  $("#top").innerHTML = state.draft ? "" : `<div class="name">${LOGO}<span>easyTrack</span>
    ${["search", "setup", "broken"].includes(state.page) ? "" : `<button class="plain" data-do="search" aria-label="Search">${icon("search")}</button>`}
    ${["settings", "setup", "broken"].includes(state.page) ? "" : `<button class="plain" data-do="page" data-value="settings" aria-label="Settings">${icon("gear")}</button>`}</div>`;
  // No tabs while listening or while an entry is being checked, so a stray tap can't throw it away
  const bar = $("#tabs"), ids = state.draft || ["ai", "meal"].includes(state.page) && (state.listening || state.busy) || ["setup", "broken"].includes(state.page) ? "" : tabs.map(t => t[0]).join();
  if (bar.dataset.tabs !== ids) {
    bar.dataset.tabs = ids;
    bar.innerHTML = ids && `<div>${tabs.map(([id, name, sign]) => `<button data-do="page" data-value="${id}">${icon(sign)}${name}</button>`).join("")}</div>`;
  }
  for (const button of bar.querySelectorAll("button")) button.setAttribute("aria-current", button.dataset.value === tab ? "page" : "false");
}

// The tabs would sit on top of the keyboard, so hide them while it's open: the page is then much shorter than it was
let tallest = innerHeight, wide = innerWidth;
window.addEventListener("resize", () => {
  if (innerWidth !== wide) [tallest, wide] = [innerHeight, innerWidth];
  tallest = Math.max(tallest, innerHeight);
  document.body.classList.toggle("keyboard", innerHeight < tallest * 0.75);
});

// A shortcut: {id, name, price, category, and where it's known method, spot, label, meal, kind and items}. One without a kind is only money.
// Without a price it's only calories, or the price is asked for each time.
const canPay = s => s.kind !== "calories";
const asksPrice = s => s.price === null && canPay(s) && store.tracks !== "calories";
// One tap to log: the person's shortcuts, or what they log most until they have any. Edit takes things off, and makes shortcuts.
const canLog = s => store.tracks === "both" || (store.tracks === "money" ? canPay(s) : Boolean(s.items?.length));
const worthOf = e => store.tracks !== "calories" && e.kind !== "calories" && e.price ? rupees(e.price) : e.items?.length && sum(e.items, i => i.kcal) ? `${fmt(sum(e.items, i => i.kcal))} kcal` : "";
const shortcutPill = s => `<button class="${s.items?.length && store.tracks !== "money" ? "ate" : "bought"}" data-do="shortcut" data-id="${esc(s.id)}"><span>${esc(s.name)}</span><small>${asksPrice(s) ? "₹ ?" : worthOf(s)}</small></button>`;
// In a list to change them: first to last is the order they're shown in
const cutRow = (s, n) => `<div class="line"><button class="plain up" data-do="raise-shortcut" data-id="${esc(s.id)}" aria-label="Move ${esc(s.name)} up" ${n ? "" : "disabled"}>${icon("up")}</button><span><b>${esc(s.name)}</b><small>${esc([asksPrice(s) ? "Asks the price" : worthOf(s), ...aboutCut(s)].filter(Boolean).join(" · "))}</small></span>
  <span class="ways"><button class="link" data-do="edit-shortcut" data-id="${esc(s.id)}" aria-label="Edit ${esc(s.name)}">Edit</button><button class="link bad" data-do="drop-shortcut" data-id="${esc(s.id)}" aria-label="Remove ${esc(s.name)}">Remove</button></span></div>`;
const aboutCut = (s, grouped) => [!grouped && s.category, s.method, s.spot, s.label !== s.spot && s.label, s.meal].filter(Boolean);
const newCut = () => `<button class="link more" data-do="new-shortcut">${icon("add")}New shortcut</button>`;
function againPanel() {
  const mine = store.shortcuts.filter(canLog), common = commonEntries(), edit = state.editAgain && (mine.length || common.length || store.notAgain.length);
  const head = (name, more = "") => `<div class="head"><h2>${name}</h2>${more}</div>`, button = `<button class="link" data-do="edit-again">${edit ? "Done" : "Edit"}</button>`;
  const row = (name, worth, buttons) => `<div class="line"><span><b>${esc(name)}</b><small>${worth}</small></span>${buttons}</div>`;
  if (!edit) return `<section class="again">${mine.length ? `${head("Shortcuts", button)}<div class="pills">${mine.slice(0, 12).map(shortcutPill).join("")}</div>${mine.length > 12 && store.tracks !== "calories" ? `<button class="link more" data-do="page" data-value="shortcuts">See all ${mine.length}</button>` : ""}` :
    `${head("Log again", common.length || store.notAgain.length ? button : "")}${common.length ? `<div class="pills">${common.map(e => `<button class="${e.items.length ? "ate" : "bought"}" data-do="again" data-id="${esc(e.id)}"><span>${esc(titleOf(e))}</span><small>${worthOf(e)}</small></button>`).join("")}</div>` :
      `<p class="note">What you log most often shows up here, so you can log it again in one tap.</p>`}`}</section>`;
  return `<section class="again edits">${mine.length ? `${head("Shortcuts", button)}<div>${mine.map(cutRow).join("")}</div>` : ""}
    ${common.length ? `${head("Logged often", mine.length ? "" : button)}<div>${common.map(e => row(titleOf(e), worthOf(e), `<button class="link" data-do="make-shortcut" data-id="${esc(e.id)}" aria-label="Make ${esc(titleOf(e))} a shortcut">Make shortcut</button><button class="link bad" data-do="not-again" data-id="${esc(e.id)}" aria-label="Remove ${esc(titleOf(e))}">Remove</button>`)).join("")}</div>` : mine.length ? "" : head("Log again", button)}
    ${newCut()}
    <p class="note">${mine.length ? "Your shortcuts show here in place of what you log often. Your log isn't changed." : "Once you make a shortcut, your shortcuts show here instead. Your log isn't changed."}</p>
    ${store.notAgain.length ? `<button class="link more" data-do="again-back">Bring back what you removed</button>` : ""}</section>`;
}

function aiPage() {
  if (state.listening || state.busy) return voice();
  const today = between(dayStart()), eaten = foodsIn(today), kcal = sum(eaten, i => i.kcal), {goals} = store;
  const asks = ASKS[store.tracks][0];
  return `${updateLine()}<h1>${asks}</h1>${askCard()}
    ${store.tracks === "money" ? "" : `<section class="ate-today">${plate(eaten)}<div><b class="big" data-count="Calories">${fmt(kcal)}</b><p>kcal today</p>
      <small>${goals.kcal ? `${fmt(Math.abs(goals.kcal - kcal))} ${kcal > goals.kcal ? "over" : "left"}<br>` : ""}${fmt(sum(eaten, i => i.protein_g))} g protein</small></div></section>`}
    ${store.tracks === "calories" ? macroRow(eaten) : spentNote(today)}
    ${goals.kcal || goals.budget ? "" : `<button class="link start goals" data-do="page" data-value="settings" data-id="goals">Set goals</button>`}
    ${messLine()}${phone?.extras?.() || ""}
    ${againPanel()}
    ${composer(asks)}`;
}

// What was spent today, on a note that empties as the month's budget is used. The words are drawn twice, so they can be read on both halves.
function spentNote(today) {
  const month = sum(ownMoney(between(monthStart())), e => e.price), {budget} = store.goals, left = budget - month, su = onSU(today), paid = rupees(sum(ownMoney(today), e => e.price));
  const words = copy => `<div${copy ? ` aria-hidden="true"` : ""}><p>Spent today<b data-count="Spent${copy}">${paid}</b></p><p>${su ? `${rupees(su)} on ${feesName()}<br>` : ""}${budget ? `${rupees(Math.abs(left))} ${left < 0 ? "over" : "left"}` : rupees(month)}<br>in ${monthName()}</p></div>`;
  return `<section class="spent${budget && left < 0 ? " over" : ""}" style="--left:${budget ? Math.max(0, Math.min(100, 100 * left / budget)).toFixed(1) : 100}%">${words("")}${words(" copy")}</section>`;
}

// While it listens, and while it reads. The words are the biggest thing on the screen, and the two never look alike.
function voice() {
  return state.listening ? `<section class="voice listening"><h1 class="live${state.typed ? "" : " waits"}" aria-live="polite">${esc(state.typed) || "Speak now"}</h1>
      <div class="ring levels"><i></i><i></i><button class="go" data-do="mic">${icon("stop")}Done</button></div><p role="status">Listening</p></section>` :
    `<section class="voice reading"><h1 class="live">${esc(state.typed)}</h1>${plate([])}<p role="status">Reading<small>Finding foods and prices</small></p></section>`;
}

// Speak, type or scan, always under the thumb. What went wrong shows right above it.
function composer(asks) {
  const wrong = state.trouble, typing = state.typing || state.typed.trim();
  return `<div class="dock">${wrong ? `<div class="trouble ${wrong.kind}" role="alert"><b>${icon(wrong.kind)}</b><p>${esc(wrong.text)}${wrong.key ? ` <button class="link" data-do="page" data-value="settings" data-id="key">Add the key</button>` : wrong.kind === "blocked" && phone?.openSettings ?
      ` <button class="link" data-do="mic-settings">Open settings</button>` : ""}</p></div>` : ""}
    ${typing ? `<form class="composer${state.typed.trim() ? " has-text" : ""}" data-submit="read"><textarea name="typed" rows="1" enterkeyhint="send" placeholder="Type here" aria-label="${asks}">${esc(state.typed)}</textarea>
      <button type="button" class="round go" data-do="mic" aria-label="Speak">${icon("mic")}</button><button class="round send" aria-label="Read what I typed">${icon("send")}</button></form>` :
    `<div class="three"><button class="round" data-do="type" aria-label="Type">${icon("keys")}</button><button class="go speak" data-do="mic">${icon("mic")}Speak</button>
      <button class="round" data-do="page" data-value="scan" aria-label="Scan a packet, a bill or your plate">${icon("scan")}</button></div>`}</div>`;
}

const PER_GRAM = {protein_g: 4, carbs_g: 4, fat_g: 9};
function macroRow(eaten) {
  return `<dl class="trio">${[["Protein", "protein_g"], ["Carbs", "carbs_g"], ["Fat", "fat_g"]].map(([name, f]) => {
    const had = sum(eaten, i => i[f]), share = had ? macroShare(eaten, f) : "";
    return nutrientCell(name, f, had, share, parseInt(share) || 0.01);
  }).join("")}</dl>`;
}
function macroShare(items, name) {
  const all = sum(Object.keys(PER_GRAM), f => sum(items, i => i[f]) * PER_GRAM[f]);
  return all ? `${Math.round(100 * sum(items, i => i[name]) * PER_GRAM[name] / all)}% of calories` : "Nothing yet";
}

// Today first. Everything else is one tap away, behind the number that matters most.
function moneyPage() {
  const all = purchases(store.entries), own = ownMoney(store.entries), month = own.filter(e => e.at >= monthStart()), spent = sum(month, e => e.price), {budget} = store.goals;
  const todays = all.filter(e => e.at >= dayStart()), today = ownMoney(todays), paid = sum(today, e => e.price), su = onSU(todays), safe = shows("balance") && safeToSpend();
  const days = lastDays(list => sum(ownMoney(list), e => e.price)), inWeek = sum(days, d => d[1]), semester = semesters()[0][2];
  return `<section class="hero"><div><h1>Spent today</h1><p class="big" data-count="Spent today">${rupees(paid)}</p>
      <p class="note">${[safe ? safe.today > 0 ? `${rupees(Math.floor(safe.today))} more is safe today` : safe.each <= 0 ? `Nothing left until ${until(safe.until)}` : `${rupees(Math.ceil(-safe.today))} over today's share` : count(today.length, "purchase"), su && `${rupees(su)} on ${feesName()}`].filter(Boolean).join("<br>")}</p></div>
      <button class="sevendays" data-do="page" data-value="history" aria-label="Last 7 days, ${rupees(inWeek)}">${spark(days)}</button></section>
    ${store.shortcuts.some(canPay) ? `<div class="pills quick">${store.shortcuts.filter(canPay).slice(0, 4).map(shortcutPill).join("")}</div>` : ""}
    <section class="stack">
      ${slip("history", monthName(), leftOf(spent, budget, rupees, count(month.length, "purchase")), rupees(spent), budget && spent > budget ? "over" : "blue")}
      ${shows("balance") ? balanceTile() : ""}
      ${slip("su", `${feesName()} this semester`, "On your fees", rupees(semester), "lavender")}
      ${shows("people") ? peopleTile() : ""}</section>
    ${todays.length ? `<section class="panel"><div class="head"><h2>Today</h2><span>${todays.length > 3 ? `<button class="link" data-do="page" data-value="history">See all ${todays.length}</button>` : ""}</span></div>${todays.slice(0, 3).map(purchaseLine).join("")}</section>` : ""}
    <div class="tiles">
      ${shows("spots") ? spotsTile() : ""}
      ${budgetsTile(month)}
      ${recurringTile()}
      ${shows("savings") ? savingsTile() : ""}
      ${tile("shortcuts", "Shortcuts", String(store.shortcuts.length || ""))}
      ${tile("labels", "Labels", String(allLabels().length || ""))}
      ${tile("statement", "Statement", "PDF")}
      ${tile("history", "History", `${all.length > 999 ? "999+" : all.length || ""}`)}
    </div>
    <div class="dock"><button class="main" data-do="new" data-value="money">${icon("add")}Add purchase</button></div>`;
}

const purchaseLine = e => line(titleOf(e), [byOthers(e) && e.method, e.spot && e.spot !== titleOf(e) ? e.spot : e.category, labelNote(e), clock(e.at)].filter(Boolean).join(" · "), rupees(e.price), e.id);

function historyPage() {
  const all = purchases(store.entries), own = ownMoney(store.entries);
  return `${topBar("History")}
    ${panel("Last 7 days", "", week(entries => sum(ownMoney(entries), e => e.price), brief))}
    ${own.length ? monthsPanel(own) : ""}
    ${panel("Purchases", count(all.length, "purchase"), all.length ? byDay(all, state.shown, purchaseLine) +
      (all.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : "") : `<p class="note">Nothing bought yet. Say or type a purchase on the Add page, and it shows up here.</p>`)}`;
}

function shortcutsPage() {
  const all = store.shortcuts.filter(canLog), kinds = [...new Set(all.map(s => s.category))].sort((a, b) => all.filter(s => s.category === b).length - all.filter(s => s.category === a).length), grouped = kinds.length > 1;
  const card = s => `<button class="card" data-do="shortcut" data-id="${esc(s.id)}"><small>${esc(aboutCut(s, grouped).join(" · "))}</small><b>${esc(s.name)}</b><span>${asksPrice(s) ? "Asks the price" : worthOf(s) || rupees(0)}</span></button>`;
  return subPage("Shortcuts", all.length ? `<button class="link" data-do="edit-shortcuts">${state.editShortcuts ? "Done" : "Edit"}</button>` : "", `
    ${!all.length ? `<p class="note">Save something you eat or pay for often, then log it in one tap.</p>` : state.editShortcuts ? `<div class="edits">${all.map(cutRow).join("")}</div><p class="note">The first ones also show on the Add and Money pages.</p>` :
      grouped ? kinds.map(k => `<div class="kind"><h3><span>${esc(k)}</span></h3><div class="cards">${all.filter(s => s.category === k).map(card).join("")}</div></div>`).join("") : `<div class="cards">${all.map(card).join("")}</div>`}
    ${newCut()}`);
}

// A shortcut is made and changed on the check screen, since it holds the same things as an entry. from: a shortcut, or what a new one starts from
function openCut(from = {}) {
  const kind = from.kind || (store.tracks === "calories" ? "calories" : "money");
  startDraft({cut: from.id || "new", text: from.name || "", kind, price: from.price ?? null, category: from.category || "Food", method: from.method || null, spot: from.spot || null, label: from.label, meal: from.meal || "", back: state.page,
    items: kind === "money" ? [] : from.items?.length ? from.items.map((i, n, all) => itemAgain(i, false)) : [{...draftItem(), open: true, more: true}]});
}
const cutOf = e => ({name: titleOf(e).slice(0, 100), price: e.kind === "calories" ? null : e.price, category: e.category, method: e.method, spot: e.spot, label: e.label, ...(e.kind !== "money" && e.items.length && {kind: e.kind, items: e.items})});
function finishCut() {
  const d = state.draft, food = d.kind !== "money", paid = d.kind !== "calories", name = d.text.trim().slice(0, 100) || (food ? d.items.map(i => i.name).filter(Boolean).join(", ").slice(0, 100) : ""), missing = [...(name ? [] : ["a name"]), ...(food ? missingFood(d) : [])];
  if (missing.length) { buzz("wrong"); d.problem = `Before saving, add ${missing.join(", and ")}.`; return draw(); }
  const s = {id: d.cut === "new" ? newId() : d.cut, name, price: paid ? d.price : null, category: food ? "Food" : d.category, ...(paid && d.method && {method: d.method}), ...(d.spot && {spot: d.spot}), ...(paid && labelToSave(d)), ...(food && {kind: d.kind, items: itemsOf(d), ...(d.meal && {meal: d.meal})})};
  const at = store.shortcuts.findIndex(x => x.id === s.id);
  if (at < 0) store.shortcuts.push(s); else store.shortcuts[at] = s;
  inRank(); save(); closeDraft(); buzz("done");
  notice(`${at < 0 ? "Added" : "Saved"} ${name}`, null, true);
  draw();
}
// These two start from the entry as it was saved
const unsavedHere = () => draftNow(state.draft) !== state.draft.before && (buzz("wrong"), notice("Save your changes first."), true);
function logCut(s) {
  if (!s) return notice("That shortcut was removed.");
  const ate = Boolean(s.items?.length) && store.tracks !== "money", paid = s.price !== null && store.tracks !== "calories", meal = state.bowl || s.meal || usualMeal();
  if (asksPrice(s)) {  // everything but the price is filled in
    const last = store.entries.find(e => e.price && e.text === s.name);
    startDraft({asks: true, text: s.name, kind: ate ? "both" : "money", category: s.category, method: s.method || null, spot: s.spot || null, label: s.label, meal, items: ate ? s.items.map(i => itemAgain(i, false)) : [], back: state.page, suggested: last ? `It was ${rupees(last.price)} last time.` : null});
    return setTimeout(() => $('[name="price"]')?.focus(), 0);
  }
  const entry = {id: newId(), at: addTime(), text: s.name, kind: !ate ? "money" : paid ? "both" : "calories", price: paid ? s.price : null, category: s.category, ...(paid && s.method && {method: s.method}), ...(s.spot && {spot: s.spot}), ...(paid && labelToSave(s)), items: ate ? s.items.map(i => ({...i, meal})) : []};
  const before = limits(), kcal = sum(entry.items, i => i.kcal);
  saveEntry(entry); buzz("done"); const news = reached(before); notice(`Added ${[s.name, paid && rupees(s.price), kcal && `${fmt(kcal)} kcal`].filter(Boolean).join(", ")}${bySU(entry) ? suNow() : ""}${news ? `. ${news}` : ""}`, entry.id, true);
}
// A shortcut can be said or typed as well: "auto to college", or "auto to college 45" when the price is another one
function cutSaid(text) {
  const said = plain(text).replace(/\.+$/, ""), named = name => store.shortcuts.find(s => canLog(s) && plain(s.name) === name.trim()), price = said.match(/^(.+?)(?: for)?(?: rs\.?)? (\d+(?:\.\d+)?)(?: (?:rs|rupees|rupaye))?$/), other = price && named(price[1]);
  return named(said) || other && canPay(other) && +price[2] <= MOST && store.tracks !== "calories" && {...other, price: +price[2]};
}
const inRank = () => store.shortcuts.forEach((s, n) => { s.rank = n; });  // the order is kept on every device

const inCategory = (entries, category) => sum(entries.filter(e => e.category === category), e => e.price);
const payments = () => [["", "Not set"], ...METHODS.map(m => [m, m])];
const categories = () => Object.keys(CATEGORIES).map(c => [c, c]);

function budgetsPage() {
  const month = ownMoney(between(monthStart())), set = Object.entries(store.budgets), total = sum(set, b => b[1]), {budget} = store.goals, spent = sum(month, e => e.price);
  if (state.editBudgets) return subPage("Budgets", "", `<form class="grid" data-submit="budgets"><p class="note wide">What you want to spend at most in a month. Leave a category empty for no limit.</p>
      ${Object.keys(CATEGORIES).map(c => field(`${c} (₹)`, c, store.budgets[c])).join("")}
      <button class="main go wide">Save budgets</button><button type="button" class="wide" data-do="budgets">Cancel</button></form>`);
  return subPage("Budgets", set.length ? `<button class="link" data-do="budgets">Edit</button>` : "", `
    ${budget ? strip([cell(`All of ${monthName()}`, rupees(spent), leftOf(spent, budget, rupees), spent, budget)]) : ""}
    ${!set.length ? `<p class="note">Set a monthly limit for each category, and see what's left of it here.</p><button class="main wide" data-do="budgets">Set budgets</button>` :
    bars(set.map(([name, most]) => { const paid = inCategory(month, name); return [name, rupees(paid), paid / most, leftOf(paid, most, rupees), paid > most, {category: name, month: 0}]; }))}
    ${budget && total > budget ? `<p class="note">These add up to ${rupees(total)}, more than your monthly budget of ${rupees(budget)}.</p>` : ""}`);
}
function budgetsTile(month) {
  const set = Object.entries(store.budgets).map(([name, most]) => [name, most - inCategory(month, name), most]).sort((a, b) => a[1] / a[2] - b[1] / b[2]), over = set.filter(b => b[1] < 0).length;
  return tile("budgets", "Budgets", !set.length ? "" : over ? `${over} over` : "On track");
}

// "₹320 less", or "The same"
function change(now, before) {
  const by = Math.round((now - before) * 100) / 100;
  return by ? `${rupees(Math.abs(by))} ${by > 0 ? "more" : "less"}` : "The same";
}

// Six months side by side, to pick one. first: when the log starts. valueOf: a month's number
function monthPick(at, first, valueOf, show, unit = "", label = show) {
  const last = -6 * Math.floor(-at / 6), months = [...Array(6)].map((_, n) => [last - 5 + n, valueOf(last - 5 + n)]), most = Math.max(...months.map(m => m[1]), 1);
  return `<div class="days month"><button data-do="month" data-value="${at - 1}" aria-label="Month before" ${monthStart(at) <= first ? "disabled" : ""}>${icon("left")}</button>
      <p role="status">${monthName(at)} ${new Date(monthStart(at)).getFullYear()}<b data-count="month">${unit ? show(valueOf(at)) : rupees(valueOf(at))}</b>${unit}</p>
      <button data-do="month" data-value="${at + 1}" aria-label="Month after" ${at >= 0 ? "disabled" : ""}>${icon("right")}</button></div>
    <ol class="week months">${months.map(([n, value]) => `<li class="${n === at ? "lit" : ""}"><button data-do="month" data-value="${n}" aria-pressed="${n === at}" aria-label="${monthName(n)}, ${label(value)}"><i><u style="height:${100 * value / most}%"></u></i>
      <b>${show(value)}</b>${new Date(monthStart(n)).toLocaleDateString("en-IN", {month: "short"})}</button></li>`).join("")}</ol>`;
}

// Where a month's money went, next to the month before it
function monthsPanel(all) {
  const at = state.month, inMonth = n => all.filter(e => e.at >= monthStart(n) && e.at < monthStart(n + 1)), paid = list => sum(list, e => e.price);
  const entries = between(monthStart(at), monthStart(at + 1)), su = onSU(entries), parents = sum(purchases(entries).filter(e => e.method === "Parents"), e => e.price), now = inMonth(at), whole = inMonth(at - 1);
  // This month isn't over, so it's compared with the same days of the month before
  const before = at ? whole : whole.filter(e => e.at < monthStart(-1) + Date.now() - monthStart());
  const rows = Object.keys(CATEGORIES).map(c => [c, inCategory(now, c), inCategory(before, c)]).filter(r => r[1] || r[2]).sort((a, b) => b[1] - a[1]);
  const than = paid(now) === paid(before) ? "as" : "than";
  return panel("By month", "", `${monthPick(at, all.at(-1).at, n => paid(inMonth(n)), brief, "", rupees)}
    ${whole.length ? `<p>${change(paid(now), paid(before))} ${than} ${at ? `in ${monthName(at - 1)}` : `at this point in ${monthName(-1)}`}.</p>` : ""}
    ${rows.length ? bars(rows.map(([name, value, old]) => [name, rupees(value), value / (rows[0][1] || 1), whole.length ? change(value, old) : "", false, {category: name, month: at}])) : `<p class="note">Nothing bought in ${monthName(at)}.</p>`}
    ${now.some(e => e.method) ? `<p class="note">${[...METHODS.map(m => [m, paid(now.filter(e => e.method === m))]), ["Not set", paid(now.filter(e => !e.method))]].filter(m => m[1]).map(([m, n]) => `${m} ${rupees(n)}`).join(" · ")}</p>` : ""}
    ${su ? `<p class="note">${rupees(su)} more went on ${feesName()}.</p>` : ""}
    ${parents ? `<p class="note">Your parents paid ${rupees(parents)} more.</p>` : ""}
    ${now.length || su ? `<button class="link start" data-do="search" data-value="${monthName(at)} ${new Date(monthStart(at)).getFullYear()}">See every entry from ${monthName(at)}</button>` : ""}`);
}

// ---- Everything behind one bar: a category, label, eatery or month ----

// state.list: {category, label, place, method, meal, and month, or from, to and says}. measure: what is added up, money if there's none. With a month, state.month is the one shown.
const inFood = l => Boolean(l?.measure && l.measure !== "spent");
const inList = (l, from = 0, to = Infinity) => between(from, to).filter(e => (inFood(l) ? e.items.length : e.kind !== "calories" && e.price !== null) && (!l.category || e.category === l.category) && (!l.place || e.spot === l.place || labelOf(e) === l.place) &&
  (!l.label || labelOf(e) === l.label) && (!l.method || (e.method || "Not set") === l.method) && (!l.meal || (inFood(l) ? e.items.some(i => i.meal === l.meal) : e.items[0]?.meal === l.meal)));
function listPage() {
  const l = state.list, food = inFood(l), at = state.month, monthly = l.month !== undefined, [from, to] = monthly ? [monthStart(at), monthStart(at + 1)] : [l.from, l.to], entries = inList(l, from, to);
  const worth = list => !food ? sum(l.method ? list : ownMoney(list), e => e.price) : l.measure === "times" ? list.length : sum(foodsIn(list).filter(i => !l.meal || i.meal === l.meal), i => nutrientOf(i, l.measure));
  const unit = !food ? "" : l.measure === "times" ? "times" : l.measure === "kcal" ? "kcal" : MEASURED[l.measure](0).replace("0 ", ""), show = n => food ? fmt(Math.round(n)) : brief(n), whole = n => food ? `${fmt(Math.round(n))} ${unit}` : rupees(n), inMonth = n => inList(l, monthStart(n), monthStart(n + 1));
  const months = monthly && inMonth(at - 1), before = monthly && (at ? months : months.filter(e => e.at < monthStart(-1) + Date.now() - monthStart())), now = worth(entries), was = monthly && worth(before), by = Math.round((now - was) * 100) / 100, limit = monthly && !at && !food && l.category && !l.label && !l.place && !l.method && store.budgets[l.category];
  const others = food || l.method ? [] : PAID_OTHERWISE.map(([method, says]) => [sum(entries.filter(e => e.method === method), e => e.price), says]).filter(o => o[0]), name = [l.label, l.place, l.category, l.method, l.meal].filter(Boolean).join(", ") || (food ? "Food" : "All expenses");
  return `<section class="panel">${backBar(name)}
    ${monthly ? `${monthPick(at, inList(l).at(-1)?.at ?? Date.now(), n => worth(inMonth(n)), show, unit, whole)}
      ${limit ? `<p>${rupees(Math.round(Math.abs(limit - now) * 100) / 100)} ${now > limit ? "over" : "left of"} your ${rupees(limit)} budget.</p>` : ""}
      ${months.length ? `<p class="note">${by ? `${whole(Math.abs(by))} ${by > 0 ? "more" : "less"} than` : "The same as"} ${at ? `in ${monthName(at - 1)}` : `at this point in ${monthName(-1)}`}.</p>` : ""}` :
      strip([cell(first(l.says), whole(now), count(entries.length, food ? "entry" : "purchase").replace("entrys", "entries"))])}
    ${others.length ? `<p class="note">${others.map(([n, says]) => `${rupees(n)} more ${says}.`).join(" ")}</p>` : ""}</section>
    ${panel(food ? "Entries" : "Expenses", entries.length ? count(entries.length, food ? "entry" : "purchase").replace("entrys", "entries") : "", entries.length ? (food ? byDay(entries, state.shown, e => line(titleOf(e), [e.spot !== titleOf(e) && e.spot, e.items[0].meal, clock(e.at)].filter(Boolean).join(" · "), whole(worth([e])), e.id), list => whole(worth(list))) : byDay(entries, state.shown, purchaseLine)) + (entries.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : "") :
      `<p class="note">${food ? "Nothing logged" : "Nothing bought"} ${monthly ? `in ${monthName(at)}` : l.says.replace(/^[TY]/, c => c.toLowerCase())}.</p>`)}`;
}

const perMonth = () => Math.round(sum(store.recurring, r => r.price * (EVERY[r.every].days ? 365 / 12 / EVERY[r.every].days : 1 / EVERY[r.every].months)));
const nextDue = r => new Date(dueAt(r)).toLocaleDateString("en-IN", {day: "numeric", month: "short"});
const recurringTile = () => tile("recurring", "Recurring", store.recurring.length ? rupees(perMonth()) : "");

function recurringPage() {
  const form = r => `<form class="grid edit" data-submit="recurring" data-id="${esc(r.id || "")}"><label class="wide">Name<input name="name" required maxlength="100" value="${esc(r.name || "")}"></label>
      ${field("Price (₹)", "price", r.price, "required")}${select("Category", "category", categories(), r.category || "Bills")}
      ${select("Repeats", "every", Object.entries(EVERY).map(([id, e]) => [id, e.name]), r.every || "month")}
      <label>Next payment<input type="date" name="next" required min="${isoDay(Date.now())}" value="${isoDay(r.id ? dueAt(r) : Date.now())}"></label>
      <button class="main go wide">Save</button><button type="button" ${r.id ? "" : `class="wide"`} data-do="recur">Cancel</button>${r.id ? `<button type="button" class="danger" data-do="drop-recurring" data-id="${esc(r.id)}">Remove</button>` : ""}</form>`;
  return subPage("Recurring payments", "", `${store.recurring.length ? `<p class="note">About ${rupees(perMonth())} a month</p>` : ""}${store.recurring.length ? "" : `<p class="note">Rent, recharges and subscriptions are logged on their date by themselves.</p>`}
    ${[...store.recurring].sort((a, b) => dueAt(a) - dueAt(b)).map(r => state.recur === r.id ? form(r) :
      line(r.name, `${EVERY[r.every].name}, next ${nextDue(r)}`, rupees(r.price), r.id, "recur")).join("")}
    ${state.recur === "new" ? form({}) : `<button class="link more" data-do="recur" data-id="new">${icon("add")}Add a recurring payment</button>`}`);
}

function searchPage() {
  return `<section class="panel">${backBar("Search")}<input type="search" name="query" value="${esc(state.query)}" autocomplete="off" enterkeyhint="search" aria-label="Search your entries, or ask a question" placeholder="Search, or ask a question"></section>
    <section class="panel found" aria-live="polite">${found()}</section>`;
}

// Before anything is typed: the months, places and categories that are in the log most
function ideas() {
  const most = name => { const all = {}; for (const e of store.entries) { const key = name(e); if (key) all[key] = (all[key] || 0) + 1; } return Object.entries(all).sort((a, b) => b[1] - a[1]).map(a => a[0]); };
  const money = store.tracks !== "calories", words = [monthName(), ...(store.entries.some(e => e.at < monthStart()) ? [monthName(-1)] : []),
    ...(money ? [...allLabels().filter(l => l.entries.some(e => e.label)).slice(0, 2).map(l => l.name), ...most(e => e.spot).slice(0, 3), ...most(e => e.kind !== "calories" && e.category).slice(0, 3)] : []), ...(store.tracks === "money" ? [] : most(e => e.items[0]?.meal).slice(0, 2))];
  const chipsOf = all => `<div class="chips">${all.map(w => `<button data-do="search" data-value="${esc(w)}">${esc(w)}</button>`).join("")}</div>`;
  return store.entries.length ? `<h2>Ask your log</h2>${chipsOf(questions())}<h2>Or find an entry</h2>${chipsOf([...new Set(words)])}` : `<p class="note">Nothing logged yet. Your entries can be found here later.</p>`;
}

function found() {
  if (!state.query.trim()) return ideas();
  const question = readQuestion(state.query), list = findEntries(state.query);
  if (question && !(question.plain && list.length)) return replyCard(answerTo(question));
  const paid = sum(purchases(list), e => e.price), kcal = sum(list, kcalOf);
  if (!list.length && isQuestion(state.query) && geminiKey()) return `<button class="main wide" data-do="ask">Ask Gemini this</button>`;
  if (!list.length) return `<p class="note">${isQuestion(state.query) ? "I can't work that one out. Try one like: how much did I spend on food this month?" : `Nothing found for “${esc(state.query.trim())}”.`}</p>`;
  const money = store.tracks !== "calories", food = store.tracks !== "money";
  return `<p class="note">${[`${list.length} ${list.length === 1 ? "entry" : "entries"}`, money && paid && rupees(paid), food && kcal && `${fmt(kcal)} kcal`].filter(Boolean).join(" · ")}</p>
    ${byDay(list, state.shown, entryRow)}
    ${list.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : ""}`;
}

// An entry in a list that has both food and money in it
const kcalOf = e => sum(e.items, i => i.kcal);
function entryRow(e) {
  const cost = store.tracks !== "calories" && e.kind !== "calories" && e.price !== null ? rupees(e.price) : "", energy = store.tracks !== "money" && kcalOf(e) ? `${fmt(kcalOf(e))} kcal` : "";
  return line(titleOf(e), [e.kind !== "calories" && byOthers(e) && e.method, e.spot !== titleOf(e) && e.spot, e.items[0]?.meal || (!e.spot || e.spot === titleOf(e)) && e.category, store.tracks !== "calories" && labelNote(e), clock(e.at), cost && energy].filter(Boolean).join(" · "), cost || energy, e.id);
}

function foodPage() {
  const today = dayStart(), day = state.day ?? today, entries = between(day, dayStart(day, 1)).filter(e => e.items.length), eaten = foodsIn(entries), now = day === today;
  const kcal = sum(eaten, i => i.kcal), goal = store.goals.kcal, unknown = eaten.filter(i => i.kcal === null).length, mine = store.foods.filter(f => !f.scanned);
  const days = lastDays(list => sum(foodsIn(list), i => i.kcal)).filter(d => d[1]), rows = MEALS.map(meal => [meal, [...entries].reverse().flatMap(e => e.items.filter(i => i.meal === meal).map(i => [e, i]))]);
  // What can be logged in one tap: today's mess meals, and what was eaten yesterday
  const offers = now ? rows.filter(r => !r[1].length).map(([meal]) => messAt(meal) ? ["mess-meal", meal, `Mess ${meal.toLowerCase()}`] : mealsOn(dayStart(today, -1), meal).length ? ["copy-meal", meal, `${meal}, same as yesterday`] : null).filter(Boolean) : [];
  return `<div class="title"><h1>${now ? "Eaten today" : "Eaten"}</h1><div class="day"><button class="plain" data-do="day" data-value="-1" aria-label="Day before">${icon("left")}</button>
      <label><span>${dayName(day)}</span><input type="date" name="day" aria-label="Day" value="${logDay(day)}" max="${logDay(today)}"></label>
      <button class="plain" data-do="day" data-value="1" aria-label="Day after" ${now ? "disabled" : ""}>${icon("right")}</button></div></div>
    <section class="hero">${plate(eaten, `<b class="big" data-count="Calories">${fmt(kcal)}</b><small class="${goal && kcal > goal ? "bad" : ""}">${goal ? `${fmt(Math.abs(goal - kcal))} ${kcal > goal ? "over" : "left"}` : "kcal"}</small>`, true)}
      ${macroRow(eaten)}${moreRow(eaten)}
      ${unknown ? `<p class="note">${count(unknown, "food")} ${unknown === 1 ? "has" : "have"} no calories yet, so the real total is higher.</p>` : ""}</section>
    ${offers.length || mine.length && now ? `<div class="pills quick">${offers.map(([act, meal, text]) => `<button class="ate" data-do="${act}" data-id="${dayStart(today, -1)}" data-value="${meal}"><span>${text}</span></button>`).join("")}${mine.slice(0, 4).map(f => `<button class="ate" data-do="log-food" data-id="${esc(f.id)}"><span>${esc(f.name)}</span><small>${fmt(f.kcal)}</small></button>`).join("")}</div>` : ""}
    ${eaten.length ? `<div class="meals">${rows.filter(r => r[1].length).map(([meal, list]) => `<section class="panel"><h3><button class="link" data-do="open-meal" data-value="${meal}" aria-label="Open ${meal.toLowerCase()}">${meal}${icon("right")}</button>${now ? "" : `<button class="link" data-do="copy-meal" data-id="${day}" data-value="${meal}">Log it today</button>`}${fmt(sum(list, r => r[1].kcal))} kcal</h3>${list.map(([e, i]) =>
      line(i.name, `${amountAndWeight(i)} · ${clock(e.at)}`, i.kcal === null ? "no calories" : fmt(i.kcal), e.id)).join("")}</section>`).join("")}</div>` : now ? "" : `<p class="note">Nothing logged on this day.</p>`}
    ${shows("water") ? waterPanel(day) : ""}
    <div class="tiles">
      ${tile("week", "History", days.length ? `${fmt(sum(days, d => d[1]) / days.length)} a day` : "")}
      ${tile("foods", "Your foods", String(mine.length || ""))}
      ${shows("mess") ? messTile() : ""}
      ${shows("weight") ? weightTile() : ""}
      ${healthOn() ? activityTile() : ""}
    </div>
    <div class="dock"><button class="main" data-do="new" data-value="calories">${icon("add")}Add food</button></div>`;
}

function weekPage() {
  const value = proteinForMoney(between(dayStart(Date.now(), -29)));
  return `${topBar("Food history")}${panel("Last 7 days", "kcal", week(list => sum(foodsIn(list), i => i.kcal), n => fmt(n)))}
    ${store.entries.some(e => e.items.length) ? foodMonths() : ""}
    ${value && store.tracks === "both" ? panel("Protein for your money", "Last 30 days", `<p>₹10 spent on food got you <b>${value.each.toFixed(1)} g of protein</b>.</p>
      ${bars(value.best.map(([name, each]) => [name, `${each.toFixed(1)} g per ₹10`, each / (value.best[0][1] || 1)]))}`) : ""}`;
}

function keyForm() {
  const key = geminiKey(), {note, all} = geminiState();
  return `${!key || !note ? "" : all ? `<div class="trouble offline limit" role="status"><b>${icon("offline")}</b><p>${esc(note)}</p></div><div class="buttons"><button data-do="try-gemini">Try Gemini again now</button></div>` : `<p class="limit">${esc(note)}</p>`}
      <p class="note">${phone?.web ? "With a free key from Google, easyTrack hears what you say, reads photos, answers questions, and understands longer sentences. Simple entries are read in your browser, without using up your limit." : "With a free key from Google, the app understands longer and messier sentences. Simple entries are read on your phone, without using up your limit."}</p>
      <ol class="steps"><li>Open <a href="https://aistudio.google.com/apikey">aistudio.google.com/apikey</a> and sign in.</li>
      <li>Tap <b>Create API key</b> and copy it. Don't turn on billing, so it stays free.</li><li>Paste it here.</li></ol>
      <form class="grid" data-submit="key"><label class="wide">Key<input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"
        placeholder="${key ? "Saved. Paste a new one to replace it." : "Paste your key"}"></label><button class="main go">Save and test</button>
        ${key ? `<button type="button" class="quiet" data-do="drop-key">Remove key</button>` : ""}</form>
      <p class="note">The key stays ${phone?.web ? "in this browser" : "on this phone"}. On the free plan, Google may use ${phone?.web ? "your voice, entries and photos" : "your entries and photos"} to improve its products, so leave private details out.</p>`;
}

function settingsPage() {
  const key = geminiKey(), {goals, tracks} = store, shown = Object.entries(EXTRAS).filter(([id]) => tracks !== (["water", "weight", "mess", "fibre"].includes(id) ? "money" : "calories"));
  return `${backBar("Settings")}<div class="settings">
    ${cloudLine()}
    ${setting("goals", "Goals", [tracks !== "money" && goals.kcal && `${fmt(goals.kcal)} kcal`, tracks !== "calories" && goals.budget && rupees(goals.budget)].filter(Boolean).join(", ") || "Not set", goalsPanel())}
    ${setting("tracks", "What to track", {both: "Food and money", calories: "Only calories", money: "Only money"}[tracks], chips("What to track", Object.entries(KINDS), tracks, "tracks"))}
    ${setting("show", "What to show", `${shown.filter(([id]) => shows(id)).length} of ${shown.length}`, `<div class="chips" role="group" aria-label="What to show">${shown.map(([id, name]) =>
      `<button data-do="show" data-value="${id}" aria-pressed="${shows(id)}">${name}</button>`).join("")}</div>`)}
    ${tracks === "calories" ? "" : categoriesPanel()}
    ${setting("data", "Backup and data", !phone?.chooseBackup ? "" : backupState().failed ? "Backup failed" : backupState().on ? "Backup on" : "Backup off", `<p class="note">${count(store.entries.length, "entry").replace("entrys", "entries")} ${phone?.web ? "in this browser" : "on this phone"}</p>${backupPanel()}`)}
    ${tracks === "money" ? "" : healthPanel()}
    ${lockPanel()}
    ${phone?.voiceLine?.() || ""}
    ${setting("key", "Gemini key", key ? geminiState().now : "Not added", keyForm())}
    ${versionLine()}</div>
    <p class="note">Barcodes are looked up in Open Food Facts and read with ZXing (Apache 2.0). Statements are read on this device with PDF.js (Apache 2.0). Nutrition values are estimates. Food data: Katori and Indian Packaged Foods (both CC BY 4.0), INDB, USDA, IFCT 2017 and Open Food Facts (ODbL). Type: Anek Latin (OFL 1.1).</p>`;
}

// One line of Settings. A tap opens it in place, and it says what it's set to while it's closed.
const setting = (id, name, now, body) => { const open = state.open.includes(id); return `<section class="panel setting${open ? " open" : ""}"><h2><button class="line" data-do="setting" data-value="${id}" aria-expanded="${open}"><span>${esc(name)}</span><small>${esc(now)}</small>${icon(open ? "up" : "down")}</button></h2>
    ${open ? `<div class="inside">${body}</div>` : ""}</section>`; };

// ---- The entry being checked, whether it's new, a repeat or an old one ----

// What's added from a meal's page is for that meal, on the day it shows
const addPage = () => state.bowl ? "meal" : "ai";
const addDay = (ago = 0) => state.bowl && state.day && !ago ? state.day : dayStart(Date.now(), -ago);
const addTime = ago => addDay(ago) + (Date.now() - dayStart());

function startDraft(from) {
  if (state.left) { state.left = null; notice(""); }  // the offer to put the last one back would cover this one
  state.draft = {id: null, text: "", kind: store.tracks, price: null, suggested: null, meal: state.bowl || usualMeal(), at: addTime(), category: "Food", method: store.method, items: [], ...from};
  state.draft.before = draftNow(state.draft);
  state.draft.fresh = !state.draft.said && !from.about && !from.scanned;  // opened by hand, so there's nothing to lose until it's filled in
  state.listening = false;
  window.scrollTo(0, 0);
}

function draftItem(from = {}) {
  const match = from.food || null, before = match && !from.quantity ? lastAmount(match.name) : null;
  const item = {said: from.name || "", brand: from.brand || "", food: match, name: match?.name || from.name || "", options: from.options || [],
    quantity: from.quantity || before?.quantity || 1, unit: from.quantity ? from.unit : before?.unit || (match && !isPackaged(match) ? servedAs(match) : from.unit || unitsFor(match)[0]),
    guessed: !from.quantity && !before && Boolean(from.name), lastTime: Boolean(before), typical: false, own: false,
    none: Boolean(from.none), open: Boolean(from.name) && !match && !from.options?.length && !from.none, more: Boolean(from.name) && !match && !from.options?.length, search: ""};
  if (match && ["piece", "serving"].includes(item.unit) && !unitsFor(match).includes(item.unit)) item.unit = servedAs(match, true);  // "1 bread omelette" is a plate of it
  weigh(item);
  return item;
}

function weigh(item) {  // the food, quantity or unit changed: work out the weight, then the nutrition
  const [each, sure] = unitWeight(item.food, item.unit);
  const before = item.grams;
  item.grams = item.quantity ? round1(item.quantity * each) : null;
  item.typical = !sure;
  nourish(item, before);
}

function nourish(item, before) {
  if (!item.own) Object.assign(item, nutrition(item.food, item.grams));
  else if (before && item.grams) for (const f of SAVED) if (item[f] != null) item[f] = round1(item[f] * item.grams / before);
}

function suggestPrice() {
  const d = state.draft;
  if (d.cut || d.asks || d.kind === "calories" || !d.items.length || d.price !== null && !d.suggested) return;
  const listed = d.spot ? menuPrice(d.spot, d.items) : null;
  if (listed !== null) { d.price = listed; d.suggested = `From ${d.spot.replace(/'s$/, "")}'s menu. Change it if you paid something else.`; return; }
  const last = lastPrice(d.items);
  const packs = d.items.map(i => packPrice(i.food, i.quantity, i.unit));
  d.price = last ?? (packs.includes(null) ? null : sum(packs, p => p));
  d.suggested = d.price === null ? null : last !== null ? "This is what you paid last time. Change it if it was different." :
    "This is the usual pack price. Change it if you paid something else.";
}

function openEntry(entry, again) {
  const meal = entry.items[0]?.meal || usualMeal(new Date(entry.at).getHours());
  const shares = again ? [] : store.moves.filter(m => m.from === entry.id), split = shares.length ? splitAgain(entry, shares) : null;
  startDraft({id: again ? null : entry.id, text: entry.text, kind: again && store.tracks !== "both" ? store.tracks : entry.kind, price: entry.price, ...split, unequal: Boolean(shares.length && !split),
    category: entry.category, method: entry.method || null, at: again ? addTime() : entry.at, meal: again ? state.bowl || usualMeal() : meal, back: state.page,
    spot: entry.spot || null, ...(!again && {ref: entry.ref, payee: entry.payee, label: entry.label}), items: entry.items.map((i, n, all) => itemAgain(i, all.length === 1))});
}

// A food from the log, back on the check screen
function itemAgain(i, open) {
  const food = foodNamed(i.name, i.source);
  return {said: i.name, brand: "", food, options: food ? [food] : [], guessed: false, lastTime: false, typical: i.estimated, none: !food && i.kcal === null, open, more: false, search: "",
    ...nutrition(food, i.grams), ...i, own: !food && i.kcal !== null || Boolean(i.edited)};
}

function itemPanel(item, n) {
  const units = [...new Set([...unitsFor(item.food), item.unit])], versions = versionsOf(item.food);
  const macros = [["protein_g", "protein"], ["carbs_g", "carbs"], ["fat_g", "fat"], ...(shows("fibre") ? [["fibre_g", "fibre"], ["sugar_g", "sugar"]] : [])].filter(([f]) => item[f] != null).map(([f, name]) => `${fmt(item[f], 1)} g ${name}`);
  const heading = item.said || item.name || "New food", known = item.food || item.kcal !== null;
  const made = Object.keys(versions).find(k => versions[k] === item.food);
  const about = item.quantity && known ? [amountAndWeight({...item, estimated: item.typical, grams: item.food?.noWeight ? null : item.grams}).replace(" · ", ", "), made && !item.food.size ? {Home: "home-made"}[made] || made.toLowerCase() : "",
    item.lastTime ? "like last time" : ""].filter(Boolean).join(", ") : item.none ? "No calorie estimate" : item.said ? "Not in the food list" : "Search for a food";
  const name = heading[0].toUpperCase() + heading.slice(1), few = item.unit === "gram" ? item.quantity <= 10 : item.quantity <= 0.5;
  return `<section class="item${item.open ? " open" : ""}" data-item="${n}"><div class="food"><span class="kcal${item.kcal === null ? " none" : ""}"><b>${item.kcal === null ? "?" : fmt(item.kcal)}</b>kcal</span>
      <button class="line" data-do="toggle" aria-expanded="${item.open}"><span><b>${esc(name)}</b><small>${esc(about)}${known && (item.guessed || item.typical) ? ' <span class="badge">Estimate</span>' : ""} ${icon(item.open ? "up" : "down")}</small>
        ${item.food && item.name.toLowerCase() !== item.said.toLowerCase() ? `<small>Counted as ${esc(item.name)}</small>` : ""}</span></button>
      ${item.quantity && known ? `<div class="steps-of"><button class="round" data-do="step" data-value="-1" aria-label="Less ${esc(name)}" ${few ? "disabled" : ""}>${icon("minus")}</button><b role="status">${item.unit === "gram" ? `${fmt(item.quantity)} g` : fmt(item.quantity, 2)}</b><button class="round" data-do="step" data-value="1" aria-label="More ${esc(name)}">${icon("add")}</button></div>` : ""}</div>
    ${!item.food && item.options.length ? `<p class="ask">Which is closest?</p><div class="chips">${item.options.slice(0, 4).map((f, i) =>
      `<button data-do="closest" data-value="${i}">${esc(f.name)}</button>`).join("")}<button data-do="closest" data-value="none">None of these</button></div>` :
      !known && item.said ? `<p class="note">${item.none ? "Left empty, since an estimate would be a guess. Tap the food to add its calories." : "Search for a similar food, or enter the calories yourself."}</p>` : ""}
    ${item.guessed ? `<p class="ask">How much? I assumed ${amount(1, item.unit)}.</p>${chips("How much", QUICK.map(([l, q]) => [String(q), l]), String(item.quantity), "quick")}` : ""}
    ${item.open ? `<div class="edit${state.opened === n ? " unfold" : ""}">${macros.length ? `<p class="note">${macros.join(", ")}</p>` : ""}
    <div class="grid">${field("Amount", "quantity", item.quantity)}${select("Unit", "unit", units.map(u => {
      const [grams, sure] = unitWeight(item.food, u);
      return [u, item.food?.noWeight ? u : u === "gram" ? "g" : `${u}, ${sure ? "" : "~"}${fmt(grams)} g`];
    }), item.unit)}</div>
    ${made ? chips(item.food.size ? "Which pack" : "How it was made", Object.keys(versions).map(k => [k, k]), made, "version") : ""}
    <details ${item.more ? "open" : ""}><summary>${known ? "Change the food or its nutrition" : "Find the food"}</summary>
      <label>${item.food ? "Change the food" : "Food"}<input name="search" type="search" autocomplete="off" value="${esc(item.search)}" placeholder="Search, or type a name"></label>
      <div class="results">${results(item)}</div>
      <div class="grid">${field("Weight (g)", "grams", item.food?.noWeight ? null : item.grams)}${[["Calories (kcal)", "kcal"], ["Protein (g)", "protein_g"], ["Carbs (g)", "carbs_g"], ["Fat (g)", "fat_g"], ...(shows("fibre") ? [["Fibre (g)", "fibre_g"], ["Sugar (g)", "sugar_g"]] : [])]
        .map(([label, f]) => field(label, f, item[f], 'placeholder="Not known"')).join("")}</div>
      <p class="note">${item.own ? "Using your numbers." : item.food ? item.food.own && item.food.source === "Your foods" ? "One of your own foods." : `Estimate from ${esc(item.food.source)}, ${esc(item.food.confidence)} confidence.` : ""}</p>
      ${item.food && !item.own && item.kcal !== null ? label(item) : ""}</details>
    <button class="link bad" data-do="drop">Remove this food</button></div>` : ""}</section>`;
}

const results = item => !item.search.trim() ? "" : searchFoods(item.search).map(f => `<button data-do="pick" data-value="${FOODS.indexOf(f)}"><b>${esc(f.name)}</b>
  <small>${f.kcal === null ? "" : `${fmt(f.kcal)} kcal per 100 g · `}${esc(f.source)}</small></button>`).join("") +
  `<button data-do="own-name"><b>Use “${esc(item.search.trim())}”</b><small>and enter the calories yourself</small></button>`;

const label = item => `<table class="label"><caption>Nutrition for ${esc(amount(item.quantity || 0, item.unit))}</caption>
  <tr><th>Energy</th><td>${fmt(item.kcal)} kcal</td></tr>${LABEL_ROWS.filter(r => item[r[1]] != null).map(([name, f, unit, sub]) =>
  `<tr class="${sub ? "sub" : ""}"><th>${name}</th><td>${fmt(item[f], unit === "g" ? 1 : 0)} ${unit}</td></tr>`).join("")}</table>`;

// Only foods with calories can become a food of their own
const countable = d => d.items.length > 0 && d.items.every(i => i.kcal !== null);

function draftPage() {
  const d = state.draft, money = d.kind === "money", kcal = sum(d.items, i => i.kcal);
  const places = shows("spots") && store.spots.length && store.tracks !== "calories", mine = store.moves.some(m => m.from && m.from === d.id);
  const cut = Boolean(d.cut);
  return `<div class="title"><h1>${cut ? d.cut === "new" ? "New shortcut" : "Edit shortcut" : d.id ? "Edit entry" : d.text ? "Check your entry" : money ? "Add purchase" : "Add food"}</h1>${d.said ? `<button class="link" data-do="edit-text">Edit text</button>` : ""}</div>
    ${d.warning ? `<div class="trouble offline" role="alert"><b>${icon("offline")}</b><p>${esc(d.warning)}</p></div>` : ""}
    ${d.about ? `<p class="note">${esc(d.about)}</p>` : ""}
    ${d.menu ? `<div class="ate-menu"><p class="ask">Tap what you skipped</p><div class="chips" role="group" aria-label="What you had">${d.menu.map((i, n) => `<button data-do="ate" data-value="${n}" aria-pressed="${d.items.includes(i)}">${esc(i.said)}</button>`).join("")}</div></div>` : ""}
    ${money || cut ? `<div class="grid"><label class="wide">${cut ? "Name" : "What was it for?"}<input name="text" maxlength="${cut ? 100 : 300}" value="${esc(d.text)}" ${cut ? `placeholder="${money ? "Auto to college" : "My usual breakfast"}"` : ""}></label></div>` : ""}
    ${money ? "" : `<div class="items">${d.items.map(itemPanel).join("")}<div class="adds"><button class="link more" data-do="add-food">${icon("add")}Add another food</button>
        ${d.items.length > 1 ? `<p><b data-sum>${d.items.every(i => i.kcal === null) ? "?" : fmt(kcal)}</b> kcal</p>` : ""}</div></div>`}
    ${d.kind !== "calories" && d.also?.length ? `<div class="also"><p class="ask">Saved apart, in your expenses</p>${d.also.map((a, n) => `<div class="line"><span><b>${esc(a.text)}</b><small>${esc(a.category)}</small></span><span class="value">${rupees(a.price)}</span>
      <button class="link bad" data-do="drop-also" data-value="${n}" aria-label="Leave out ${esc(a.text)}">Leave out</button></div>`).join("")}</div>` : ""}
    ${d.kind === "calories" ? "" : `<section class="sums"><label>${cut ? "Price" : "Total paid"}<span class="paid"><b>₹</b><input name="price" type="number" inputmode="decimal" min="0" step="any" value="${d.price ?? ""}" placeholder="${cut ? "?" : 0}"></span></label>
      ${cut || d.split !== undefined || mine || d.unequal ? "" : `<button class="slot" data-do="split">Split the bill</button>`}
      <p class="note">${esc(cut ? d.price === null ? "Empty, so it asks the price each time." : "Leave it empty to be asked the price each time." : d.suggested || (d.price !== null ? "" : money ? "Enter 0 if it was free." : "Leave the price empty to log only the calories."))}</p></section>
    ${d.unequal ? `<p class="note">This is your share of a split bill. Change what's owed under Lent and borrowed.</p>` : ""}
    ${d.split === undefined ? "" : splitBox(d)}`}
    <div class="pills">${money ? pill("Category", "category", [...categories(), [NEW, "New category"]], d.category) : pill("Meal", "set-meal", [...(cut ? [["", "By the time of day"]] : []), ...MEALS.map(m => [m, m])], d.meal, "Meal by time")}
      ${places ? pill("Where", "spot", [["", "Not set"], ...[...new Set([...store.spots.map(s => s.name), ...(d.spot ? [d.spot] : [])])].map(s => [s, s])], d.spot || "", "Where") : ""}
      ${store.tracks === "calories" || d.kind === "calories" && !d.label ? "" : labelPill(d)}
      ${d.kind === "calories" || payerOf(d) ? "" : pill("Paid with", "method", payments(), d.method || "", "Paid with")}
      ${store.tracks === "both" ? pill("Log", "kind", [["both", "Both logs"], ["calories", KINDS.calories], ["money", KINDS.money]], d.kind) : ""}
      ${cut ? "" : `<details class="when" ${d.when ? "open" : ""}><summary>${dayName(d.at)}, ${clock(d.at)}${icon("down")}</summary><div class="grid"><label>Day<input type="date" name="date" value="${isoDay(d.at)}" max="${isoDay(Date.now())}"></label>
      <label>Time<input type="time" name="time" value="${new Date(d.at).toTimeString().slice(0, 5)}"></label></div></details>`}</div>
    ${money && d.sorting ? `<div class="grid"><label class="wide">New category<input name="new-category" maxlength="30" autocomplete="off" enterkeyhint="done"></label></div>` : ""}
    ${newLabelBox(d)}
    ${d.recipe && countable(d) ? recipeForm(d) : ""}
    ${!money && !cut && !d.recipe && countable(d) && !(d.items.length === 1 && d.items[0].food?.own) ? `<button class="link start" data-do="recipe">Save as your own food</button>` : ""}
    ${d.onPhone && geminiKey() ? `<button class="link start" data-do="reread">Not right? Ask Gemini</button>` : ""}
    ${d.id ? `<div class="buttons"><button data-do="log-again">Log again</button><button data-do="cut-from">Make a shortcut</button></div>` : ""}
    ${d.id ? `<button class="danger" data-do="delete">Delete entry</button>` : cut && d.cut !== "new" ? `<button class="danger" data-do="drop-shortcut" data-id="${esc(d.cut)}">Remove shortcut</button>` : ""}
    <div class="actions"><p class="problem" role="alert">${esc(d.problem || "")}</p><button class="go" data-do="save">${icon("check")}${d.id || cut && d.cut !== "new" ? "Save changes" : "Save"}</button>
      <button data-do="cancel">${d.id || cut ? "Cancel" : "Discard"}</button></div>`;
}

// ---- Movement and touch ----
// Only a change of screen moves. Drawing the same screen again doesn't, or every tap would flicker.

const ORDER = ["money", "ai", "food"];  // the tabs. They only fade in: moving sideways widened the page, and the bottom bar jumped
const still = matchMedia("(prefers-reduced-motion: reduce)");
const shown = {};  // the numbers last seen, so they can count on from there
let view = "";

// kind: tap, press, done or wrong. The phone plays it only if touch feedback is on in its settings.
const buzz = kind => { try { phone?.buzz?.(kind === "done" && unsaved ? "wrong" : kind); } catch { /* an older app around these screens */ } };

function move() {
  const now = state.draft ? "draft" : state.page, before = view, page = $("#page");
  view = now;
  page.className = "";
  if (now !== before) {
    void page.offsetWidth;  // so the same movement can start again
    if (before) page.className = `enter${ORDER.includes(now) || UP[before] === now || before === "draft" ? "" : " up"}`;
  }
  for (const box of page.querySelectorAll("[data-count]")) countTo(box, `${now} ${box.dataset.count}`);
  if (state.draft) shown.food = glide($("[data-sum]"), shown.food, sum(state.draft.items, i => i.kcal), n => fmt(n)); else delete shown.food;
}

function countTo(box, key) {  // "₹1,555" or "18 g": the digits move, the rest stays
  const [, before, digits, after] = /^(\D*)([\d,.]+)(.*)$/.exec(box.textContent) || [];
  if (digits === undefined) return;
  const bar = box.parentElement.querySelector(".goal u"), last = shown[key], value = +digits.replace(/,/g, ""), width = bar?.style.width;
  shown[key] = {value, width};
  if (!last) return;
  glide(box, last.value, value, n => before + (n === value ? digits : fmt(n)) + after);
  if (bar && last.width && last.width !== width && !still.matches) bar.animate([{width: last.width}, {width}], {duration: 600, easing: "cubic-bezier(0.2, 0, 0, 1)"});
}

function glide(box, from, to, show) {
  if (!box || from === undefined || from === to || still.matches) return to;
  const start = performance.now();
  const step = now => {
    if (!box.isConnected) return;
    const t = Math.min(1, Math.max(0, (now - start) / 500));
    box.textContent = show(t === 1 ? to : Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  box.textContent = show(from);
  requestAnimationFrame(step);
  return to;
}

// What's typed in the forms but not saved yet. Drawing a page again would wipe it, so it's put back after.
const placeOfForm = f => `${f.dataset.submit} ${f.dataset.id || ""}`;
function typedIn(page) {
  const kept = [];
  for (const form of page.querySelectorAll("form[data-submit]:not(.composer)")) {
    if (form.sent) continue;
    for (const box of form.querySelectorAll("input, textarea, select")) {
      const changed = box.tagName === "SELECT" ? box.value !== ([...box.options].find(o => o.defaultSelected) || box.options[0])?.value : box.value !== box.defaultValue;
      if (changed) kept.push([placeOfForm(form), box.name, box.value]);
    }
  }
  return kept;
}
function putBack(page, kept) {
  for (const [place, name, value] of kept) {
    const form = [...page.querySelectorAll("form[data-submit]")].find(f => placeOfForm(f) === place), box = form?.elements[name];
    if (!box) continue;
    box.value = value;
    if (form.closest("details")) form.closest("details").open = true;
  }
}

// The button that was just used keeps its place, so a screen reader doesn't start from the top again
function buttonIn(page) {
  const b = document.activeElement?.closest?.("#page button[data-do]");
  if (!b) return null;
  const like = ["do", "value", "id"].map(k => b.dataset[k] === undefined ? "" : `[data-${k}="${CSS.escape(b.dataset[k])}"]`).join(""), item = b.closest("[data-item]")?.dataset.item, all = `${item === undefined ? "" : `[data-item="${item}"] `}button${like}`;
  return [all, [...page.querySelectorAll(all)].indexOf(b)];
}

// The log couldn't be opened. Nothing here can make that worse: the damaged file is never deleted.
const brokenPage = () => `<h1>Your log couldn't be opened</h1>
  <section class="panel"><p>The file it's saved in may be damaged. It's still on this device, and nothing has been deleted.</p>
    <div class="buttons"><button class="main" data-do="reopen">Try again</button><button data-do="restore">Restore a backup</button></div>
    <details><summary>Start with an empty log</summary><p class="note">The damaged file is kept on the phone. Automatic backup is turned off first, so it can't replace your last good backup.</p>
      <button class="danger" data-do="start-over">Start empty</button></details>
    <p class="note">What went wrong: ${esc(broken)}</p></section>`;

const unsavedBox = () => `<div class="trouble blocked unsaved" role="alert"><b>${icon("unclear")}</b><p>Your latest changes aren't saved on this device. Its storage may be full. Free some space and keep the app open until this is gone.
  <button class="link" data-do="save-again">Try again</button></p></div>`;

// The pages that were open before this one, so the phone's back gesture returns to them. Each is there once, in the order they were last left.
const trail = [];
let here = null, went = false;  // went: the page above was opened to show something, such as a day, and not with the arrow
const placeNow = () => ({page: state.page, month: state.month, spot: state.page === "spot" ? state.spot : null, label: state.page === "label" ? state.labelled : null, bowl: state.page === "meal" ? state.bowl : null, day: state.day, pick: state.pick ? state.pick.group || state.pick.type : null,
  list: state.page === "list" ? state.list : null, reply: state.page === "ai" ? state.reply : null, query: state.page === "search" ? state.query : ""});
const samePlace = (a, b) => a.page === b.page && a.spot === b.spot && a.label === b.label && a.bowl === b.bowl && a.pick === b.pick && JSON.stringify(a.list) === JSON.stringify(b.list);
function keepTrail() {
  const now = placeNow(), last = here;
  if (["setup", "broken"].includes(now.page)) { here = null; trail.length = 0; return; }
  here = now;
  if (!last || samePlace(last, now)) return;
  const left = trail.findIndex(t => samePlace(t, now));
  if (left >= 0) trail.splice(left, 1);
  // The arrow at the top goes up a page, and a page that was left that way isn't gone back to
  const up = now.pick === null && (UP[last.page] === now.page || last.pick && last.page === now.page && last.spot === now.spot);
  if (!up || went) trail.push({...last, top: places[last.page] || 0});
  went = false;
}

function draw() {
  if (broken) state.page = "broken"; else if (state.page === "broken") state.page = "ai";
  if (state.page === "setup" && store.entries.length) state.page = "ai";
  if (tabOf(state.page) === {calories: "money", money: "food"}[store.tracks]) state.page = "ai";
  if (!["meal", "scan"].includes(state.page)) state.bowl = null; else if (state.page === "meal" && !state.bowl) state.page = "food";
  if (!state.draft) keepTrail();
  drawTop();
  const page = $("#page"), same = view === (state.draft ? "draft" : state.page), had = same && parts(page), typed = same ? typedIn(page) : [], button = same ? buttonIn(page) : null;
  page.innerHTML = (unsaved ? unsavedBox() : "") + (state.draft ? draftPage() : {ai: aiPage, money: moneyPage, food: foodPage, history: historyPage, list: listPage, budgets: budgetsPage, recurring: recurringPage, shortcuts: shortcutsPage, su: suPage, balance: balancePage, people: peoplePage, spots: spotsPage,
    foods: foodsPage, week: weekPage, weight: weightPage, meal: mealPage, settings: settingsPage, update: updatePage, setup: setupPage, search: searchPage, scan: scanPage, spot: spotPage, mess: messPage, savings: savingsPage, labels: labelsPage, label: labelPage, activity: activityPage, statement: statementPage, broken: brokenPage}[state.page]());
  putBack(page, typed);
  if (button) page.querySelectorAll(button[0])[button[1]]?.focus({preventScroll: true});
  const box = $(".composer textarea");
  if (box) grow(box);
  move();
  fit();
  if (had) reveal(Object.entries(parts(page)).find(([name]) => !had[name])?.[1]);
  if (state.scrollTo) { window.scrollTo(0, state.scrollTo); state.scrollTo = 0; }
  tellWidgets();
  runCamera();
}

// What opens in place: forms, and the lines of Settings. One that has just opened is scrolled clear of the bars.
const parts = page => Object.fromEntries([...page.querySelectorAll("form[data-submit]:not(.composer)")].filter(f => !f.closest("details:not([open])")).map(f => [placeOfForm(f), f]).concat([...page.querySelectorAll(".setting.open")].map(s => [`setting ${s.querySelector("button").dataset.value}`, s])));
function reveal(part) {
  if (!part) return;
  const {top, bottom} = part.getBoundingClientRect(), by = Math.min(bottom - (innerHeight - under - 16), top - 16);
  if (by > 0) scrollBy({top: by, behavior: still.matches ? "auto" : "smooth"});
}

// What depends on the size of the screen and its text: how much the bars at the bottom cover, and numbers too long for their place
let under = 0;
function fit() {
  const bars = [...document.querySelectorAll("nav, .dock, .actions")].map(b => [b.getBoundingClientRect(), getComputedStyle(b).position]).filter(([r, at]) => at === "fixed" && r.height && r.top > innerHeight / 3);
  under = bars.length ? Math.round(innerHeight - Math.min(...bars.map(([r]) => r.top))) : 0;
  document.body.style.setProperty("--under", `${under}px`);
  const numbers = [...document.querySelectorAll("#page :is(.big, .month b, .spent b)")];
  for (const n of numbers) n.style.fontSize = "";
  // Twice, because a phone set to larger text makes the size given here larger too
  for (let turn = 0; turn < 2; turn++) for (const [n, size, room, needs] of numbers.map(n => [n, parseFloat(n.style.fontSize || getComputedStyle(n).fontSize), n.clientWidth, n.scrollWidth])) if (room && needs > room) n.style.fontSize = `${Math.max(12, Math.floor(size * room / needs * 10) / 10)}px`;
  for (const box of document.querySelectorAll("#page label > :is([type='date'], [type='time'])")) showDay(box);
}
// A date box shows its day the way the rest of the app does, not as 01/25/2027
function showDay(box) {
  if (box.closest(".day")) return;
  box.parentElement.dataset.shown = !box.value ? "Choose" : box.type === "date" ? new Date(`${box.value}T12:00`).toLocaleDateString("en-IN", {day: "numeric", month: "short", year: "numeric"}) : clock(new Date(`2027-01-01T${box.value}`).getTime());
}
addEventListener("resize", () => fit());
document.fonts?.ready.then(() => fit());

// The totals the home screen widgets need: money, calories and protein for each of the last 31 days, or null for what isn't tracked
let told = "";
function widgetData() {
  const days = {};
  for (const e of between(dayStart(Date.now(), -30))) (days[logDay(e.at)] ??= []).push(e);
  const each = value => Object.fromEntries(Object.entries(days).map(([day, entries]) => [day, Math.round(value(entries) * 100) / 100]).filter(d => d[1]));
  return {paid: store.tracks === "calories" ? null : each(list => sum(ownMoney(list), e => e.price)), budget: store.goals.budget,
    kcal: store.tracks === "money" ? null : each(list => sum(foodsIn(list), i => i.kcal)), protein: each(list => sum(foodsIn(list), i => i.protein_g)), goal: store.goals.kcal};
}
function tellWidgets() {
  if (broken) return;
  const data = JSON.stringify(widgetData());
  if (data !== told) { told = data; phone?.widgets?.(data); }
  // Holding the app's icon shows the first three shortcuts, unless the app is locked
  const cuts = JSON.stringify(phone?.lockOn?.() === true ? [] : store.shortcuts.filter(canLog).slice(0, 3).map(s => ({id: s.id, name: s.name, food: Boolean(s.items?.length) && store.tracks !== "money"})));
  if (cuts !== held) { held = cuts; phone?.shortcuts?.(cuts); }
}
let held = "";
const grow = box => { box.style.height = "auto"; box.style.height = `${box.scrollHeight}px`; };

// ---- What happens on a tap ----

// ask: Gemini reads it even if the phone could. For when what the phone made of it isn't right
async function read(text, ask = false) {
  text = text.trim().slice(0, 500);
  if (!text || state.busy) return;
  const cut = ask ? null : cutSaid(text);
  if (cut) { Object.assign(state, {typed: "", listening: false, trouble: null}); logCut(cut); return draw(); }
  const original = text, asks = ask ? null : readQuestion(text);  // most questions are read on the phone, before anything in them is taken for an entry
  let method, ways, spot, ago, friends;
  if (asks && await answered(text)) return;
  [text, ago] = daySaid(text);
  [text, method] = readMethod(text);
  let given;
  [text, given] = readShares(text);
  [text, ways] = readWays(text);
  [text, friends] = readFriends(text);
  if (typeof friends === "number") [ways, friends] = [friends, null];
  if (given.split) friends = given.split;
  if (given.payer) friends = namesIn([given.payer, friends || ""].join(",")).join(", ");
  const aside = ago === null ? readSaving(original) : null;
  if (aside) { ACTIONS.page("savings"); Object.assign(state, {move: aside, typed: "", listening: false}); draw(); return $('[data-submit="move"]').scrollIntoView({block: "center"}); }
  const moved = readMove(text);
  if (moved) {
    const days = ago ?? daysBack(text.toLowerCase());
    if (moved.type === "income") moved.text = moved.text.replace(/\s*\b(?:day before yesterday|yesterday|today|last night)\b/i, "");
    if (days) moved.at = dayStart(Date.now(), -days) + 28800000;  // income, filled in to check before it's saved
    ACTIONS.page(moved.who ? "people" : "balance");
    Object.assign(state, {move: moved, typed: "", listening: false});
    if (moved.who) state.person = people().find(p => p[0] === moved.who)?.[0] || null;
    store.hide = store.hide.filter(x => x !== (moved.who ? "people" : "balance"));
    draw();
    return $('[data-submit="move"]').scrollIntoView({block: "center"});
  }
  const mess = store.tracks === "money" ? null : readMess(text);
  if (mess && ago) mess.at = dayStart(Date.now(), -ago) + (mess.at - dayStart(mess.at));
  if (mess) return logMess(mess.meal, mess.at, mess.rest, original, method);
  [text, spot] = readSpot(text);
  text = ofBrand(spot, text);
  Object.assign(state, {typed: original, busy: true, listening: false, trouble: null});
  notice("");
  draw();
  if (!ask && await answered(original)) return;
  let entry;
  try { entry = /[^\d\s.,₹/-]/.test(text.replace(/\brs\b/i, "")) ? await readEntry(text, geminiKey(), ask) : {items: [], total: +(text.match(/\d+(?:\.\d+)?/) || [0])[0], category: "Food", daysAgo: 0}; } catch (error) { console.log("reading failed:", error); }
  state.busy = false;
  if (entry && ago !== null) entry.daysAgo = ago;
  if (!entry || !entry.items.length && !entry.total || store.tracks === "calories" && !entry.items.length) {
    state.trouble = entry?.problem ? {kind: "offline", text: entry.problem} : {kind: "unclear", text: `Nothing to log in that. Try something like: ${ASKS[store.tracks][1]}`};
    buzz("wrong");
    return draw();
  }
  const kind = !entry.items.length || store.tracks === "money" ? "money" : store.tracks;
  // "auto 50", "₹120 uber to station" and "spent 1,200 on shoes" are called Auto, Uber to station and Shoes
  const short = text.replace(/\b(?:day before yesterday|yesterday|today)\b/i, " ").replace(/\s+/g, " ").trim(), bare = short.replace(/\W*(rs\.?|₹)?\s*\d[\d,.]*\s*(rs\.?|rupees|rupaye)?\W*$/i, "");
  const what = (bare === short ? short.replace(/^\W*(?:(?:i\s+)?(?:spent|paid)\s+)?(?:rs\.?|₹)?\s*\d[\d,.]*k?\s*(?:rs\.?|rupees|rupaye|\/-)?\s+(?:(?:on|for)\s+)?(?=[\p{L}\d])/iu, "") : bare) || spot || text;
  startDraft({said: original, spot, also: entry.also || [], ...(ways && {split: "", ways}), ...(friends !== null && {split: friends}), ...given, ...(given.payer && {split: friends}), text: kind === "money" ? what[0].toUpperCase() + what.slice(1) : text, kind, price: entry.total || null, category: entry.items.length || spot && entry.category === "Other" ? "Food" : entry.category,
    at: addTime(entry.daysAgo), meal: state.meal || state.bowl || usualMeal(), back: state.page, ...(method && {method})});
  const place = /\bdhab[ae]\b/i.test(text) ? "Dhaba" : /\b(restaurant|hotel|swiggy|zomato)\b/i.test(text) ? "Restaurant" : "Home";
  const open = PLACES[spot] && entry.items.length === 1 && !entry.total && entry.items[0].unit !== "gram" ? leftOpen(spotNamed(spot), entry.items[0].name) : null;
  if (open) {  // the size decides the price, so it's chosen on the menu
    ACTIONS.page("spot"); Object.assign(state, {spot, pick: open, draft: null, typed: ""}); notice(open.type ? "Which size?" : `Which ${open.group.toLowerCase().replace(/s$/, "")}?`); buzz("tap");
    return draw();
  }
  if (spot) entry.items = entry.items.map(i => atPlace(spot, i));
  state.draft.items = entry.items.map(i => draftItem({...i, food: versionsOf(i.food)[place] || i.food}));
  state.typed = ""; state.meal = null;
  suggestPrice();
  state.draft.onPhone = entry.smart === false && !entry.problem;
  if (entry.problem) state.draft.warning = `${entry.problem} This one was read with simple rules, so check it.`;
  draw();
}

const missingFood = d => d.items.length ? d.items.flatMap(i => !i.name ? ["the name of the food you added"] : !i.quantity ? [`how much ${i.said || i.name} you had`] : []) : ["at least one food"];
const itemsOf = d => d.items.map(i => ({name: i.name, quantity: i.quantity, unit: i.unit, meal: d.meal || usualMeal(),
  grams: i.food?.noWeight ? null : i.grams, kcal: i.kcal, protein_g: i.protein_g, carbs_g: i.carbs_g, fat_g: i.fat_g, fibre_g: i.fibre_g ?? null, sugar_g: i.sugar_g ?? null, source: i.food ? i.food.source : null,
  edited: i.own, estimated: i.guessed || i.typical}));
function finishDraft() {
  if (state.draft.cut) return finishCut();
  const d = state.draft, money = d.kind === "money", missing = [];
  if (!money) missing.push(...missingFood(d)); else {
    if (!d.text.trim()) missing.push("what it was for");
    if (d.price === null) missing.push("what you paid (0 if it was free)");
  }
  const names = d.kind !== "calories" && d.price ? namesIn(d.split || "") : [], shared = d.kind !== "calories" && Boolean(d.price) && partsOf(d) > 1;
  if (partsOf(d) > 1 && d.kind !== "calories" && !d.price) missing.push("the total to split");
  const payer = shared ? payerOf(d) : null;
  if (missing.length) { buzz("wrong"); d.problem = `Before saving, add ${missing.join(", and ")}.`; return draw(); }
  if (shared && overBill(d)) { buzz("wrong"); d.problem = splitNote(d); return draw(); }
  if (d.id && !d.unequal) store.moves = store.moves.filter(m => m.from !== d.id);  // worked out again below
  const before = limits(), kind = d.kind === "both" && d.price === null ? "calories" : d.kind, id = d.id || newId(), label = labelToSave(d);
  saveEntry({id, at: d.at, text: d.text || d.items.map(i => i.name).join(", "), kind, price: kind === "calories" ? null : shared ? shareOf(d) : d.price, ...(kind !== "calories" && d.method && !payer && {method: d.method}), ...(d.spot && {spot: d.spot}), ...(d.ref && {ref: d.ref}), ...(d.payee && {payee: d.payee}), ...label, ...(shared && {bill: d.price}), ...(payer && {payer, among: names.join(", ")}),
    category: money ? d.category : "Food", items: money ? [] : itemsOf(d)});
  if (d.kind !== "calories") for (const [n, a] of (d.also || []).entries()) saveEntry({id: `${id}-${n}`, at: d.at, text: a.text, kind: "money", price: a.price, category: a.category, items: [], ...(d.method && {method: d.method}), ...(d.label && {label: d.label})});
  if (d.goal) for (const g of store.savings) if (g.id === d.goal) g.entry = id;  // what was saved for is bought
  if (shared) {
    const what = d.items.map(i => i.food?.name || i.said).filter(Boolean).join(", ") || d.text;
    const owes = (type, who, price) => price > 0 && store.moves.push({id: newId(), at: d.at, type, who: people().find(p => p[0].toLowerCase() === who.toLowerCase())?.[0] || who, price, text: what.slice(0, 100), from: id});
    if (payer) owes("borrowed", payer, shareOf(d));
    else if (!names.length) owes("lent", "Friends", Math.round((d.price - shareOf(d)) * 100) / 100);
    else for (const who of names) owes("lent", who, shareOf(d, who));
    store.moves.sort((a, b) => b.at - a.at);
  }
  if (kind !== "calories" && !byOthers(d) && !payer) store.method = d.method || null;  // SU, ID and Parents are never chosen without being asked for
  if (kind === "both" && d.spot && !shared && d.price) learnPrice(d);
  for (const i of money ? [] : d.items) if (i.said && i.food && !i.food.own && !listedFood(i.said, i.brand)) { const said = i.said.trim().toLowerCase().slice(0, 100); if (said === i.food.name.toLowerCase()) delete store.names[said]; else store.names[said] = [i.food.name, i.food.source]; }
  learnNames();
  save();
  closeDraft();
  buzz("done");
  const news = reached(before);
  notice(`${shared ? `Saved your share, ${rupees(shareOf(d))}. ${whoOwes(d)}` : {both: "Saved to both logs", calories: "Saved to your calorie log", money: "Saved to your expense log"}[kind]}${kind !== "calories" && bySU(d) && !payer ? suNow() : ""}${news ? `. ${news}` : ""}`, d.id ? null : id, true);
  draw();
}

const suNow = () => `. ${feesName()} ${feesName() === "SU" ? "is" : "are"} now ${rupees(semesters()[0][2])}`;

// What can be changed on the check screen, to tell whether anything was
const draftNow = d => JSON.stringify([d.text, d.kind, d.price, d.category, d.method, d.at, d.meal, d.spot, d.label, d.split, d.ways, d.payer, d.shares, d.also, d.items.map(i => [i.name, i.quantity, i.unit, i.grams, ...SAVED.map(f => i[f])])]);

// A category named while choosing one
function newCategory(d, typed) {
  const name = categoryName(typed), there = Object.keys(CATEGORIES).find(c => c.toLowerCase() === name.toLowerCase());
  d.sorting = false;
  if (!name) return typed.trim() && notice("Start the name with a letter.");
  if (!there) { store.categories = [...store.categories, name]; applyCategories(); save(); }
  d.category = there || name;
}

// Closing without saving. It can be put back for a while, since the back gesture is easy to make by accident.
// What they said, read once more by Gemini. If that fails, the draft is still there
async function rereadDraft() {
  const d = state.draft, page = state.page;
  closeDraft();
  Object.assign(state, {page: addPage(), meal: d.meal});
  window.scrollTo(0, 0);
  await read(d.said, true);
  if (state.draft && !state.draft.warning) return state.draft.back = d.back;
  const why = state.draft?.warning || state.trouble?.text || "Gemini couldn't read that";
  Object.assign(state, {draft: d, page, typed: "", meal: null, trouble: null});
  draw();
  notice(why.replace(" This one was read with simple rules, so check it.", ""));
}
function leaveDraft() {
  const d = state.draft, touched = d.id || d.fresh ? draftNow(d) !== d.before : true;
  closeDraft();
  if (touched) { state.left = d; notice(d.cut ? "Shortcut not saved" : d.id ? "Changes not saved" : "Entry not saved", "draft", false, 10000); }
}

function closeDraft() {
  state.page = state.draft.back || state.page;
  state.draft = null;
  window.scrollTo(0, 0);
}

function pickFood(item, food) {
  const d = state.draft;
  if (d.items.length === 1 && !d.suggested && item.unit !== "gram") food = sizeCosting(food, d.price / (item.quantity || 1));
  Object.assign(item, {food, name: food.name, own: false, search: "", more: false});
  if (!unitsFor(food).includes(item.unit)) item.unit = unitsFor(food)[0];
  weigh(item);
}

const places = {};
const ACTIONS = {
  page: (value, id) => { const {page, bowl, day} = state, same = value === "scan" && bowl;  // what's scanned from a meal's page is for that meal
    if (here?.page === state.page) here = placeNow();  // with what was typed since it was drawn
    places[state.page] = window.scrollY; state.scrollTo = UP[state.page] === value && places[value] || 0;  // back to where the page was left
    if (state.draft) state.draft = null; Object.assign(state, {page: value, typing: false, open: id ? [id] : [], trouble: null, shown: 15, bowl: same ? bowl : null, day: same || page === "meal" && value === "food" ? day : null, editShortcuts: false, meal: null, query: "", month: 0, editBudgets: false, recur: null, ownFood: null, editFoods: false, move: null, saving: null, reply: null, listed: false, scan: null, person: null, category: null, calc: null, semester: false, spot: null, spotForm: null, messDay: null, scanFor: null, file: null, payday: false, pick: null, goalForm: null, label: null, labelled: null, labelEdit: false, editAgain: false}); window.scrollTo(0, 0); },
  mic() {
    if (state.listening) { phone.stopListening(); return false; }
    if (!phone) { notice("Voice works in the installed app."); return false; }
    Object.assign(state, {typed: "", typing: false, listening: true, trouble: null}); notice(""); phone.listen();
  },
  "mic-settings": () => { state.trouble = null; phone.openSettings(); },
  type: () => { state.typing = true; setTimeout(() => $('[name="typed"]')?.focus(), 0); },
  setting: value => { state.open = state.open.includes(value) ? state.open.filter(x => x !== value) : [...state.open, value]; },
  again: (_, id) => openEntry(store.entries.find(e => e.id === id), true),
  open: (_, id) => openEntry(store.entries.find(e => e.id === id)),
  "mess-meal": (value, id) => { logMess(value || id); return false; },
  "mess-day": value => { keepMess(); state.messDay = +value; },
  "menu-photo": value => { if (value === "mess") keepMess(); ACTIONS.page("scan"); state.scanFor = value; },
  picture: () => { phone.openPicture(); return false; },
  ate: value => { const d = state.draft, item = d.menu[+value], had = d.items.includes(item); d.items = [...d.menu.filter(i => i === item ? !had : d.items.includes(i)), ...d.items.filter(i => !d.menu.includes(i))]; },
  "copy-meal": (value, id) => { copyMeal(+id, value); },
  spot: (_, id) => { ACTIONS.page("spot"); state.spot = id; },
  "spot-form": value => { state.spotForm = value || null; },
  "drop-spot": () => { const name = state.spot; store.spots = store.spots.filter(s => s.name !== name); save(); ACTIONS.page("spots"); notice("Removed. What you logged there stays."); },
  "menu-item": (_, id) => order(state.page === "mess" ? "Mess" : state.spot, +id),
  pick: value => {
    const menu = spotNamed(state.page === "mess" ? "Mess" : state.spot).menu, isKind = menu.some(m => m.group === value);
    if (value) { places[state.page] = window.scrollY; window.scrollTo(0, 0); } else state.scrollTo = places[state.page] || 0;
    state.pick = value ? {group: isKind ? value : "", type: isKind ? null : value} : null;
  },
  "pick-crust": value => { state.pick = {...state.pick, crust: value}; },
  "pick-type": value => { state.pick = {...state.pick, type: value}; },
  "edit-counter": () => { ACTIONS.page("spot"); Object.assign(state, {spot: "Mess", spotForm: "menu"}); },
  ways: value => { const d = state.draft; d.ways = d.ways === +value && !namesIn(d.split).length ? null : +value; d.split = ""; },
  "split-with": value => { const d = state.draft, names = namesIn(d.split), on = names.some(n => n.toLowerCase() === value.toLowerCase()); d.ways = null; d.split = (on ? names.filter(n => n.toLowerCase() !== value.toLowerCase()) : [...names, value]).join(", "); },
  payer: value => { Object.assign(state.draft, {payer: value, shares: {}}); },
  payday: () => { state.payday = !state.payday; },
  "drop-payday": () => { store.payday = null; state.payday = false; save(); notice("Removed"); },
  import: value => { ACTIONS.page("statement"); state.file = {from: value}; },
  "pick-file": () => { if (phone?.openStatement) phone.openStatement(); else notice("Importing works in the installed app."); return false; },
  "open-label": (_, id) => { ACTIONS.page("label"); state.labelled = id; },
  "label-edit": () => { state.labelEdit = !state.labelEdit; },
  "label-remove": () => { removeLabel(state.labelled); save(); ACTIONS.page("labels"); notice("Removed. The entries stay.", "label"); },
  "name-payee": (_, id) => openLabel(id),
  "label-close": () => { state.label = null; },
  payee: (_, id) => openLabel(labelFor(id) || undefined, id),
  "label-spot": value => { const box = $('[data-submit="label"] [name="name"]'), kind = $('[data-submit="label"] [name="category"]'); state.label.name = box.value = box.defaultValue = value; if (kind.value === "Other") kind.value = Object.values(store.labels).find(l => l.name === value && l.category)?.category || (spotNamed(value) ? "Food" : "Other"); },
  "drop-label": dropPayee,
  "payee-on": (_, id) => { const rows = state.file.rows.filter(r => r.out && !r.same && !r.left && (labelFor(r.payee) || oneWord(r.payee)) === id), on = !rows.every(r => r.on); for (const r of rows) r.on = on; },
  everyone: () => { state.file.everyone = true; },
  "more-rows": () => { state.file.shown = (state.file.shown || 15) + 30; },
  "row-on": (_, id) => { const r = state.file.rows[+id]; r.on = !r.on; },
  "row-open": (_, id) => { const f = state.file; f.open = f.open === +id ? null : +id; },
  nothing: () => false,
  "save-rows": () => { saveRows(); return false; },
  "new-su": () => { startDraft({kind: "money", category: "Other", method: "SU", back: state.page, items: []}); },
  semester: () => { state.semester = !state.semester; },
  "drop-semester": () => { store.semesters.pop(); state.semester = false; save(); notice("Removed"); },
  new: value => { startDraft({kind: value, category: value === "money" ? "Other" : "Food", back: state.page, items: value === "money" ? [] : [{...draftItem(), open: true, more: true}]}); },
  "open-meal": value => { const {day} = state; ACTIONS.page("meal"); Object.assign(state, {bowl: value, day}); },
  day: value => { state.day = dayStart(state.day ?? Date.now(), +value); },
  back: () => { goBack(); return false; },
  search: value => { ACTIONS.page("search"); state.query = value || ""; if (!value) setTimeout(() => $('[name="query"]')?.focus(), 0); },
  month: value => { state.month = +value; },
  "open-list": value => { const list = JSON.parse(value); ACTIONS.page("list"); Object.assign(state, {list, month: list.month || 0}); },
  budgets: () => { state.editBudgets = !state.editBudgets; },
  recur: (_, id) => { state.recur = id || null; },
  "drop-recurring": (_, id) => { store.recurring = store.recurring.filter(r => r.id !== id); state.recur = null; save(); notice("Removed. What it already logged stays."); },
  "own-food": (_, id) => { state.ownFood = id === "new" ? {} : store.foods.find(f => f.id === id) || null; },
  "edit-foods": () => { state.editFoods = !state.editFoods; state.ownFood = null; },
  "drop-own-food": (_, id) => { store.foods = store.foods.filter(f => f.id !== id); state.ownFood = null; if (!store.foods.length) state.editFoods = false; save(); addOwnFoods(); notice("Removed. What you already logged stays."); },
  "log-food"(_, id) {
    const food = OWN.find(f => f.id === id);
    if (!food) return;
    const grams = unitWeight(food, food.serving_unit)[0], paid = store.tracks === "both" && food.price_own, now = state.day && state.day < dayStart() ? state.day + 28800000 : Date.now();
    const entry = {id: newId(), at: now, text: food.name, kind: paid ? "both" : "calories", price: paid || null, category: "Food", items: [{name: food.name, quantity: 1, unit: food.serving_unit, meal: usualMeal(new Date(now).getHours()),
      grams: food.noWeight ? null : grams, ...Object.fromEntries(SAVED.map(n => [n, nutrition(food, grams)[n]])), source: food.source, edited: false, estimated: false}]};
    const last = paid && store.entries.find(e => e.kind !== "calories" && e.items.some(i => i.name === food.name)), before = limits();
    if (last?.method) entry.method = last.method;  // paid the way it was last time
    saveEntry(entry); buzz("done"); const news = reached(before); notice(`Added ${food.name}, ${fmt(entry.items[0].kcal)} kcal${bySU(entry) ? suNow() : ""}${news ? `. ${news}` : ""}`, entry.id, true);
  },
  reread: () => { rereadDraft(); return false; },
  recipe: () => { state.draft.recipe = !state.draft.recipe; },
  move: value => { state.move = value ? {type: value} : null; },
  person: (_, id) => { Object.assign(state, {person: state.person === id ? null : id, move: null}); },
  settle: (_, id) => { const [who, net] = people().find(p => p[0] === id); state.move = {type: net > 0 ? "gotback" : "paidback", who, price: Math.abs(net)}; },
  split: () => { state.draft.split = ""; setTimeout(() => $('[name="split"]').focus(), 0); },
  category: (_, id) => { state.category = id === "new" ? "" : id || null; },
  "drop-category"(_, name) {
    const was = [...store.entries, ...store.shortcuts, ...store.recurring].filter(x => x.category === name);
    state.dropped = {name, was, budget: store.budgets[name]};
    renameCategory(name, "Other"); store.categories = store.categories.filter(c => c !== name); applyCategories(); state.category = null; save();
    notice(was.length ? `Removed. What was in ${name} is now in Other.` : "Removed", "category");
  },
  water: value => { const day = logDay(state.day ?? Date.now()), n = Math.max(0, (store.water[day] || 0) + +value); if (n) store.water[day] = n; else delete store.water[day]; save(); },
  show: value => {
    const on = shows(value), list = OFF_AT_FIRST.includes(value) ? "turnedOn" : "hide";
    store[list] = store[list].includes(value) ? store[list].filter(x => x !== value) : [...store[list], value]; save();
    if (!on && value === "savings") notice("Savings is on the Money page now.");
  },
  "open-day": value => { went = true; ACTIONS.page("food"); state.day = +value === dayStart() ? null : +value; },
  calc: () => { state.calc = state.calc ? null : {}; },
  "goal-form": () => { state.goalForm = state.goalForm ? null : {}; },
  "no-goal-weight": () => { Object.assign(store.goals, {weight: null, weightFrom: null}); state.goalForm = null; save(); notice("Goal removed"); },
  "use-goal": value => { const box = $('form:not([data-submit="calc"]) [name="kcal"]'); if (box) box.value = box.defaultValue; store.goals.kcal = +value; state.calc = null; save(); notice(`Your goal is ${fmt(+value)} kcal a day`, null, true); buzz("done"); },
  "sign-in": () => { signIn(); return false; },
  "sign-out": () => { signOut(); return false; },
  "leave-anyway": () => { leaveGoogle(true); return false; },
  stay: () => { state.leaving = false; },
  sync: () => { if (window.WEB && cloud.trouble === "renew") goToGoogle(true); else syncNow(); },
  lock: value => { phone.setLock(value === "on"); return false; },
  photo: () => { takePhoto(); return false; },
  "open-move": (_, id) => { state.move = store.moves.find(m => m.id === id); },
  "drop-move": (_, id) => { store.moves = store.moves.filter(m => m.id !== id); state.move = null; save(); notice("Removed"); },
  "auto-backup": () => { if (phone?.chooseBackup) phone.chooseBackup("easytrack-backup.json"); else notice("Automatic backup works in the installed app."); return false; },
  "stop-backup": () => { phone.stopBackup(); backedUp = null; notice("Automatic backup is off"); },
  rescan: () => { state.scan = null; },
  label: value => { ACTIONS.page("foods"); state.ownFood = {barcode: value, unit: "pack"}; setTimeout(() => $('[data-submit="own-food"]').scrollIntoView({block: "center"}), 0); },
  more: () => { state.shown += 30; },
  shortcut: (_, id) => logCut(store.shortcuts.find(s => s.id === id)),
  "new-shortcut": () => openCut(),
  "edit-shortcut": (_, id) => openCut(store.shortcuts.find(s => s.id === id)),
  "cut-from": () => { if (unsavedHere()) return; const e = store.entries.find(x => x.id === state.draft.id), {back} = state.draft; closeDraft(); openCut(cutOf(e)); state.draft.back = back; },
  "log-again": () => { if (unsavedHere()) return; const e = store.entries.find(x => x.id === state.draft.id), {back} = state.draft; closeDraft(); openEntry(e, true); state.draft.back = back; },
  "raise-shortcut": (_, id) => {
    const seen = store.shortcuts.filter(canLog), above = seen[seen.findIndex(s => s.id === id) - 1], all = store.shortcuts, [s] = all.splice(all.findIndex(x => x.id === id), 1);
    all.splice(above ? all.indexOf(above) : 0, 0, s); inRank(); save();
  },
  "edit-shortcuts": () => { state.editShortcuts = !state.editShortcuts; },
  "drop-shortcut": (_, id) => { if (state.draft) closeDraft(); const at = store.shortcuts.findIndex(s => s.id === id); state.oldShortcut = [at, store.shortcuts[at]]; store.shortcuts = store.shortcuts.filter(s => s.id !== id); if (!store.shortcuts.length) state.editShortcuts = false; save(); notice("Shortcut removed", "shortcut"); },
  "edit-again": () => { state.editAgain = !state.editAgain; },
  "make-shortcut": (_, id) => openCut(cutOf(store.entries.find(x => x.id === id))),
  "not-again": (_, id) => { const key = againKey(store.entries.find(e => e.id === id)); store.notAgain.push(key); state.offAgain = key; save(); notice("Removed from here. Your log isn't changed.", "again"); },
  "again-back": () => { store.notAgain = []; save(); notice("They can show up here again"); },
  undo: (_, id) => { deleteEntry(id); notice("Removed"); },
  tracks: value => { store.tracks = value; save(); logRecurring(); },
  reopen: () => { location.reload(); return false; },
  "start-over": () => { startOver(); ACTIONS.page("setup"); notice("Started an empty log. Automatic backup is off."); },
  "save-again": () => { if (save()) notice("Saved", null, true); },
  "try-gemini": () => { keepLimits({}); notice("Gemini will be tried again with your next entry"); },
  "drop-key": () => { keepGeminiKey(""); notice("Key removed"); },
  backup: () => saveFile(`easytrack-backup-${isoDay(Date.now())}.json`, JSON.stringify(store), "application/json"),
  csv: () => saveFile(`easytrack-${isoDay(Date.now())}.csv`, asCsv(), "text/csv"),
  restore() { if (phone) phone.openFile(); else notice("Restoring works in the installed app."); return false; },
  // the draft
  kind: value => { state.draft.kind = value; state.draft.problem = ""; if (value !== "money" && !state.draft.items.length) state.draft.items = [{...draftItem(), open: true, more: true}]; suggestPrice(); },
  "add-food": () => { state.draft.items.push({...draftItem(), open: true, more: true}); },
  save: () => { finishDraft(); return false; },
  cancel: () => leaveDraft(),
  "drop-also": value => { state.draft.also.splice(+value, 1); },
  "edit-text": () => { state.typed = state.draft.said; closeDraft(); state.page = addPage(); },
  delete: () => { const old = store.entries.find(e => e.id === state.draft.id); const shares = deleteEntry(old.id); closeDraft(); state.deleted = [old, shares]; notice("Deleted", "deleted"); }};
ACTIONS.undo = (_, id) => { if (id === "draft") { if (!state.draft && state.left) { state.draft = state.left; state.left = null; notice(""); } } else if (id === "import") undoImport(); else if (id === "saving") bringGoal(); else if (id === "again") { store.notAgain = store.notAgain.filter(k => k !== state.offAgain); save(); notice(""); } else if (id === "shortcut") { store.shortcuts.splice(state.oldShortcut[0], 0, state.oldShortcut[1]); save(); notice(""); } else if (id === "label") { bringLabel(); save(); notice("Put back"); } else if (id === "deleted") { const [old, shares] = state.deleted; store.moves = [...store.moves, ...shares].sort((a, b) => b.at - a.at); saveEntry(old); notice("Put back"); }
  else if (id === "category") { const {name, budget, was} = state.dropped; store.categories.push(name); applyCategories(); for (const x of was) x.category = name; if (budget) store.budgets[name] = budget; save(); notice("Put back"); } else { for (const e of store.entries.filter(e => e.id.startsWith(`${id}-`))) deleteEntry(e.id); deleteEntry(id); notice("Removed"); } };
Object.assign(ACTIONS, ASK_ACTIONS, SAVING_ACTIONS, HEALTH_ACTIONS, UPDATE_ACTIONS);

const ITEM_ACTIONS = {
  toggle(item) { item.open = !item.open; state.opened = item.open ? state.draft.items.indexOf(item) : null; },
  // One more or one less. Grams move by 10, or by 50 for a bigger helping, and less than one is a half.
  step(item, value) {
    const q = item.quantity, by = q > 100 || q === 100 && value > 0 ? 50 : 10;
    item.quantity = item.unit === "gram" ? Math.max(10, value > 0 ? (Math.floor(q / by) + 1) * by : (Math.ceil(q / by) - 1) * by) : value > 0 ? Math.floor(q) + 1 : q > 1 ? Math.ceil(q) - 1 : 0.5;
    Object.assign(item, {guessed: false, lastTime: false}); weigh(item); suggestPrice();
  },
  drop: item => { state.draft.items = state.draft.items.filter(i => i !== item); suggestPrice(); },
  closest(item, value) { if (value === "none") Object.assign(item, {options: [], open: true, more: true}); else pickFood(item, item.options[+value]); suggestPrice(); },
  quick(item, value) { Object.assign(item, {quantity: +value, guessed: false}); weigh(item); suggestPrice(); },
  version(item, value) { item.food = versionsOf(item.food)[value]; item.name = item.food.name; item.own = false; (item.food.size ? weigh : nourish)(item); suggestPrice(); },
  pick(item, value) { pickFood(item, FOODS[+value]); item.said ||= item.name; suggestPrice(); },
  "own-name"(item) { const name = item.search.trim(); Object.assign(item, {food: null, options: [], name, said: item.said || name, own: true, search: "", ...Object.fromEntries(NUTRIENTS.map(f => [f, null]))}); }};

document.addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (link && phone) { event.preventDefault(); phone.openLink(link.href); return; }
  const button = event.target.closest("[data-do]");
  if (!button) return;
  const {do: name, value, id} = button.dataset, inItem = button.closest("[data-item]");
  if (!["save", "save-rows", "shortcut", "log-food", "use-goal"].includes(name)) buzz(["mic", "delete", "drop"].includes(name) ? "press" : "tap");  // those two say how it went
  const done = ITEM_ACTIONS[name] && inItem ? ITEM_ACTIONS[name](state.draft.items[inItem.dataset.item], value) : ACTIONS[name](value, id);
  if (done !== false) draw();
  state.opened = null;
});

document.addEventListener("submit", async event => {
  event.preventDefault();
  event.target.sent = true;  // it's being saved, so it isn't put back
  const form = event.target, given = Object.fromEntries(new FormData(form)), what = form.dataset.submit;
  if (what === "read") return read(given.typed || "");
  if (what === "goals") { for (const g of Object.keys(given)) store.goals[g] = +given[g] || null; save(); notice("Goals saved", null, true); buzz("done"); }
  if (what === "budgets") {
    store.budgets = Object.fromEntries(Object.keys(CATEGORIES).map(c => [c, +given[c]]).filter(b => b[1] > 0));
    state.editBudgets = false; save(); notice("Budgets saved", null, true); buzz("done");
  }
  if (what === "recurring") {
    const old = store.recurring.find(r => r.id === form.dataset.id), r = {id: old?.id || newId(), name: given.name.trim(), price: +given.price, category: given.category, every: given.every, from: given.next, n: 0};
    if (old && old.every === r.every && isoDay(dueAt(old)) === r.from) Object.assign(r, {from: old.from, n: old.n});  // same dates as before
    store.recurring = old ? store.recurring.map(x => x === old ? r : x) : [...store.recurring, r];
    state.recur = null; save();
    notice(logRecurring().length ? `Saved, and today's ${rupees(r.price)} is logged` : "Recurring payment saved", null, true); buzz("done");
  }
  const amountOf = v => v === "" || v === undefined ? null : +v;
  if (what === "own-food") {
    const old = store.foods.find(f => f.id === form.dataset.id);
    saveOwnFood({id: old?.id || newId(), name: given.name.trim(), unit: old?.unit || state.ownFood.unit || "serving", serving: old?.serving || state.ownFood.serving || null, grams: +given.grams || null, noPack: false,
      ...Object.fromEntries(SAVED.map(n => [n, given[n] === undefined ? old?.[n] ?? state.ownFood[n] ?? null : amountOf(given[n])])), price: store.tracks === "calories" ? old?.price ?? null : amountOf(given.price), barcode: old?.barcode || state.ownFood.barcode || null, scanned: Boolean(state.ownFood.thenLog)});
    const {thenLog} = state.ownFood, food = OWN.find(f => f.name === given.name.trim());
    state.ownFood = null; notice("Food saved", null, true); buzz("done");
    if (thenLog && food) logPacket(food);
  }
  if (what === "recipe" && countable(state.draft)) {
    const d = state.draft, share = +given.servings > 0 ? 1 / given.servings : 1, weighed = d.items.every(i => i.grams && !i.food?.noWeight);
    const total = f => (MORE.includes(f) ? d.items.some(i => i[f] == null) : d.items.every(i => i[f] === null)) ? null : round1(sum(d.items, i => i[f]) * share);
    const food = saveOwnFood({id: newId(), name: given.name.trim(), unit: "serving", grams: weighed ? round1(sum(d.items, i => i.grams) * share) : null, noPack: false,
      ...Object.fromEntries(SAVED.map(f => [f, total(f)])), price: d.price === null || d.kind === "calories" ? null : Math.round(d.price * share), barcode: null, scanned: false});
    Object.assign(d, {recipe: false, text: food.name, price: d.price === null ? null : Math.round(d.price * share), items: [draftItem({name: food.name, food, options: [food], quantity: 1, unit: "serving"})]});
    notice(`Saved ${food.name} to your foods`, null, true); buzz("done");
  }
  if (what === "balance") { store.balance = {amount: +given.amount, at: Date.now()}; state.move = null; save(); notice("Balance saved", null, true); buzz("done"); }
  if (what === "move") {
    const old = store.moves.find(m => m.id === form.dataset.id), day = new Date(`${given.day}T12:00`).getTime();
    const at = old && isoDay(old.at) === given.day ? old.at : given.day === isoDay(Date.now()) ? Date.now() : Math.min(day, Date.now());
    const who = given.who?.trim(), m = {id: old?.id || newId(), at, type: given.type || state.move.type, price: +given.price, text: given.text?.trim() || "", ...((old?.goal || state.move?.goal) && {goal: old?.goal || state.move.goal}),
      ...(who && {who: people().find(p => p[0].toLowerCase() === who.toLowerCase())?.[0] || who}), ...(old?.from && {from: old.from})};
    if (m.goal) { const held = savedFor(m.goal) - (old ? old.type === "saved" ? old.price : -old.price : 0) + (m.type === "saved" ? m.price : -m.price); if (held < 0) { buzz("wrong"); return notice("That's more than you've put aside."); } }
    const goal = m.goal && store.savings.find(g => g.id === m.goal), was = goal && savedFor(goal.id);
    store.moves = [...store.moves.filter(x => x !== old), m].sort((a, b) => b.at - a.at);
    state.move = null; save(); notice(goal && was < goal.target && savedFor(goal.id) >= goal.target ? `That's all of it. You've saved for ${goal.name}.` : goal ? old ? "Saved" : `${rupees(m.price)} ${m.type === "saved" ? "put aside" : "taken out"}` : old ? "Saved" : `Added ${rupees(m.price)}`, null, true); buzz("done");
  }
  if (what === "category") {
    const old = form.dataset.id, name = categoryName(given.name), taken = Object.keys(CATEGORIES).some(c => c !== old && c.toLowerCase() === name.toLowerCase());  // see also newCategory
    if (!name || taken) { buzz("wrong"); return notice(taken ? `You already have ${name}.` : "Start the name with a letter."); }
    if (old && old !== name) renameCategory(old, name);
    store.categories = old ? store.categories.map(c => c === old ? name : c) : [...store.categories, name];
    applyCategories(); state.category = null; save(); notice("Category saved", null, true); buzz("done");
  }
  if (what === "mess") { keepMess(); notice(`Saved ${WEEK[state.messDay ?? weekday()]}'s menu`, null, true); buzz("done"); }
  if (what === "saving") saveGoal(given, form.dataset.id);
  if (what === "katori") { store.katori = +given.katori || null; learnNames(); save(); notice("Katori saved", null, true); buzz("done"); }
  if (what === "payday") { store.payday = given.payday; state.payday = false; save(); notice("Saved", null, true); buzz("done"); }
  if (what === "label") savePayee(given);
  if (what === "label-name") saveLabelName(form.dataset.id || "", given.name);
  if (what === "password") return unlockStatement(given.password);
  if (what === "spot" || what === "menu") {
    const name = spotName(given.name), old = what === "menu" ? spotNamed(state.spot) : null, taken = spotNamed(name);
    if (!name || taken && taken !== old) { buzz("wrong"); return notice(name ? `You already have ${name}.` : "Give it a name."); }
    if (old) {
      if (old.name !== name) for (const e of [...store.entries, ...store.shortcuts]) if (e.spot === old.name) e.spot = name;
      const lines = given.menu.split("\n").filter(l => l.trim()).length, menu = readMenuText(given.menu);
      Object.assign(old, {name, menu}); state.spot = name;
      notice(menu.length < lines ? `Saved. ${count(lines - menu.length, "line")} had no price, so ${lines - menu.length === 1 ? "it was" : "they were"} left out.` : "Menu saved", null, true);
    } else { store.spots.push({name, menu: []}); notice(`Added ${name}`, null, true); }
    state.spotForm = null; save(); buzz("done");
  }
  if (what === "goal-weight") {
    const kg = round1(+given.kg), problem = weightGoalProblem(kg);
    if (problem) { state.goalForm = {kg, problem}; buzz("wrong"); }
    else { Object.assign(store.goals, {weight: kg, weightFrom: store.weights[0]?.kg ?? null}); state.goalForm = null; save(); notice("Goal saved", null, true); buzz("done"); }
  }
  if (what === "weight") { if (store.goals.weight) store.goals.weightFrom ??= round1(+given.kg); const day = isoDay(Date.now()); store.weights = [{day, kg: round1(+given.kg)}, ...store.weights.filter(w => w.day !== day)]; save(); notice("Weight saved", null, true); buzz("done"); }
  if (what === "calc") { const b = Object.fromEntries(Object.entries(given).map(([k, v]) => [k, ["age", "height", "kg"].includes(k) ? +v : v])); store.body = b; save(); state.calc = {result: workOutGoal(b)}; }
  if (what === "setup") { for (const g of Object.keys(given)) store.goals[g] = +given[g] || null; store.ready = true; save(); ACTIONS.page("ai"); buzz("done"); }
  if (what === "barcode") return foundBarcode(given.code);
  if (what === "semester") { store.semesters = [...new Set([...store.semesters, given.from])].sort(); state.semester = false; save(); notice("New semester started", null, true); buzz("done"); }
  if (what === "key" && given.key.trim()) {
    notice("Testing the key…");
    keepLimits({});
    try {
      await askGemini(given.key.trim(), entryPrompt(), "Entry: 2 samosa 40 rs", ENTRY_SCHEMA);
      keepGeminiKey(given.key.trim()); notice(phone?.web ? "The key works. It's saved in this browser." : "The key works. It's saved on this phone.");
    } catch (error) {
      if (/accept/.test(error.message)) return notice("Gemini didn't accept this key. Copy it again and make sure all of it is there.");
      keepGeminiKey(given.key.trim()); notice(`Saved, but not tested. ${error.message}`);
    }
  }
  draw();
});

document.addEventListener("input", event => {
  if (event.target.form) event.target.form.sent = false;
  if (["date", "time"].includes(event.target.type)) showDay(event.target);
  const {name, value} = event.target;
  if (name === "typed") { state.typed = value; grow(event.target); event.target.form.classList.toggle("has-text", Boolean(value.trim())); }
  if (name === "text" && state.draft) state.draft.text = value;
  if (name === "split" && state.draft) { Object.assign(state.draft, {split: value, ways: null}); $(".owing").innerHTML = splitRows(state.draft); const names = namesIn(value).map(n => n.toLowerCase()); $(".counted").hidden = names.length > 0;
    for (const chip of document.querySelectorAll(".known button")) chip.setAttribute("aria-pressed", names.includes(chip.dataset.value.toLowerCase())); $(".split").textContent = splitNote(state.draft); }
  if (name === "share" && state.draft) {  // the others' equal shares follow
    const d = state.draft, mine = event.target.dataset.who;
    d.shares = {...d.shares};
    if (value === "" || !(+value >= 0)) delete d.shares[mine]; else d.shares[mine] = Math.min(+value, MOST);
    for (const box of document.querySelectorAll('[name="share"]')) if (box !== event.target && d.shares[box.dataset.who] === undefined) box.value = shareOf(d, box.dataset.who);
    $(".split").textContent = splitNote(d);
  }
  if (name === "query") { Object.assign(state, {query: value, shown: 15}); $(".found").innerHTML = found(); }
  if (name === "search") {  // only the list below the box changes, so typing isn't interrupted
    const box = event.target.closest("[data-item]"), item = state.draft.items[box.dataset.item];
    item.search = value; item.more = true;
    box.querySelector(".results").innerHTML = results(item);
  }
});

document.addEventListener("change", event => {
  const {name, value} = event.target, d = state.draft, box = event.target.closest("[data-item]");
  const row = event.target.closest("[data-row]");
  if (row) { const r = state.file.rows[+row.dataset.row]; r[name] = value; r.on = r.changed = true; return setTimeout(drawKeepingFocus, 0); }
  if (event.target.closest("form") || ["search", "typed", "text", "split", "share"].includes(name)) return;
  const amountGiven = value === "" || !(+value >= 0) ? null : Math.min(+value, box ? 99999 : MOST);
  if (name === "day") state.day = value ? Math.min(new Date(`${value}T04:00`).getTime(), dayStart()) : null;
  else if (name === "price") { d.price = amountGiven; d.suggested = null; }
  else if (name === "category") { d.sorting = value === NEW; if (d.sorting) setTimeout(() => setTimeout(() => $('[name="new-category"]')?.focus(), 0), 0); else d.category = value; }
  else if (name === "new-category") newCategory(d, value);
  else if (name === "method") d.method = value || null;
  else if (name === "spot") { d.spot = value || null; suggestPrice(); }
  else if (name === "label") pickLabel(d, value);
  else if (name === "new-label") typeLabel(d, value);
  else if (name === "kind") ACTIONS.kind(value);
  else if (name === "set-meal") d.meal = value;
  else if (name === "date" || name === "time") {
    const [day, time] = [$('[name="date"]').value || isoDay(d.at), $('[name="time"]').value || "12:00"];
    d.at = Math.min(new Date(`${day}T${time}`).getTime(), Date.now());
  } else if (box) {
    const item = d.items[box.dataset.item];
    item.more = box.querySelector("details").open;
    if (name === "quantity") { Object.assign(item, {quantity: amountGiven || null, guessed: false, lastTime: false}); weigh(item); }
    else if (name === "unit") {
      const [each] = unitWeight(item.food, value);  // switching between grams and portions keeps the weight
      if (item.grams && (value === "gram" || item.unit === "gram")) item.quantity = value === "gram" ? item.grams : Math.max(Math.round(item.grams / each * 2) / 2, 0.5);
      item.unit = value; item.lastTime = false; weigh(item);
    } else if (name === "grams") { const before = item.grams; Object.assign(item, {grams: amountGiven, typical: false, guessed: false}); nourish(item, before); }
    else if (SAVED.includes(name)) { item[name] = amountGiven; item.own = true; }
    if (["quantity", "unit"].includes(name)) suggestPrice();
  } else return;
  // Wait for the tap that ended the typing: drawing now would remove the button under the finger
  setTimeout(drawKeepingFocus, 0);
});

// Keep the details open or closed when the screen is drawn again
document.addEventListener("toggle", ({target}) => {
  const box = target.closest?.("[data-item]");
  if (box) { const item = state.draft.items[box.dataset.item]; if (target.open && !item.more) reveal(target); item.more = target.open; }
  else if (target.classList?.contains("when") && state.draft) { if (target.open && !state.draft.when) reveal(target); state.draft.when = target.open; }
}, true);

// The box to type in gives its place back to Speak when it's left empty
document.addEventListener("focusout", event => {
  if (event.target.name === "typed") setTimeout(() => { if (state.typing && !state.typed.trim() && !state.draft && $('[name="typed"]') && document.activeElement?.name !== "typed") { state.typing = false; drawKeepingFocus(); } }, 120);
});

let pressing = false;
document.addEventListener("pointerdown", () => { pressing = true; }, true);
for (const end of ["click", "pointercancel"]) document.addEventListener(end, () => { pressing = false; }, true);
document.addEventListener("pointerup", () => setTimeout(() => { pressing = false; }, 60), true);
function drawKeepingFocus() {
  if (pressing) return void setTimeout(drawKeepingFocus, 80);
  const now = document.activeElement, item = now?.closest?.("[data-item]")?.dataset.item, name = now?.name;
  draw();
  if (name) $(`${item === undefined ? "" : `[data-item="${item}"] `}[name="${name}"]`)?.focus({preventScroll: true});
}

document.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey && event.target.name === "typed") { event.preventDefault(); read(event.target.value); }
  if (event.key === "Enter" && event.target.name === "query") event.target.blur();  // puts the keyboard away
});

// ---- Files and the Android side ----

function asCsv() {
  const cellOf = v => { const s = String(v ?? ""); const safe = /^[=+\-@\t]/.test(s) && isNaN(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
  const rows = [["Date", "Time", "What", "Category", "Paid (INR)", "Paid with", "Calories", "Protein (g)", "Carbs (g)", "Fat (g)", "Fibre (g)", "Sugar (g)", "Place", "Label"], ...store.entries.map(e =>
    [isoDay(e.at), new Date(e.at).toTimeString().slice(0, 5), titleOf(e), e.category, e.price, e.method, ...MACROS.map(f => e.items.length ? round1(sum(e.items, i => i[f])) : ""), ...MORE.map(f => e.items.some(i => nutrientOf(i, f) !== null) ? round1(sum(e.items, i => nutrientOf(i, f))) : ""), e.spot, labelOf(e)])];
  return "\ufeff" + rows.map(r => r.map(cellOf).join(",")).join("\r\n");
}

function saveFile(name, text, type) {
  if (phone) phone.saveFile(name, text, type); else notice("Saving files works in the installed app.");
  return false;
}

// A home screen widget was tapped: speak, money or food
function openFrom(what) {
  if (broken) return;
  if (state.draft) return notice("Save or discard this entry first.");
  if (state.listening || state.busy) return;
  if (what.startsWith("cut:")) { ACTIONS.page("ai"); ACTIONS.shortcut("", what.slice(4)); return draw(); }
  ACTIONS.page({speak: "ai", health: "settings"}[what] || what);
  if (what === "health") state.open = ["health"];
  if (what === "speak") { store.ready = true; ACTIONS.mic(); }
  draw();
}

// Called by MainActivity. what: open, partial, level, heard, listen-failed, mic-blocked, voice-offline, file, saved or failed
window.fromPhone = (what, text) => {
  if (what === "open") openFrom(text);
  if (what === "google") { const answer = phoneAnswer; phoneAnswer = null; answer?.(JSON.parse(text)); }
  if (what === "partial" && state.listening) { state.typed = text; const live = $(".live"); if (live && text) { live.textContent = text; live.classList.remove("waits"); } }
  if (what === "level") $(".levels")?.style.setProperty("--level", Math.min(1, Math.max(0, (+text + 2) / 12)).toFixed(2));  // Android gives about -2 to 10
  if (what === "heard" && state.listening) { buzz("tap"); state.listening = false; read(text); }
  const trouble = {"listen-failed": "unclear", "mic-blocked": "blocked", "voice-offline": "offline", "no-key": "blocked"}[what];
  if (trouble) { buzz("wrong"); state.listening = false; if (!state.draft) state.trouble = {kind: trouble, text, key: what === "no-key"}; draw(); }
  if (what === "saved" || what === "failed") notice(text);
  if (what === "backup-on") { backedUp = null; backUp(); notice("Automatic backup is on", null, true); draw(); }
  if (what === "lock") { notice(`The lock is ${text}`, null, true); draw(); }
  if (what === "backup-done" && state.page === "settings" && !state.draft && document.activeElement?.tagName !== "INPUT") draw();
  if (what === "picture") usePicture(text);
  if (what === "statement") openStatement(text);
  if (what === "health") fromHealth(JSON.parse(text));
  if (what === "update") fromUpdates(JSON.parse(text));
  if (what === "file") {
    let mended = false;
    try { if (broken) { readBackup(text); startOver(); mended = true; } const n = restore(text); logRecurring(); notice(mended ? `Restored ${n} ${n === 1 ? "entry" : "entries"}. Turn automatic backup on again in Settings.` : n ? `Restored ${n} ${n === 1 ? "entry" : "entries"}` : "Everything in that backup is already here."); }
    catch { notice("That file isn't an easyTrack backup."); }
    draw();
  }
};

// The phone's back button. Returns false when there's nowhere to go back to, so the app closes.
window.goBack = () => {
  if (sheetBox.open) { sheetBox.close(); return true; }
  if (broken) return false;
  const up = UP[state.page], menu = state.page === "scan" && state.scanFor, before = trail.at(-1), hidden = {calories: "money", money: "food"}[store.tracks];
  if (state.draft) leaveDraft(); else if (menu) { if (menu === "mess") ACTIONS.page("mess"); else ACTIONS.spot("", menu); } else if (["ai", "meal"].includes(state.page) && state.typing && !state.typed.trim()) state.typing = false; else if (before && tabOf(before.page) !== hidden && (before.page !== "spot" || spotNamed(before.spot))) {
    trail.pop();
    ACTIONS.page(before.page); Object.assign(state, {spot: before.spot, labelled: before.label, bowl: before.bowl, day: before.day ?? null, month: before.month, scrollTo: before.top, reply: before.reply, query: before.query, ...(before.list && {list: before.list})});
    if (before.pick) ACTIONS.pick(before.pick);
  } else if (state.pick) state.pick = null; else if (up) ACTIONS.page(up); else if (state.page !== "ai") ACTIONS.page("ai"); else return false;
  here = null;  // what was just left isn't a page to return to
  draw();
  return true;
};

// Android can close the app while it's in the background. What was being checked or typed is kept for half a day.
const foodKey = f => f && [f.name, f.source, f.brand];
const foodFrom = key => key && (FOODS.find(f => f.name === key[0] && f.source === key[1] && f.brand === key[2]) || foodNamed(key[0], key[1])) || null;
function keepDraft() {
  const d = state.draft;
  if (!d && !state.typed.trim()) return keepDraftText("");
  const pack = i => ({...i, food: foodKey(i.food), options: i.options.map(foodKey)});
  try {
    keepDraftText(JSON.stringify({at: Date.now(), typed: state.typed, page: state.page, draft: d && {...d, menu: d.menu?.map(pack), items: d.items.map(i => d.menu?.includes(i) ? d.menu.indexOf(i) : pack(i))}}));
  } catch (error) { console.log("draft not kept:", error); }
}
function bringDraft() {
  const text = draftText();
  if (text) keepDraftText("");
  try {
    const {at, typed, page, draft: d} = JSON.parse(text || "{}"), open = i => ({...i, food: foodFrom(i.food), options: i.options.map(foodFrom).filter(Boolean)});
    if (!(Date.now() - at < 43200000)) return;
    if (!d) { state.typed = typed; return; }
    const menu = d.menu?.map(open);
    Object.assign(state, {page: page === "scan" ? "ai" : page, draft: {...d, ...(menu && {menu}), items: d.items.map(i => typeof i === "number" ? menu[i] : open(i))}});
  } catch (error) { console.log("draft not brought back:", error); }
}

function newDay() {
  if (openedSync && signedIn()) { openedSync = null; syncNow().then(() => { newDay(); synced(); }); return; }  // another device may have logged them already
  const names = logRecurring();
  if (names.length) notice(names.length > 2 ? `Logged ${names.length} recurring payments` : `Logged ${names.join(" and ")}`);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { keepDraft(); backUp(); stopCamera(); } else if (state.page === "scan") { if (state.scan?.kind === "blocked") state.scan = null; runCamera(); }
  if (!document.hidden) { if (["installing", "asked"].includes(updates.step)) updates.step = "ready"; checkUpdates(); }  // still here, so it wasn't installed
  if (!document.hidden && !state.draft && document.activeElement?.tagName !== "INPUT") { openedSync = true; newDay(); draw(); } else if (cloud.waits) syncNow();
});

newDay();
bringDraft();
draw();
if (unread) notice(`${count(unread, "saved item")} couldn't be read. The rest of your log is here.`);
if (backupState().failed && state.page !== "setup") notice("The last backup didn't work. Choose the place again in Settings.");
sayUpdated();
checkUpdates();
