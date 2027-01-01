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
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.7-4.7"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 8.5v7M11 8.5v7M13.5 8.5v7M16 8.5v7"/>',
  minus: '<path d="M5 12h14"/>', camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2.5h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.5"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', add: '<path d="M12 5v14M5 12h14"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H4.5M16 13.5h.01"/>',
  food: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2 0-3-2-3-5.5S15.5 3 17 3z"/>', logo: '<path d="M6 19v-5M12 19V9M18 19V5"/>',
  down: '<path d="M5 9l7 7 7-7"/>', up: '<path d="M5 15l7-7 7 7"/>', check: '<path d="M5 12.5l5 5 9-11"/>',
  blocked: '<path d="M4 4l16 16M9 9.5V12a3 3 0 0 0 4.5 2.6M15 11V6a3 3 0 0 0-5.7-1.3M6 11.5a6 6 0 0 0 9.5 4.9M18 11.5a6 6 0 0 1-.5 2.4M12 17.5V21"/>',
  offline: '<path d="M4 4l16 16M7.5 9A5 5 0 0 0 7 19h11M10 6.3A5.5 5.5 0 0 1 17.4 11 4 4 0 0 1 20.5 17"/>',
  unclear: '<path d="M12 7v6M12 17h.01"/><circle cx="12" cy="12" r="9"/>'};

const state = {page: broken ? "broken" : store.ready || store.entries.length ? "ai" : "setup", typed: "", busy: false, listening: false, trouble: null, draft: null, day: null, shown: 15, editShortcuts: false, query: "", month: 0, editBudgets: false, recur: null, ownFood: null, editFoods: false, move: null, scan: null, person: null, category: null, calc: null, semester: false, spot: null, spotForm: null, messDay: null, scanFor: null, file: null, payday: false};
const phone = window.Phone || null;  // the Android side: voice and files. Missing when opened in a browser.

const $ = selector => document.querySelector(selector);
const esc = text => String(text ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const fmt = (n, places = 0) => n.toLocaleString("en-IN", {maximumFractionDigits: places});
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

function week(valueOf, show) {
  const days = [...Array(7)].map((_, n) => {
    const from = dayStart(Date.now(), n - 6), to = dayStart(Date.now(), n - 5);
    return [from, valueOf(between(from, to))];
  });
  const most = Math.max(...days.map(d => d[1]), 1);
  return `<ol class="week">${days.map(([at, value], n) => `<li class="${n === 6 ? "lit" : ""}"><i><u style="height:${100 * value / most}%"></u></i>
    <b>${show(value)}</b>${n === 6 ? "Today" : new Date(at).toLocaleDateString("en-IN", {weekday: "short"})}</li>`).join("")}</ol>`;
}

const bars = rows => `<div class="shares">${rows.map(([name, value, share, note, over]) => `<div><span>${esc(name)}${note ? `<small>${esc(note)}</small>` : ""}</span><b>${esc(value)}</b>
  <i class="${over ? "over" : ""}"><u style="width:${Math.min(100, 100 * share)}%"></u></i></div>`).join("")}</div>`;

const field = (label, name, value, extra = "") => `<label>${esc(label)}<input name="${name}" type="number" inputmode="decimal" min="0" step="any"
  value="${value ?? ""}" ${extra}></label>`;
const select = (label, name, options, chosen) => `<label>${esc(label)}<select name="${name}">${options.map(([value, text]) =>
  `<option value="${esc(value)}" ${value === chosen ? "selected" : ""}>${esc(text)}</option>`).join("")}</select></label>`;

// ---- Pages ----

function drawTop() {
  const tabs = [["money", "Money", "wallet"], ["ai", "Add", "add"], ["food", "Food", "food"]].filter(([id]) => id !== {calories: "money", money: "food"}[store.tracks]);
  $("#top").innerHTML = `<div class="name">${icon("logo")}<span>easyTrack</span>
    ${state.draft || ["search", "setup", "broken"].includes(state.page) ? "" : `<button class="plain" data-do="search" aria-label="Search">${icon("search")}</button>`}
    ${state.draft || ["settings", "setup", "broken"].includes(state.page) ? "" : `<button class="plain" data-do="page" data-value="settings" aria-label="Settings">${icon("gear")}</button>`}</div>`;
  // No tabs while an entry is being checked, so a stray tap can't throw it away
  const bar = $("#tabs"), at = tabs.findIndex(([id]) => id === state.page), ids = state.draft || ["setup", "broken"].includes(state.page) ? "" : tabs.map(t => t[0]).join();
  if (bar.dataset.tabs !== ids) {  // otherwise the bar stays as it is, so its marker can slide
    bar.dataset.tabs = ids;
    bar.innerHTML = ids && `<div>${tabs.map(([id, name, sign]) => `<button data-do="page" data-value="${id}"><i>${icon(sign)}</i>${name}</button>`).join("")}<u></u></div>`;
  }
  if (!ids) return;
  for (const button of bar.querySelectorAll("button")) button.setAttribute("aria-current", button.dataset.value === state.page ? "page" : "false");
  Object.assign(bar.querySelector("u").style, {width: `${100 / tabs.length}%`, transform: `translateX(${100 * Math.max(at, 0)}%)`, opacity: at < 0 ? 0 : 1});
}

// The tabs would sit on top of the keyboard, so hide them while it's open: the page is then much shorter than it was
let tallest = innerHeight, wide = innerWidth;
window.addEventListener("resize", () => {
  if (innerWidth !== wide) [tallest, wide] = [innerHeight, innerWidth];
  tallest = Math.max(tallest, innerHeight);
  document.body.classList.toggle("keyboard", innerHeight < tallest * 0.75);
});

function aiPage() {
  const today = between(dayStart()), eaten = foodsIn(today), spent = ownMoney(between(monthStart()));
  const kcal = sum(eaten, i => i.kcal), month = sum(spent, e => e.price), common = commonEntries();
  const left = store.goals.budget - month, both = store.tracks === "both";
  return `${composer()}
    <section class="panel"><div class="head bare"><h2>Today</h2>${store.goals.kcal || store.goals.budget ? "" : `<button class="link" data-do="page" data-value="settings">Set goals</button>`}</div>
    ${strip([
      ...(store.tracks !== "money" ? [cell("Calories", fmt(kcal), (both && store.goals.kcal && kcal <= store.goals.kcal ? `${fmt(store.goals.kcal - kcal)} left` : leftOf(kcal, store.goals.kcal, fmt, count(eaten.length, "food"))) + (both ? `, ${fmt(sum(eaten, i => i.protein_g))} g protein` : ""), kcal, store.goals.kcal)] : []),
      ...(store.tracks === "calories" ? [cell("Protein", `${fmt(sum(eaten, i => i.protein_g))} g`, macroShare(eaten, "protein_g"))] : []),
      ...(store.tracks !== "calories" ? [cell("Spent", rupees(sum(ownMoney(today), e => e.price)), (!both ? count(ownMoney(today).length, "purchase") :
        store.goals.budget ? `${rupees(Math.abs(left))} ${left >= 0 ? "left" : "over budget"} in ${monthName()}` : `${rupees(month)} in ${monthName()}`) + (onSU(today) ? `, and ${rupees(onSU(today))} on ${feesName()}` : ""), month, both && store.goals.budget)] : []),
      ...(store.tracks === "money" ? [cell(`Spent in ${monthName()}`, rupees(month), leftOf(month, store.goals.budget, rupees, count(spent.length, "purchase")), month, store.goals.budget)] : [])])}</section>
    ${messLine()}${panel("Commonly used", common.length ? "Tap to edit and log" : "", common.length ? common.map(e => {
      const kcals = e.kind !== "money" && sum(e.items, i => i.kcal) ? `${fmt(sum(e.items, i => i.kcal))} kcal` : "", paid = e.kind !== "calories" && e.price ? rupees(e.price) : "";
      return line(titleOf(e), paid ? kcals : "", paid || kcals, e.id, "again");
    }).join("") : `<p class="note">What you log most often shows up here, so you can log it again in one tap.</p>`)}`;
}

// The box to speak or type in. It looks different while it listens, while it reads, and when something went wrong.
function composer() {
  if (state.listening) return `<section class="composer listening"><div class="doing"><b class="levels" aria-hidden="true">${"<u></u>".repeat(7)}</b>
      <p role="status">Listening<small>Speak now</small></p></div>
    <p class="live" aria-live="polite">${esc(state.typed)}</p><button class="main go speak" data-do="mic">${icon("stop")}Done</button></section>`;
  if (state.busy) return `<section class="composer"><div class="doing"><b class="dots" aria-hidden="true"><u></u><u></u><u></u></b>
      <p role="status">Reading<small>Finding foods and prices</small></p></div><p class="live">${esc(state.typed)}</p></section>`;
  const wrong = state.trouble, asks = state.meal ? state.meal === "Late night" ? "What did you have late at night?" : `What did you have for ${state.meal.toLowerCase()}?` : ASKS[store.tracks][0];
  return `<section><h1>${asks}</h1>
    <form class="composer${state.typed.trim() ? " has-text" : ""}" data-submit="read"><textarea name="typed" rows="1" enterkeyhint="send" placeholder="Type here"
      aria-label="${asks}">${esc(state.typed)}</textarea>
      <div><button type="button" class="main go speak" data-do="mic">${icon("mic")}Speak</button>
      <button type="button" class="barcode" data-do="page" data-value="scan" aria-label="Scan a packet">${icon("scan")}</button>
      <button class="send" aria-label="Read what I typed">${icon("send")}</button></div></form>
    ${wrong ? `<div class="trouble ${wrong.kind}" role="alert"><b>${icon(wrong.kind)}</b><p>${esc(wrong.text)}${wrong.kind === "blocked" && phone ?
      ` <button class="link" data-do="mic-settings">Open settings</button>` : ""}</p></div>` : ""}
</section>`;
}

const PER_GRAM = {protein_g: 4, carbs_g: 4, fat_g: 9};
// Reaching a protein goal is good, so only carbs and fat can go over
function macroCell(name, eaten, f, goal, colour) {
  const had = sum(eaten, i => i[f]), grams = n => `${fmt(n)} g`, done = f === "protein_g" && goal && had >= goal;
  return cell(name, grams(had), done ? `Goal of ${grams(goal)} reached` : goal ? leftOf(had, goal, grams) : macroShare(eaten, f), done ? goal : had, goal, colour);
}
function macroShare(items, name) {
  const all = sum(Object.keys(PER_GRAM), f => sum(items, i => i[f]) * PER_GRAM[f]);
  return all ? `${Math.round(100 * sum(items, i => i[name]) * PER_GRAM[name] / all)}% of calories` : "Nothing yet";
}

function moneyPage() {
  const all = purchases(store.entries), own = ownMoney(store.entries), month = own.filter(e => e.at >= monthStart()), last7 = own.filter(e => e.at >= dayStart(Date.now(), -6));
  const today = own.filter(e => e.at >= dayStart()), spent = sum(month, e => e.price), inWeek = sum(last7, e => e.price);
  return `<div class="title"><h1>Money</h1><button class="main" data-do="new" data-value="money">${icon("add")}Add purchase</button></div>
    ${strip([cell(monthName(), rupees(spent), leftOf(spent, store.goals.budget, rupees, count(month.length, "purchase")), spent, store.goals.budget),
      cell(`${feesName()} this semester`, rupees(semesters()[0][2]), "On your fees"), cell("Today", rupees(sum(today, e => e.price)), count(today.length, "purchase")),
      safeCell() || cell("Last 7 days", rupees(inWeek), `${rupees(Math.round(inWeek / 7))} a day`)])}
    ${suPanel()}
    ${shows("balance") ? balancePanel(month) : ""}
    ${shows("spots") ? spotsPanel() : ""}
    ${panel("Last 7 days", "", week(entries => sum(ownMoney(entries), e => e.price), brief))}
    ${panel("Shortcuts", store.shortcuts.length ? `<button class="link" data-do="edit-shortcuts">${state.editShortcuts ? "Done" : "Edit"}</button>` : "",
      `${store.shortcuts.length ? `<div class="cards">${store.shortcuts.map(s => `<button class="card" data-do="${state.editShortcuts ? "drop-shortcut" : "shortcut"}" data-id="${esc(s.id)}">
        <small>${state.editShortcuts ? "Tap to remove" : esc([s.category, s.method].filter(Boolean).join(" · "))}</small><b>${esc(s.name)}</b><span>${rupees(s.price)}</span></button>`).join("")}</div>` :
        `<p class="note">Save something you pay for often, then log it in one tap.</p>`}
      <details><summary>Add a shortcut</summary><form class="grid" data-submit="shortcut"><label class="wide">Name<input name="name" required maxlength="100" placeholder="Auto to college"></label>
        ${field("Price (₹)", "price", null, "required")}${select("Category", "category", categories(), "Travel")}
        <div class="wide">${select("Paid with", "method", payments(), "")}</div>
        <button class="main wide">Add shortcut</button></form></details>`)}
    ${budgetsPanel(month)}
    ${own.length ? monthsPanel(own) : ""}
    ${recurringPanel()}
    ${shows("people") ? peoplePanel() : ""}
    ${statementPanel()}
    ${panel("Purchases", count(all.length, "purchase"), all.length ? all.slice(0, state.shown).map(e =>
      line(titleOf(e), `${byOthers(e) ? `${e.method} · ` : ""}${e.spot || e.category} · ${dayName(e.at)}, ${clock(e.at)}`, rupees(e.price), e.id)).join("") +
      (all.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : "") : `<p class="note">Nothing bought yet. Say or type a purchase on the Add page, and it shows up here.</p>`)}`;
}

const inCategory = (entries, category) => sum(entries.filter(e => e.category === category), e => e.price);
const payments = () => [["", "Not set"], ...METHODS.map(m => [m, m])];
const categories = () => Object.keys(CATEGORIES).map(c => [c, c]);

function budgetsPanel(month) {
  const set = Object.entries(store.budgets), total = sum(set, b => b[1]), {budget} = store.goals;
  if (state.editBudgets) return panel("Budgets", "", `<form class="grid" data-submit="budgets"><p class="note wide">What you want to spend at most in a month. Leave a category empty for no limit.</p>
      ${Object.keys(CATEGORIES).map(c => field(`${c} (₹)`, c, store.budgets[c])).join("")}
      <button class="main go wide">Save budgets</button><button type="button" class="wide" data-do="budgets">Cancel</button></form>`);
  return panel("Budgets", `<button class="link" data-do="budgets">${set.length ? "Edit" : "Set budgets"}</button>`, !set.length ? `<p class="note">Set a monthly limit for each category, and see what's left of it here.</p>` :
    bars(set.map(([name, most]) => { const paid = inCategory(month, name); return [name, rupees(paid), paid / most, leftOf(paid, most, rupees), paid > most]; })) +
    (budget && total > budget ? `<p class="note">These add up to ${rupees(total)}, more than your monthly budget of ${rupees(budget)}.</p>` : ""));
}

// "₹320 less", or "The same"
function change(now, before) {
  const by = Math.round((now - before) * 100) / 100;
  return by ? `${rupees(Math.abs(by))} ${by > 0 ? "more" : "less"}` : "The same";
}

// Six months side by side. Tapping one shows where its money went, next to the month before it.
function monthsPanel(all) {
  const at = state.month, inMonth = n => all.filter(e => e.at >= monthStart(n) && e.at < monthStart(n + 1)), paid = list => sum(list, e => e.price);
  const last = -6 * Math.floor(-at / 6), months = [...Array(6)].map((_, n) => [last - 5 + n, paid(inMonth(last - 5 + n))]), most = Math.max(...months.map(m => m[1]), 1);
  const entries = between(monthStart(at), monthStart(at + 1)), su = onSU(entries), parents = sum(purchases(entries).filter(e => e.method === "Parents"), e => e.price), now = inMonth(at), whole = inMonth(at - 1);
  // This month isn't over, so it's compared with the same days of the month before
  const before = at ? whole : whole.filter(e => e.at < monthStart(-1) + Date.now() - monthStart());
  const rows = Object.keys(CATEGORIES).map(c => [c, inCategory(now, c), inCategory(before, c)]).filter(r => r[1] || r[2]).sort((a, b) => b[1] - a[1]);
  const than = paid(now) === paid(before) ? "as" : "than";
  return panel("By month", "", `<div class="days month"><button data-do="month" data-value="${at - 1}" aria-label="Month before" ${monthStart(at) <= all.at(-1).at ? "disabled" : ""}>${icon("left")}</button>
      <p role="status">${monthName(at)} ${new Date(monthStart(at)).getFullYear()}<b data-count="month">${rupees(paid(now))}</b></p>
      <button data-do="month" data-value="${at + 1}" aria-label="Month after" ${at >= 0 ? "disabled" : ""}>${icon("right")}</button></div>
    <ol class="week months">${months.map(([n, value]) => `<li class="${n === at ? "lit" : ""}"><button data-do="month" data-value="${n}" aria-pressed="${n === at}" aria-label="${monthName(n)}, ${rupees(value)}"><i><u style="height:${100 * value / most}%"></u></i>
      <b>${brief(value)}</b>${new Date(monthStart(n)).toLocaleDateString("en-IN", {month: "short"})}</button></li>`).join("")}</ol>
    ${whole.length ? `<p>${change(paid(now), paid(before))} ${than} ${at ? `in ${monthName(at - 1)}` : `at this point in ${monthName(-1)}`}.</p>` : ""}
    ${rows.length ? bars(rows.map(([name, value, old]) => [name, rupees(value), value / (rows[0][1] || 1), whole.length ? change(value, old) : ""])) : `<p class="note">Nothing bought in ${monthName(at)}.</p>`}
    ${now.some(e => e.method) ? `<p class="note">${[...METHODS.map(m => [m, paid(now.filter(e => e.method === m))]), ["Not set", paid(now.filter(e => !e.method))]].filter(m => m[1]).map(([m, n]) => `${m} ${rupees(n)}`).join(" · ")}</p>` : ""}
    ${su ? `<p class="note">${rupees(su)} more went on ${feesName()}.</p>` : ""}
    ${parents ? `<p class="note">Your parents paid ${rupees(parents)} more.</p>` : ""}
    ${now.length || su ? `<button class="link start" data-do="search" data-value="${monthName(at)} ${new Date(monthStart(at)).getFullYear()}">See every entry from ${monthName(at)}</button>` : ""}`);
}

function recurringPanel() {
  const form = r => `<form class="grid edit" data-submit="recurring" data-id="${esc(r.id || "")}"><label class="wide">Name<input name="name" required maxlength="100" value="${esc(r.name || "")}"></label>
      ${field("Price (₹)", "price", r.price, "required")}${select("Category", "category", categories(), r.category || "Bills")}
      ${select("Repeats", "every", Object.entries(EVERY).map(([id, e]) => [id, e.name]), r.every || "month")}
      <label>Next payment<input type="date" name="next" required min="${isoDay(Date.now())}" value="${isoDay(r.id ? dueAt(r) : Date.now())}"></label>
      <button class="main go wide">Save</button><button type="button" ${r.id ? "" : `class="wide"`} data-do="recur">Cancel</button>${r.id ? `<button type="button" class="danger" data-do="drop-recurring" data-id="${esc(r.id)}">Remove</button>` : ""}</form>`;
  const monthly = sum(store.recurring, r => r.price * (EVERY[r.every].days ? 365 / 12 / EVERY[r.every].days : 1 / EVERY[r.every].months));
  return panel("Recurring payments", store.recurring.length ? `About ${rupees(Math.round(monthly))} a month` : "", `${store.recurring.length ? "" : `<p class="note">Rent, recharges and subscriptions are logged on their date by themselves.</p>`}
    ${[...store.recurring].sort((a, b) => dueAt(a) - dueAt(b)).map(r => state.recur === r.id ? form(r) :
      line(r.name, `${EVERY[r.every].name}, next ${new Date(dueAt(r)).toLocaleDateString("en-IN", {day: "numeric", month: "short"})}`, rupees(r.price), r.id, "recur")).join("")}
    ${state.recur === "new" ? form({}) : `<button class="link more" data-do="recur" data-id="new">${icon("add")}Add a recurring payment</button>`}`);
}

function searchPage() {
  return `<section><h1>Search</h1><input type="search" name="query" value="${esc(state.query)}" autocomplete="off" enterkeyhint="search" aria-label="Search your entries" placeholder="Name, category or month"></section>
    <section class="panel found" aria-live="polite">${found()}</section>`;
}

function found() {
  if (!state.query.trim()) return "";
  const list = findEntries(state.query), kcalOf = e => sum(e.items, i => i.kcal), paid = sum(purchases(list), e => e.price), kcal = sum(list, kcalOf);
  if (!list.length) return `<p class="note">Nothing found for “${esc(state.query.trim())}”.</p>`;
  const money = store.tracks !== "calories", food = store.tracks !== "money";
  return `<p class="note">${[`${list.length} ${list.length === 1 ? "entry" : "entries"}`, money && paid && rupees(paid), food && kcal && `${fmt(kcal)} kcal`].filter(Boolean).join(" · ")}</p>
    ${list.slice(0, state.shown).map(e => {
      const cost = money && e.kind !== "calories" && e.price !== null ? rupees(e.price) : "", energy = food && kcalOf(e) ? `${fmt(kcalOf(e))} kcal` : "";
      return line(titleOf(e), [e.kind !== "calories" && byOthers(e) && e.method, e.spot, e.items[0]?.meal || !e.spot && e.category, dayName(e.at), cost && energy].filter(Boolean).join(" · "), cost || energy, e.id);
    }).join("")}
    ${list.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : ""}`;
}

function foodPage() {
  const today = dayStart(), day = state.day ?? today, entries = between(day, dayStart(day, 1)).filter(e => e.items.length), eaten = foodsIn(entries);
  const kcal = sum(eaten, i => i.kcal), unknown = eaten.filter(i => i.kcal === null).length, value = proteinForMoney(between(dayStart(Date.now(), -29)));
  const colours = {protein_g: "#fafafa", carbs_g: "#a6a6ad", fat_g: "#6b6b75"};
  return `<div class="title"><h1>Food</h1><button class="main" data-do="new" data-value="calories">${icon("add")}Add food</button></div>
    <div class="days"><button data-do="day" data-value="-1" aria-label="Day before">${icon("left")}</button>
      <input type="date" name="day" aria-label="Day" value="${logDay(day)}" max="${logDay(today)}">
      <button data-do="day" data-value="1" aria-label="Day after" ${day >= today ? "disabled" : ""}>${icon("right")}</button></div>
    ${strip([cell("Calories", fmt(kcal), leftOf(kcal, store.goals.kcal, fmt, count(eaten.length, "food")), kcal, store.goals.kcal),
      ...[["Protein", "protein_g", "protein"], ["Carbs", "carbs_g", "carbs"], ["Fat", "fat_g", "fat"]].map(([name, f, g]) => macroCell(name, eaten, f, store.goals[g], colours[f]))])}
    ${kcal ? `<div class="macros">${Object.entries(colours).map(([f, c]) => `<i style="background:${c};flex:${sum(eaten, i => i[f]) * PER_GRAM[f]}"></i>`).join("")}</div>` : ""}
    ${unknown ? `<p class="note">${count(unknown, "food")} ${unknown === 1 ? "has" : "have"} no calories yet, so the real total is higher.</p>` : ""}
    ${MEALS.map(meal => {
      const rows = [...entries].reverse().flatMap(e => e.items.filter(i => i.meal === meal).map(i => [e, i]));
      return rows.length ? panel(meal, `${fmt(sum(rows, r => r[1].kcal))} kcal${day === today ? "" : ` <button class="link" data-do="copy-meal" data-id="${day}" data-value="${meal}">Log it today</button>`}`, rows.map(([e, i]) =>
        line(i.name, `${amountAndWeight(i)} · ${clock(e.at)}`, i.kcal === null ? "no calories" : `${fmt(i.kcal)} kcal`, e.id)).join("")) :
        day === today ? `<section class="panel empty"><h2>${meal}</h2><span>${messAt(meal) ? `<button class="link" data-do="mess-meal" data-value="${meal}">Mess ${meal.toLowerCase()}</button>` :
          mealsOn(dayStart(today, -1), meal).length ? `<button class="link" data-do="copy-meal" data-id="${dayStart(today, -1)}" data-value="${meal}">Same as yesterday</button>` : ""}<button class="link" data-do="meal" data-value="${meal}">Add</button></span></section>` : "";
    }).join("")}
    ${eaten.length || day === today ? "" : `<p class="note">Nothing logged on this day.</p>`}
    ${shows("mess") ? messPanel() : ""}
    ${ownFoodsPanel()}
    ${shows("water") ? waterPanel(day) : ""}
    ${shows("weight") ? weightPanel() : ""}
    ${panel("Last 7 days", "", week(list => sum(foodsIn(list), i => i.kcal), n => fmt(n)))}
    ${value && store.tracks === "both" ? panel("Protein for your money", "Last 30 days", `<p>₹10 spent on food got you <b>${value.each.toFixed(1)} g of protein</b>.</p>
      ${bars(value.best.map(([name, each]) => [name, `${each.toFixed(1)} g per ₹10`, each / (value.best[0][1] || 1)]))}`) : ""}`;
}

function settingsPage() {
  const key = geminiKey();
  return `<div class="title"><h1>Settings</h1></div>
    ${panel("Gemini key", key ? "Added" : "Not added", `<p class="note">With a free key from Google, the app understands longer and messier sentences. Without one, it uses simple rules on your phone.</p>
      <ol class="steps"><li>Open <a href="https://aistudio.google.com/apikey">aistudio.google.com/apikey</a> and sign in.</li>
      <li>Tap <b>Create API key</b> and copy it. Don't turn on billing, so it stays free.</li><li>Paste it here.</li></ol>
      <form class="grid" data-submit="key"><label class="wide">Key<input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"
        placeholder="${key ? "Saved. Paste a new one to replace it." : "Paste your key"}"></label><button class="main go">Save and test</button>
        ${key ? `<button type="button" class="quiet" data-do="drop-key">Remove key</button>` : ""}</form>
      <p class="note">The key stays on this phone. On the free plan, Google may use your entries and photos to improve its products, so leave private details out.</p>`)}
    ${goalsPanel()}
    ${panel("What to track", "", chips("What to track", Object.entries(KINDS), store.tracks, "tracks"))}
    ${panel("What to show", "", `<div class="chips" role="group" aria-label="What to show">${Object.entries(EXTRAS).filter(([id]) => store.tracks !== (["water", "weight", "mess"].includes(id) ? "money" : "calories")).map(([id, name]) =>
      `<button data-do="show" data-value="${id}" aria-pressed="${shows(id)}">${name}</button>`).join("")}</div>`)}
    ${store.tracks === "calories" ? "" : categoriesPanel()}
    ${lockPanel()}
    ${panel("Your data", count(store.entries.length, "entry").replace("entrys", "entries"), backupPanel())}
    <p class="note">Barcodes are looked up in Open Food Facts and read with ZXing (Apache 2.0). Statements are read on this phone with PDF.js (Apache 2.0). Nutrition values are estimates. Food data: Katori and Indian Packaged Foods (both CC BY 4.0), INDB, USDA, IFCT 2017 and Open Food Facts (ODbL).</p>`;
}

// ---- The entry being checked, whether it's new, a repeat or an old one ----

function startDraft(from) {
  if (state.left) { state.left = null; notice(""); }  // the offer to put the last one back would cover this one
  state.draft = {id: null, text: "", kind: store.tracks, price: null, suggested: null, meal: usualMeal(), at: Date.now(), category: "Food", method: store.method, items: [], ...from};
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
    open: Boolean(from.name) && !match && !from.options?.length, more: Boolean(from.name) && !match && !from.options?.length, search: ""};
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
  else if (before && item.grams) for (const f of MACROS) if (item[f] !== null) item[f] = round1(item[f] * item.grams / before);
}

function suggestPrice() {
  const d = state.draft;
  if (d.kind === "calories" || !d.items.length || d.price !== null && !d.suggested) return;
  const listed = d.spot ? menuPrice(d.spot, d.items) : null;
  if (listed !== null) { d.price = listed; d.suggested = `From ${d.spot}'s menu. Change it if you paid something else.`; return; }
  const last = lastPrice(d.items);
  const packs = d.items.map(i => packPrice(i.food, i.quantity, i.unit));
  d.price = last ?? (packs.includes(null) ? null : sum(packs, p => p));
  d.suggested = d.price === null ? null : last !== null ? "This is what you paid last time. Change it if it was different." :
    "This is the usual pack price. Change it if you paid something else.";
}

function openEntry(entry, again) {
  const meal = entry.items[0]?.meal || usualMeal(new Date(entry.at).getHours());
  const shares = again ? [] : store.moves.filter(m => m.from === entry.id), bill = shares.length ? Math.round((entry.price + sum(shares, m => m.price)) * 100) / 100 : null;
  const named = shares.every(m => m.type === "lent" && m.who !== "Friends" && Math.abs(m.price - entry.price) < 0.02), ways = shares.length === 1 && shares[0].who === "Friends" ? Math.round(bill / entry.price) : 0;
  // Shares that were changed by hand aren't equal any more, so those stay as they are
  const split = !shares.length ? null : named ? {split: shares.map(m => m.who).join(", ")} : ways >= 2 && ways <= 9 && Math.abs(bill / ways - entry.price) < 0.02 ? {split: "", ways} : null;
  startDraft({id: again ? null : entry.id, text: entry.text, kind: again && store.tracks !== "both" ? store.tracks : entry.kind, price: split ? entry.bill && Math.abs(entry.bill - bill) < 0.1 ? entry.bill : bill : entry.price, ...split, unequal: Boolean(shares.length && !split),
    category: entry.category, method: entry.method || null, at: again ? Date.now() : entry.at, meal: again ? usualMeal() : meal, back: state.page,
    spot: entry.spot || null, ...(!again && {ref: entry.ref, payee: entry.payee}), items: entry.items.map((i, n, all) => itemAgain(i, all.length === 1))});
}

// A food from the log, back on the check screen
function itemAgain(i, open) {
  const food = foodNamed(i.name, i.source);
  return {said: i.name, brand: "", food, options: food ? [food] : [], guessed: false, lastTime: false, typical: i.estimated, open, more: false, search: "",
    ...nutrition(food, i.grams), ...i, own: !food && i.kcal !== null || Boolean(i.edited)};
}

function itemPanel(item, n) {
  const units = [...new Set([...unitsFor(item.food), item.unit])], versions = versionsOf(item.food);
  const macros = [["protein_g", "protein"], ["carbs_g", "carbs"], ["fat_g", "fat"]].filter(([f]) => item[f] !== null).map(([f, name]) => `${fmt(item[f], 1)} g ${name}`);
  const heading = item.said || item.name || "New food", known = item.food || item.kcal !== null;
  const made = Object.keys(versions).find(k => versions[k] === item.food);
  const about = item.quantity && known ? [amountAndWeight({...item, estimated: item.typical, grams: item.food?.noWeight ? null : item.grams}).replace(" · ", ", "), made ? {Home: "home-made"}[made] || made.toLowerCase() : "",
    item.lastTime ? "like last time" : ""].filter(Boolean).join(", ") : item.said ? "Not in the food list" : "Search for a food";
  return `<section class="item${item.open ? " open" : ""}" data-item="${n}"><button class="line" data-do="toggle" aria-expanded="${item.open}">
      <span><b>${esc(heading[0].toUpperCase() + heading.slice(1))}</b><small>${esc(about)}${known && (item.guessed || item.typical) ? ' <span class="badge">Estimate</span>' : ""}</small>
        ${item.food && item.name.toLowerCase() !== item.said.toLowerCase() ? `<small>Counted as ${esc(item.name)}</small>` : ""}</span>
      <span class="value">${item.kcal === null ? "" : `${fmt(item.kcal)} kcal`}</span>${icon(item.open ? "up" : "down")}</button>
    ${!item.food && item.options.length ? `<p class="ask">Which is closest?</p><div class="chips">${item.options.slice(0, 4).map((f, i) =>
      `<button data-do="closest" data-value="${i}">${esc(f.name)}</button>`).join("")}<button data-do="closest" data-value="none">None of these</button></div>` :
      !known && item.said ? `<p class="note">Search for a similar food, or enter the calories yourself.</p>` : ""}
    ${item.guessed ? `<p class="ask">How much? I assumed ${amount(1, item.unit)}.</p>${chips("How much", QUICK.map(([l, q]) => [String(q), l]), String(item.quantity), "quick")}` : ""}
    ${item.open ? `<div class="edit${state.opened === n ? " unfold" : ""}">${macros.length ? `<p class="note">${macros.join(", ")}</p>` : ""}
    <div class="grid">${field("Amount", "quantity", item.quantity)}${select("Unit", "unit", units.map(u => {
      const [grams, sure] = unitWeight(item.food, u);
      return [u, item.food?.noWeight ? u : u === "gram" ? "g" : `${u}, ${sure ? "" : "~"}${fmt(grams)} g`];
    }), item.unit)}</div>
    ${made ? chips("How it was made", Object.keys(versions).map(k => [k, k]), made, "version") : ""}
    <details ${item.more ? "open" : ""}><summary>${known ? "Change the food or its nutrition" : "Find the food"}</summary>
      <label>${item.food ? "Change the food" : "Food"}<input name="search" type="search" autocomplete="off" value="${esc(item.search)}" placeholder="Search, or type a name"></label>
      <div class="results">${results(item)}</div>
      <div class="grid">${field("Weight (g)", "grams", item.food?.noWeight ? null : item.grams)}${[["Calories (kcal)", "kcal"], ["Protein (g)", "protein_g"], ["Carbs (g)", "carbs_g"], ["Fat (g)", "fat_g"]]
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

function draftPage() {
  const d = state.draft, money = d.kind === "money", kcal = sum(d.items, i => i.kcal);
  return `<h1>${d.id ? "Edit entry" : d.text ? "Check your entry" : money ? "Add purchase" : "Add food"}</h1>
    ${d.warning ? `<div class="trouble offline" role="alert"><b>${icon("offline")}</b><p>${esc(d.warning)}</p></div>` : ""}
    ${d.about ? `<p class="note">${esc(d.about)}</p>` : ""}
    ${d.menu ? `<div class="ate"><p class="ask">Tap what you skipped</p><div class="chips" role="group" aria-label="What you had">${d.menu.map((i, n) => `<button data-do="ate" data-value="${n}" aria-pressed="${d.items.includes(i)}">${esc(i.said)}</button>`).join("")}</div></div>` : ""}
    ${money ? `<div class="grid"><label class="wide">What was it for?<input name="text" maxlength="300" value="${esc(d.text)}"></label></div>` :
      `<div class="items">${d.items.map(itemPanel).join("")}<button class="link more" data-do="add-food">${icon("add")}Add another food</button></div>`}
    ${d.kind !== "calories" && d.also?.length ? `<div class="also"><p class="ask">Saved apart, in your expenses</p>${d.also.map((a, n) => `<div class="line"><span><b>${esc(a.text)}</b><small>${esc(a.category)}</small></span><span class="value">${rupees(a.price)}</span>
      <button class="link bad" data-do="drop-also" data-value="${n}" aria-label="Leave out ${esc(a.text)}">Leave out</button></div>`).join("")}</div>` : ""}
    <div class="sums${money ? " alone" : ""}">${money ? "" : `<p>Food<span>${d.items.length && d.items.every(i => i.kcal === null) ? "<b>?</b> Not known yet" : `<b data-sum>${fmt(kcal)}</b> kcal`}</span></p>`}
      ${d.kind === "calories" ? "" : `<label>Total paid<span class="paid"><b>₹</b><input name="price" type="number" inputmode="decimal" min="0" step="any" value="${d.price ?? ""}" placeholder="0"></span></label>`}</div>
    ${d.kind === "calories" ? "" : `<p class="note">${esc(d.suggested || (d.price !== null ? "" : money ? "Enter 0 if it was free." : "Leave the price empty to log only the calories."))}</p>`}
    <div class="grid">${money ? select("Category", "category", categories(), d.category) : select("Meal", "set-meal", MEALS.map(m => [m, m]), d.meal)}
      ${store.tracks === "both" ? select("Log", "kind", Object.entries(KINDS), d.kind) : ""}
      ${d.kind === "calories" ? "" : select("Paid with", "method", payments(), d.method || "")}
      ${shows("spots") && store.spots.length && store.tracks !== "calories" ? select("Where", "spot", [["", "Not set"], ...[...new Set([...store.spots.map(s => s.name), ...(d.spot ? [d.spot] : [])])].map(s => [s, s])], d.spot || "") : ""}
      ${d.kind === "calories" || d.split !== undefined || store.moves.some(m => m.from && m.from === d.id) ? d.unequal ? `<p class="note wide">This is your share of a split bill. Change what others owe under Lent and borrowed.</p>` : "" : `<button class="slot" data-do="split">Split the bill</button>`}
      ${d.kind === "calories" || d.split === undefined ? "" : `<div class="wide chips" role="group" aria-label="Split between">${[2, 3, 4, 5].map(n => `<button data-do="ways" data-value="${n}" aria-pressed="${!namesIn(d.split).length && d.ways === n}">÷${n}</button>`).join("")}</div><label class="wide">Or split with<input name="split" maxlength="300" autocomplete="off" value="${esc(d.split)}" placeholder="Rahul, Priya"></label><p class="note wide split" aria-live="polite">${esc(splitNote(d))}</p>`}</div>
    ${d.recipe ? recipeForm(d) : ""}
    <div class="last">${d.said ? `<button class="link" data-do="edit-text">Edit the text</button>` : ""}<details class="when" ${d.when ? "open" : ""}><summary>${dayName(d.at)}, ${clock(d.at)}</summary><div class="grid"><label>Day<input type="date" name="date" value="${isoDay(d.at)}" max="${isoDay(Date.now())}"></label>
      <label>Time<input type="time" name="time" value="${new Date(d.at).toTimeString().slice(0, 5)}"></label></div></details></div>
    ${!money && !d.recipe && d.items.length && d.items.every(i => i.kcal !== null) && !(d.items.length === 1 && d.items[0].food?.own) ? `<button class="link start" data-do="recipe">Save as your own food</button>` : ""}
    ${d.id ? `<button class="danger" data-do="delete">Delete entry</button>` : ""}
    <div class="actions"><p class="problem" role="alert">${esc(d.problem || "")}</p><button class="main go" data-do="save">${icon("check")}${d.id ? "Save changes" : "Save"}</button>
      <button data-do="cancel">${d.id ? "Cancel" : "Discard"}</button></div>`;
}

// ---- Movement and touch ----
// Only a change of screen moves. Drawing the same screen again doesn't, or every tap would flicker.

const ORDER = ["money", "ai", "food"];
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
    const [from, to] = [ORDER.indexOf(before), ORDER.indexOf(now)];
    void page.offsetWidth;  // so the same movement can start again
    if (before) page.className = `enter ${["draft", "settings", "search", "scan", "spot", "mess", "statement"].includes(now) ? "up" : from < 0 || to < 0 ? "back" : to > from ? "right" : "left"}`;
  }
  for (const box of page.querySelectorAll("[data-count]")) countTo(box, `${now} ${box.dataset.count}`);
  if (state.draft) shown.food = glide($(".sums [data-sum]"), shown.food, sum(state.draft.items, i => i.kcal), n => fmt(n)); else delete shown.food;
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
  <section class="panel"><p>The file it's saved in may be damaged. It's still on your phone, and nothing has been deleted.</p>
    <div class="buttons"><button class="main" data-do="reopen">Try again</button><button data-do="restore">Restore a backup</button></div>
    <details><summary>Start with an empty log</summary><p class="note">The damaged file is kept on the phone. Automatic backup is turned off first, so it can't replace your last good backup.</p>
      <button class="danger" data-do="start-over">Start empty</button></details>
    <p class="note">What went wrong: ${esc(broken)}</p></section>`;

const unsavedBox = () => `<div class="trouble blocked unsaved" role="alert"><b>${icon("unclear")}</b><p>Your latest changes aren't saved on the phone. Its storage may be full. Free some space and keep the app open until this is gone.
  <button class="link" data-do="save-again">Try again</button></p></div>`;

function draw() {
  if (broken) state.page = "broken"; else if (state.page === "broken") state.page = "ai";
  if (state.page === "setup" && store.entries.length) state.page = "ai";
  if (state.page === {calories: "money", money: "food"}[store.tracks]) state.page = "ai";
  drawTop();
  const page = $("#page"), same = view === (state.draft ? "draft" : state.page), typed = same ? typedIn(page) : [], button = same ? buttonIn(page) : null;
  page.innerHTML = (unsaved ? unsavedBox() : "") + (state.draft ? draftPage() : {ai: aiPage, money: moneyPage, food: foodPage, settings: settingsPage, setup: setupPage, search: searchPage, scan: scanPage, spot: spotPage, mess: messPage, statement: statementPage, broken: brokenPage}[state.page]());
  putBack(page, typed);
  if (button) page.querySelectorAll(button[0])[button[1]]?.focus({preventScroll: true});
  const box = $(".composer textarea");
  if (box) grow(box);
  move();
  tellWidgets();
  runCamera();
}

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
}
const grow = box => { box.style.height = "auto"; box.style.height = `${box.scrollHeight}px`; };

// ---- What happens on a tap ----

async function read(text) {
  text = text.trim().slice(0, 500);
  if (!text || state.busy) return;
  const original = text;
  let method, ways, spot;
  [text, method] = readMethod(text);
  [text, ways] = readWays(text);
  const moved = readMove(text);
  if (moved) {  // income, filled in to check before it's saved
    ACTIONS.page("money");
    Object.assign(state, {move: moved, typed: "", listening: false});
    if (moved.who) state.person = people().find(p => p[0] === moved.who)?.[0] || null;
    store.hide = store.hide.filter(x => x !== (moved.who ? "people" : "balance"));
    draw();
    return $('[data-submit="move"]').scrollIntoView({block: "center"});
  }
  const mess = store.tracks === "money" ? null : readMess(text);
  if (mess) return logMess(mess.meal, mess.at, mess.rest, original, method);
  [text, spot] = readSpot(text);
  Object.assign(state, {typed: original, busy: true, listening: false, trouble: null});
  notice("");
  draw();
  let entry;
  try { entry = /[^\d\s.,₹/-]/.test(text.replace(/\brs\b/i, "")) ? await readEntry(text, geminiKey()) : {items: [], total: +(text.match(/\d+(?:\.\d+)?/) || [0])[0], category: "Food", daysAgo: 0}; } catch (error) { console.log("reading failed:", error); }
  state.busy = false;
  if (!entry || !entry.items.length && !entry.total || store.tracks === "calories" && !entry.items.length) {
    state.trouble = entry?.problem ? {kind: "offline", text: entry.problem} : {kind: "unclear", text: `Nothing to log in that. Try something like: ${ASKS[store.tracks][1]}`};
    buzz("wrong");
    return draw();
  }
  const kind = !entry.items.length || store.tracks === "money" ? "money" : store.tracks;
  const what = text.replace(/\W*(rs\.?|₹)?\s*\d[\d,.]*\s*(rs\.?|rupees|rupaye)?\W*$/i, "") || spot || text;
  startDraft({said: original, spot, also: entry.also || [], ...(ways && {split: "", ways}), text: kind === "money" ? what[0].toUpperCase() + what.slice(1) : text, kind, price: entry.total || null, category: entry.items.length || spot && entry.category === "Other" ? "Food" : entry.category,
    at: dayStart(Date.now(), -entry.daysAgo) + (Date.now() - dayStart()), meal: state.meal || usualMeal(), back: state.page, ...(method && {method})});
  const place = /\bdhab[ae]\b/i.test(text) ? "Dhaba" : /\b(restaurant|hotel|swiggy|zomato)\b/i.test(text) ? "Restaurant" : "Home";
  state.draft.items = entry.items.map(i => draftItem({...i, food: versionsOf(i.food)[place] || i.food}));
  state.typed = ""; state.meal = null;
  suggestPrice();
  if (entry.problem) state.draft.warning = `${entry.problem} This one was read with simple rules, so check it.`;
  draw();
}

function finishDraft() {
  const d = state.draft, money = d.kind === "money", missing = [];
  if (!money) {
    if (!d.items.length) missing.push("at least one food");
    for (const i of d.items) if (!i.name) missing.push("the name of the food you added"); else if (!i.quantity) missing.push(`how much ${i.said || i.name} you had`);
  } else {
    if (!d.text.trim()) missing.push("what it was for");
    if (d.price === null) missing.push("what you paid (0 if it was free)");
  }
  const names = d.kind !== "calories" && d.price ? namesIn(d.split || "") : [], shared = d.kind !== "calories" && Boolean(d.price) && partsOf(d) > 1;
  if (partsOf(d) > 1 && d.kind !== "calories" && !d.price) missing.push("the total to split");
  if (missing.length) { buzz("wrong"); d.problem = `Before saving, add ${missing.join(", and ")}.`; return draw(); }
  if (d.id && !d.unequal) store.moves = store.moves.filter(m => m.from !== d.id);  // worked out again below
  const before = limits(), kind = d.kind === "both" && d.price === null ? "calories" : d.kind, id = d.id || newId();
  saveEntry({id, at: d.at, text: d.text || d.items.map(i => i.name).join(", "), kind, price: kind === "calories" ? null : shared ? shareOf(d) : d.price, ...(kind !== "calories" && d.method && {method: d.method}), ...(d.spot && {spot: d.spot}), ...(d.ref && {ref: d.ref}), ...(d.payee && {payee: d.payee}), ...(shared && {bill: d.price}),
    category: money ? d.category : "Food", items: money ? [] : d.items.map(i => ({name: i.name, quantity: i.quantity, unit: i.unit, meal: d.meal,
      grams: i.food?.noWeight ? null : i.grams, kcal: i.kcal, protein_g: i.protein_g, carbs_g: i.carbs_g, fat_g: i.fat_g, source: i.food ? i.food.source : null,
      edited: i.own, estimated: i.guessed || i.typical}))});
  if (d.kind !== "calories") for (const [n, a] of (d.also || []).entries()) saveEntry({id: `${id}-${n}`, at: d.at, text: a.text, kind: "money", price: a.price, category: a.category, items: [], ...(d.method && {method: d.method})});
  if (shared) {
    const what = d.items.map(i => i.food?.name || i.said).filter(Boolean).join(", ") || d.text;
    if (!names.length) store.moves.push({id: newId(), at: d.at, type: "lent", who: "Friends", price: Math.round((d.price - shareOf(d)) * 100) / 100, text: what.slice(0, 100), from: id});
    for (const who of names) store.moves.push({id: newId(), at: d.at, type: "lent", who: people().find(p => p[0].toLowerCase() === who.toLowerCase())?.[0] || who, price: shareOf(d), text: what.slice(0, 100), from: id});
    store.moves.sort((a, b) => b.at - a.at);
  }
  if (kind !== "calories" && !byOthers(d)) store.method = d.method || null;  // SU, ID and Parents are never chosen without being asked for
  if (kind === "both" && d.spot && !shared && d.price) learnPrice(d);
  for (const i of money ? [] : d.items) if (i.said && i.food && !i.food.own && !listedFood(i.said, i.brand)) { const said = i.said.trim().toLowerCase().slice(0, 100); if (said === i.food.name.toLowerCase()) delete store.names[said]; else store.names[said] = [i.food.name, i.food.source]; }
  learnNames();
  save();
  closeDraft();
  buzz("done");
  const news = reached(before);
  notice(`${shared ? `Saved your share, ${rupees(shareOf(d))}` : {both: "Saved to both logs", calories: "Saved to your calorie log", money: "Saved to your expense log"}[kind]}${kind !== "calories" && bySU(d) ? suNow() : ""}${news ? `. ${news}` : ""}`, d.id ? null : id, true);
  draw();
}

const suNow = () => `. ${feesName()} ${feesName() === "SU" ? "is" : "are"} now ${rupees(semesters()[0][2])}`;

// What can be changed on the check screen, to tell whether anything was
const draftNow = d => JSON.stringify([d.text, d.kind, d.price, d.category, d.method, d.at, d.meal, d.spot, d.split, d.ways, d.also, d.items.map(i => [i.name, i.quantity, i.unit, i.grams, ...MACROS.map(f => i[f])])]);

// Closing without saving. It can be put back for a while, since the back gesture is easy to make by accident.
function leaveDraft() {
  const d = state.draft, touched = d.id || d.fresh ? draftNow(d) !== d.before : true;
  closeDraft();
  if (touched) { state.left = d; notice(d.id ? "Changes not saved" : "Entry not saved", "draft", false, 10000); }
}

function closeDraft() {
  state.page = state.draft.back || state.page;
  state.draft = null;
  window.scrollTo(0, 0);
}

function pickFood(item, food) {
  Object.assign(item, {food, name: food.name, own: false, search: "", more: false});
  if (!unitsFor(food).includes(item.unit)) item.unit = unitsFor(food)[0];
  weigh(item);
}

const ACTIONS = {
  page: value => { if (state.draft) state.draft = null; Object.assign(state, {page: value, trouble: null, shown: 15, day: null, editShortcuts: false, meal: null, query: "", month: 0, editBudgets: false, recur: null, ownFood: null, editFoods: false, move: null, scan: null, person: null, category: null, calc: null, semester: false, spot: null, spotForm: null, messDay: null, scanFor: null, file: null, payday: false}); window.scrollTo(0, 0); },
  mic() {
    if (state.listening) { phone.stopListening(); return false; }
    if (!phone) { notice("Voice works in the installed app."); return false; }
    Object.assign(state, {typed: "", listening: true, trouble: null}); notice(""); phone.listen();
  },
  "mic-settings": () => { state.trouble = null; phone.openSettings(); },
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
  "all-spots": () => { state.allSpots = true; },
  "drop-spot": () => { const name = state.spot; store.spots = store.spots.filter(s => s.name !== name); save(); ACTIONS.page("money"); notice("Removed. What you logged there stays."); },
  "menu-item"(_, id) {
    const {name, price} = spotNamed(state.spot).menu[+id], food = exactFood(name), options = food ? [food] : candidates(name);
    startDraft({text: name, spot: state.spot, price, back: "spot", kind: store.tracks, items: store.tracks === "money" ? [] : [Object.assign(draftItem({name, food, options, quantity: 1, unit: food ? servedAs(food) : "serving"}), {guessed: false})]});
  },
  ways: value => { const d = state.draft; d.ways = d.ways === +value && !namesIn(d.split).length ? null : +value; d.split = ""; },
  payday: () => { state.payday = !state.payday; },
  "drop-payday": () => { store.payday = null; state.payday = false; save(); notice("Removed"); },
  import: value => { ACTIONS.page("statement"); state.file = {from: value}; },
  "pick-file": () => { if (phone?.openStatement) phone.openStatement(); else notice("Importing works in the installed app."); return false; },
  "row-on": (_, id) => { const r = state.file.rows[+id]; r.on = !r.on; },
  "row-open": (_, id) => { const f = state.file; f.open = f.open === +id ? null : +id; },
  nothing: () => false,
  "save-rows": () => { saveRows(); return false; },
  "new-su": () => { startDraft({kind: "money", category: "Other", method: "SU", back: state.page, items: []}); },
  semester: () => { state.semester = !state.semester; },
  "drop-semester": () => { store.semesters.pop(); state.semester = false; save(); notice("Removed"); },
  new: value => { startDraft({kind: value, category: value === "money" ? "Other" : "Food", back: state.page, items: value === "money" ? [] : [{...draftItem(), open: true, more: true}]}); },
  meal: value => { Object.assign(state, {page: "ai", meal: value, trouble: null}); window.scrollTo(0, 0); },
  day: value => { state.day = dayStart(state.day ?? Date.now(), +value); },
  search: value => { ACTIONS.page("search"); state.query = value || ""; if (!value) setTimeout(() => $('[name="query"]')?.focus(), 0); },
  month: value => { state.month = +value; },
  budgets: () => { state.editBudgets = !state.editBudgets; },
  recur: (_, id) => { state.recur = id || null; },
  "drop-recurring": (_, id) => { store.recurring = store.recurring.filter(r => r.id !== id); state.recur = null; save(); notice("Removed. What it already logged stays."); },
  "own-food": (_, id) => { state.ownFood = id === "new" ? {} : store.foods.find(f => f.id === id) || null; },
  "edit-foods": () => { state.editFoods = !state.editFoods; state.ownFood = null; },
  "drop-own-food": (_, id) => { store.foods = store.foods.filter(f => f.id !== id); state.ownFood = null; if (!store.foods.length) state.editFoods = false; save(); addOwnFoods(); notice("Removed. What you already logged stays."); },
  "log-food"(_, id) {
    const food = OWN.find(f => f.id === id), grams = unitWeight(food, food.serving_unit)[0], paid = store.tracks === "both" && food.price_own, now = state.day && state.day < dayStart() ? state.day + 28800000 : Date.now();
    const entry = {id: newId(), at: now, text: food.name, kind: paid ? "both" : "calories", price: paid || null, category: "Food", items: [{name: food.name, quantity: 1, unit: food.serving_unit, meal: usualMeal(new Date(now).getHours()),
      grams: food.noWeight ? null : grams, ...Object.fromEntries(MACROS.map(n => [n, nutrition(food, grams)[n]])), source: food.source, edited: false, estimated: false}]};
    const last = paid && store.entries.find(e => e.kind !== "calories" && e.items.some(i => i.name === food.name)), before = limits();
    if (last?.method) entry.method = last.method;  // paid the way it was last time
    saveEntry(entry); buzz("done"); const news = reached(before); notice(`Added ${food.name}, ${fmt(entry.items[0].kcal)} kcal${bySU(entry) ? suNow() : ""}${news ? `. ${news}` : ""}`, entry.id, true);
  },
  recipe: () => { state.draft.recipe = !state.draft.recipe; if (state.draft.recipe) setTimeout(() => $('[data-submit="recipe"]').scrollIntoView({block: "center"}), 0); },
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
  show: value => { store.hide = shows(value) ? [...store.hide, value] : store.hide.filter(x => x !== value); save(); },
  calc: () => { state.calc = state.calc ? null : {}; },
  "use-goal": value => { const box = $('form:not([data-submit="calc"]) [name="kcal"]'); if (box) box.value = box.defaultValue; store.goals.kcal = +value; state.calc = null; save(); notice(`Your goal is ${fmt(+value)} kcal a day`, null, true); buzz("done"); },
  lock: value => { phone.setLock(value === "on"); return false; },
  photo: () => { takePhoto(); return false; },
  "open-move": (_, id) => { state.move = store.moves.find(m => m.id === id); },
  "drop-move": (_, id) => { store.moves = store.moves.filter(m => m.id !== id); state.move = null; save(); notice("Removed"); },
  "auto-backup": () => { if (phone?.chooseBackup) phone.chooseBackup("easytrack-backup.json"); else notice("Automatic backup works in the installed app."); return false; },
  "stop-backup": () => { phone.stopBackup(); backedUp = null; notice("Automatic backup is off"); },
  rescan: () => { state.scan = null; },
  label: value => { ACTIONS.page("food"); state.ownFood = {barcode: value, unit: "pack"}; setTimeout(() => $('[data-submit="own-food"]').scrollIntoView({block: "center"}), 0); },
  more: () => { state.shown += 30; },
  shortcut(_, id) {
    const s = store.shortcuts.find(x => x.id === id), entry = {id: newId(), at: Date.now(), text: s.name, kind: "money", price: s.price, category: s.category, ...(s.method && {method: s.method}), items: []};
    const before = limits();
    saveEntry(entry); buzz("done"); const news = reached(before); notice(`Added ${s.name}, ${rupees(s.price)}${bySU(entry) ? suNow() : ""}${news ? `. ${news}` : ""}`, entry.id, true);
  },
  "edit-shortcuts": () => { state.editShortcuts = !state.editShortcuts; },
  "drop-shortcut": (_, id) => { store.shortcuts = store.shortcuts.filter(s => s.id !== id); if (!store.shortcuts.length) state.editShortcuts = false; save(); },
  undo: (_, id) => { deleteEntry(id); notice("Removed"); },
  tracks: value => { store.tracks = value; save(); logRecurring(); },
  reopen: () => { location.reload(); return false; },
  "start-over": () => { startOver(); ACTIONS.page("setup"); notice("Started an empty log. Automatic backup is off."); },
  "save-again": () => { if (save()) notice("Saved", null, true); },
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
  "edit-text": () => { state.typed = state.draft.said; closeDraft(); state.page = "ai"; },
  delete: () => { const old = store.entries.find(e => e.id === state.draft.id); const shares = deleteEntry(old.id); closeDraft(); state.deleted = [old, shares]; notice("Deleted", "deleted"); }};
ACTIONS.undo = (_, id) => { if (id === "draft") { if (!state.draft && state.left) { state.draft = state.left; state.left = null; notice(""); } } else if (id === "import") undoImport(); else if (id === "deleted") { const [old, shares] = state.deleted; store.moves = [...store.moves, ...shares].sort((a, b) => b.at - a.at); saveEntry(old); notice("Put back"); }
  else if (id === "category") { const {name, budget, was} = state.dropped; store.categories.push(name); applyCategories(); for (const x of was) x.category = name; if (budget) store.budgets[name] = budget; save(); notice("Put back"); } else { for (const e of store.entries.filter(e => e.id.startsWith(`${id}-`))) deleteEntry(e.id); deleteEntry(id); notice("Removed"); } };

const ITEM_ACTIONS = {
  toggle(item) { item.open = !item.open; state.opened = item.open ? state.draft.items.indexOf(item) : null; },
  drop: item => { state.draft.items = state.draft.items.filter(i => i !== item); suggestPrice(); },
  closest(item, value) { if (value === "none") Object.assign(item, {options: [], open: true, more: true}); else pickFood(item, item.options[+value]); suggestPrice(); },
  quick(item, value) { Object.assign(item, {quantity: +value, guessed: false}); weigh(item); suggestPrice(); },
  version(item, value) { item.food = versionsOf(item.food)[value]; item.name = item.food.name; item.own = false; nourish(item); suggestPrice(); },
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
      ...Object.fromEntries(MACROS.map(n => [n, amountOf(given[n])])), price: store.tracks === "calories" ? old?.price ?? null : amountOf(given.price), barcode: old?.barcode || state.ownFood.barcode || null, scanned: Boolean(state.ownFood.thenLog)});
    const {thenLog} = state.ownFood, food = OWN.find(f => f.name === given.name.trim());
    state.ownFood = null; notice("Food saved", null, true); buzz("done");
    if (thenLog && food) logPacket(food);
  }
  if (what === "recipe") {
    const d = state.draft, share = +given.servings > 0 ? 1 / given.servings : 1, weighed = d.items.every(i => i.grams && !i.food?.noWeight);
    const total = f => d.items.every(i => i[f] === null) ? null : round1(sum(d.items, i => i[f]) * share);
    const food = saveOwnFood({id: newId(), name: given.name.trim(), unit: "serving", grams: weighed ? round1(sum(d.items, i => i.grams) * share) : null, noPack: false,
      ...Object.fromEntries(MACROS.map(f => [f, total(f)])), price: d.price === null || d.kind === "calories" ? null : Math.round(d.price * share), barcode: null, scanned: false});
    Object.assign(d, {recipe: false, text: food.name, price: d.price === null ? null : Math.round(d.price * share), items: [draftItem({name: food.name, food, options: [food], quantity: 1, unit: "serving"})]});
    notice(`Saved ${food.name} to your foods`, null, true); buzz("done");
  }
  if (what === "balance") { store.balance = {amount: +given.amount, at: Date.now()}; state.move = null; save(); notice("Balance saved", null, true); buzz("done"); }
  if (what === "move") {
    const old = store.moves.find(m => m.id === form.dataset.id), day = new Date(`${given.day}T12:00`).getTime();
    const at = old && isoDay(old.at) === given.day ? old.at : given.day === isoDay(Date.now()) ? Date.now() : Math.min(day, Date.now());
    const who = given.who?.trim(), m = {id: old?.id || newId(), at, type: given.type || state.move.type, price: +given.price, text: given.text.trim(),
      ...(who && {who: people().find(p => p[0].toLowerCase() === who.toLowerCase())?.[0] || who}), ...(old?.from && {from: old.from})};
    store.moves = [...store.moves.filter(x => x !== old), m].sort((a, b) => b.at - a.at);
    state.move = null; save(); notice(old ? "Saved" : `Added ${rupees(m.price)}`, null, true); buzz("done");
  }
  if (what === "category") {
    const old = form.dataset.id, name = categoryName(given.name), taken = Object.keys(CATEGORIES).some(c => c !== old && c.toLowerCase() === name.toLowerCase());
    if (!name || taken) { buzz("wrong"); return notice(taken ? `You already have ${name}.` : "Start the name with a letter."); }
    if (old && old !== name) renameCategory(old, name);
    store.categories = old ? store.categories.map(c => c === old ? name : c) : [...store.categories, name];
    applyCategories(); state.category = null; save(); notice("Category saved", null, true); buzz("done");
  }
  if (what === "mess") { keepMess(); notice(`Saved ${WEEK[state.messDay ?? weekday()]}'s menu`, null, true); buzz("done"); }
  if (what === "katori") { store.katori = +given.katori || null; learnNames(); save(); notice("Katori saved", null, true); buzz("done"); }
  if (what === "payday") { store.payday = given.payday; state.payday = false; save(); notice("Saved", null, true); buzz("done"); }
  if (what === "password") return unlockStatement(given.password);
  if (what === "spot" || what === "menu") {
    const name = spotName(given.name), old = what === "menu" ? spotNamed(state.spot) : null, taken = spotNamed(name);
    if (!name || taken && taken !== old) { buzz("wrong"); return notice(name ? `You already have ${name}.` : "Give it a name."); }
    if (old) {
      if (old.name !== name) for (const e of store.entries) if (e.spot === old.name) e.spot = name;
      const lines = given.menu.split("\n").filter(l => l.trim()).length, menu = readMenuText(given.menu);
      Object.assign(old, {name, menu}); state.spot = name;
      notice(menu.length < lines ? `Saved. ${count(lines - menu.length, "line")} had no price, so ${lines - menu.length === 1 ? "it was" : "they were"} left out.` : "Menu saved", null, true);
    } else { store.spots.push({name, menu: []}); notice(`Added ${name}`, null, true); }
    state.spotForm = null; save(); buzz("done");
  }
  if (what === "weight") { const day = isoDay(Date.now()); store.weights = [{day, kg: round1(+given.kg)}, ...store.weights.filter(w => w.day !== day)]; save(); notice("Weight saved", null, true); buzz("done"); }
  if (what === "calc") { const b = Object.fromEntries(Object.entries(given).map(([k, v]) => [k, ["age", "height", "kg"].includes(k) ? +v : v])); store.body = b; save(); state.calc = {result: workOutGoal(b)}; }
  if (what === "setup") { for (const g of Object.keys(given)) store.goals[g] = +given[g] || null; store.ready = true; save(); ACTIONS.page("ai"); buzz("done"); }
  if (what === "barcode") return foundBarcode(given.code);
  if (what === "shortcut") { store.shortcuts.push({id: newId(), name: given.name.trim(), price: +given.price, category: given.category, ...(given.method && {method: given.method})}); save(); }
  if (what === "semester") { store.semesters = [...new Set([...store.semesters, given.from])].sort(); state.semester = false; save(); notice("New semester started", null, true); buzz("done"); }
  if (what === "key" && given.key.trim()) {
    notice("Testing the key…");
    try {
      await askGemini(given.key.trim(), entryPrompt(), "Entry: 2 samosa 40 rs", ENTRY_SCHEMA);
      keepGeminiKey(given.key.trim()); notice("The key works. It's saved on this phone.");
    } catch (error) {
      if (/accept/.test(error.message)) return notice("Gemini didn't accept this key. Copy it again and make sure all of it is there.");
      keepGeminiKey(given.key.trim()); notice(`Saved, but not tested. ${error.message}`);
    }
  }
  draw();
});

document.addEventListener("input", event => {
  if (event.target.form) event.target.form.sent = false;
  const {name, value} = event.target;
  if (name === "typed") { state.typed = value; grow(event.target); event.target.form.classList.toggle("has-text", Boolean(value.trim())); }
  if (name === "text" && state.draft) state.draft.text = value;
  if (name === "split" && state.draft) { state.draft.split = value; $(".split").textContent = splitNote(state.draft); }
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
  if (row) { const r = state.file.rows[+row.dataset.row]; r[name] = value; r.on = true; return setTimeout(drawKeepingFocus, 0); }
  if (event.target.closest("form") || ["search", "typed", "text", "split"].includes(name)) return;
  const amountGiven = value === "" || !(+value >= 0) ? null : +value;
  if (name === "day") state.day = value ? Math.min(new Date(`${value}T04:00`).getTime(), dayStart()) : null;
  else if (name === "price") { d.price = amountGiven; d.suggested = null; }
  else if (name === "category") d.category = value;
  else if (name === "method") d.method = value || null;
  else if (name === "spot") { d.spot = value || null; suggestPrice(); }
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
    else if (MACROS.includes(name)) { item[name] = amountGiven; item.own = true; }
    if (["quantity", "unit"].includes(name)) suggestPrice();
  } else return;
  // Wait for the tap that ended the typing: drawing now would remove the button under the finger
  setTimeout(drawKeepingFocus, 0);
});

// Keep the details open or closed when the screen is drawn again
document.addEventListener("toggle", ({target}) => {
  const box = target.closest?.("[data-item]");
  if (box) state.draft.items[box.dataset.item].more = target.open; else if (target.classList?.contains("when") && state.draft) state.draft.when = target.open;
}, true);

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
  const rows = [["Date", "Time", "What", "Category", "Paid (INR)", "Paid with", "Calories", "Protein (g)", "Carbs (g)", "Fat (g)", "Place"], ...store.entries.map(e =>
    [isoDay(e.at), new Date(e.at).toTimeString().slice(0, 5), titleOf(e), e.category, e.price, e.method, ...MACROS.map(f => e.items.length ? round1(sum(e.items, i => i[f])) : ""), e.spot])];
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
  ACTIONS.page(what === "speak" ? "ai" : what);
  if (what === "speak") { store.ready = true; ACTIONS.mic(); }
  draw();
}

// Called by MainActivity. what: open, partial, level, heard, listen-failed, mic-blocked, voice-offline, file, saved or failed
window.fromPhone = (what, text) => {
  if (what === "open") openFrom(text);
  if (what === "partial" && state.listening) { state.typed = text; const live = $(".live"); if (live) live.textContent = text; }
  if (what === "level") $(".levels")?.style.setProperty("--level", Math.min(1, Math.max(0, (+text + 2) / 12)).toFixed(2));  // Android gives about -2 to 10
  if (what === "heard" && state.listening) { buzz("tap"); state.listening = false; read(text); }
  const trouble = {"listen-failed": "unclear", "mic-blocked": "blocked", "voice-offline": "offline"}[what];
  if (trouble) { buzz("wrong"); state.listening = false; if (!state.draft) state.trouble = {kind: trouble, text}; draw(); }
  if (what === "saved" || what === "failed") notice(text);
  if (what === "backup-on") { backedUp = null; backUp(); notice("Automatic backup is on", null, true); draw(); }
  if (what === "lock") { notice(`The lock is ${text}`, null, true); draw(); }
  if (what === "backup-done" && state.page === "settings" && !state.draft && document.activeElement?.tagName !== "INPUT") draw();
  if (what === "picture") usePicture(text);
  if (what === "statement") openStatement(text);
  if (what === "file") {
    let mended = false;
    try { if (broken) { readBackup(text); startOver(); mended = true; } const n = restore(text); logRecurring(); notice(mended ? `Restored ${n} ${n === 1 ? "entry" : "entries"}. Turn automatic backup on again in Settings.` : n ? `Restored ${n} ${n === 1 ? "entry" : "entries"}` : "Everything in that backup is already here."); }
    catch { notice("That file isn't an easyTrack backup."); }
    draw();
  }
};

// The phone's back button. Returns false when there's nowhere to go back to, so the app closes.
window.goBack = () => {
  if (broken) return false;
  const up = {spot: "money", statement: "money", mess: "food"}[state.page], menu = state.page === "scan" && state.scanFor;
  if (state.draft) leaveDraft(); else if (menu) { if (menu === "mess") ACTIONS.page("mess"); else ACTIONS.spot("", menu); } else if (up) ACTIONS.page(up); else if (state.page !== "ai") ACTIONS.page("ai"); else return false;
  draw();
  return true;
};

// Android can close the app while it's in the background. What was being checked or typed is kept for half a day.
const foodKey = f => f && [f.name, f.source, f.brand];
const foodFrom = key => key && FOODS.find(f => f.name === key[0] && f.source === key[1] && f.brand === key[2]) || null;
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
  const names = logRecurring();
  if (names.length) notice(names.length > 2 ? `Logged ${names.length} recurring payments` : `Logged ${names.join(" and ")}`);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { keepDraft(); backUp(); stopCamera(); } else if (state.page === "scan") { if (state.scan?.kind === "blocked") state.scan = null; runCamera(); }
  if (!document.hidden && !state.draft && document.activeElement?.tagName !== "INPUT") { newDay(); draw(); }
});

newDay();
bringDraft();
draw();
if (unread) notice(`${count(unread, "saved item")} couldn't be read. The rest of your log is here.`);
if (backupState().failed && state.page !== "setup") notice("The last backup didn't work. Choose the place again in Settings.");
