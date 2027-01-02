// Your own foods, income and balance, backups that save themselves, and the camera.

// ---- Your own foods ----

const nutritionFields = food => [["Calories (kcal)", "kcal", "required"], ["Protein (g)", "protein_g"], ["Carbs (g)", "carbs_g"], ["Fat (g)", "fat_g"], ...(shows("fibre") ? [["Fibre (g)", "fibre_g"], ["Sugar (g)", "sugar_g"]] : [])]
  .map(([label, name, extra]) => field(label, name, food[name], extra)).join("");

function ownFoodForm(f) {
  const one = f.unit === "pack" ? "pack" : "serving";
  return `<form class="grid edit" data-submit="own-food" data-id="${esc(f.id || "")}"><label class="wide">Name<input name="name" required maxlength="100" value="${esc(f.name || "")}"></label>
    <p class="note wide">Fill in the numbers for one ${one}.${f.thenLog ? " They were read from your photo, so check them." : f.barcode ? " They're on the back of the packet." : ""}</p>
    ${nutritionFields(f)}${field("Weight (g)", "grams", f.grams, 'placeholder="If you know it"')}${store.tracks === "calories" ? "" : field("Price (₹)", "price", f.price, 'placeholder="If you pay for it"')}
    <button class="main go wide">Save</button><button type="button" ${f.id ? "" : `class="wide"`} data-do="own-food">Cancel</button>${f.id ? `<button type="button" class="danger" data-do="drop-own-food" data-id="${esc(f.id)}">Remove</button>` : ""}</form>`;
}

function foodsPage() {
  const open = state.ownFood, shown = store.foods.filter(f => state.editFoods || !f.scanned);
  return subPage("Your foods", store.foods.length ? `<button class="link" data-do="edit-foods">${state.editFoods ? "Done" : "Edit"}</button>` : "",
    `${shown.length ? `<div class="cards">${shown.map(f => `<button class="card" data-do="${state.editFoods ? "own-food" : "log-food"}" data-id="${esc(f.id)}">
      <small>${state.editFoods ? "Tap to edit" : `${fmt(f.kcal)} kcal`}</small><b>${esc(f.name)}</b>${f.price && store.tracks !== "calories" ? `<span>${rupees(f.price)}</span>` : ""}</button>`).join("")}</div>` :
      `<p class="note">Save a home recipe or a usual meal once, then log it in one tap or by saying its name.</p>`}
    ${open ? ownFoodForm(open) : `<button class="link more" data-do="own-food" data-id="new">${icon("add")}Add your own food</button>`}`);
}

// On the check screen: turn what's listed into one food, such as a whole dish from its ingredients
const recipeForm = d => `<form class="grid edit" data-submit="recipe"><label class="wide">Name<input name="name" required maxlength="100"></label>
  ${field("Makes how many servings?", "servings", 1, "required")}<button class="main go">Save food</button><button type="button" class="wide" data-do="recipe">Cancel</button></form>`;

function saveOwnFood(food) {
  const at = store.foods.findIndex(f => f.id === food.id || food.barcode && f.barcode === food.barcode);
  if (at >= 0) store.foods[at] = {...food, id: store.foods[at].id}; else store.foods.push(food);
  save();
  addOwnFoods();
  return OWN.find(f => f.id === (at >= 0 ? store.foods[at].id : food.id));
}

// ---- Income and balance ----

// sign: what it does to your balance. owed: what it does to what that person owes you.
const MOVES = {income: {name: "Income", sign: 1}, lent: {name: "You lent", sign: -1, owed: 1}, borrowed: {name: "You borrowed", sign: 1, owed: -1},
  gotback: {name: "Paid you back", sign: 1, owed: -1}, paidback: {name: "You paid back", sign: -1, owed: 1},
  saved: {name: "Put aside", sign: 0}, took: {name: "Taken out", sign: 0}};  // for a savings goal. It's still in the bank.

// What's left of the money since the day the balance was set, or null if it never was
function balanceNow() {
  if (!store.balance) return null;
  const since = store.balance.at, onFees = new Set(store.entries.filter(byOthers).map(e => e.id));  // lending out of SU doesn't touch the bank either
  return store.balance.amount + sum(store.moves.filter(m => m.at >= since && !onFees.has(m.from)), m => m.price * MOVES[m.type].sign) - sum(ownMoney(between(since)), e => e.price);
}

function moveForm(m) {
  return `<form class="grid edit" data-submit="move" data-id="${esc(m.id || "")}">${field("Amount (₹)", "price", m.price, "required")}
    <label>Day<input type="date" name="day" required value="${isoDay(m.at || Date.now())}" max="${isoDay(Date.now())}"></label>
    <label class="wide">From<input name="text" maxlength="100" value="${esc(m.text || "")}" placeholder="Salary, pocket money"></label>
    <button class="main go wide">Save</button><button type="button" ${m.id ? "" : `class="wide"`} data-do="move">Cancel</button>${m.id ? `<button type="button" class="danger" data-do="drop-move" data-id="${esc(m.id)}">Remove</button>` : ""}</form>`;
}

const inHand = n => `${n < 0 ? "−" : ""}${rupees(Math.abs(Math.round(n * 100) / 100))}`;
function balanceTile() {
  const left = balanceNow(), safe = safeToSpend();
  return left === null ? slip("balance", "Balance", "Set what you have now", "", "white") : slip("balance", "Balance", safe ? `${rupees(Math.max(0, Math.floor(safe.each)))} a day until ${until(safe.until)}` : "What you have now", inHand(left), "white");
}
function balancePage() {
  const left = balanceNow(), month = ownMoney(between(monthStart())), income = store.moves.filter(m => m.type === "income"), came = sum(income.filter(m => m.at >= monthStart()), m => m.price), open = state.move;
  const set = open?.type === "balance" || left === null && open?.type !== "income";
  return subPage("Balance", left === null || set ? "" : `<button class="link" data-do="move" data-value="balance">Correct it</button>`, `
    ${left === null ? "" : strip([cell("What you have now", inHand(left), came ? `${rupees(came)} in and ${rupees(sum(month, e => e.price))} out in ${monthName()}` : `${rupees(sum(month, e => e.price))} spent in ${monthName()}`), ...(putAside() ? [cell("Put aside", rupees(putAside()), "Part of it, for your savings")] : [])])}
    ${set ? `<form class="grid edit" data-submit="balance"><div class="wide">${field("What you have now (₹)", "amount", left === null ? null : Math.round(left * 100) / 100, "required")}</div>
      ${left === null ? `<p class="note wide">Spending takes it down, and income brings it up.</p>` : ""}<button class="main go${left === null ? " wide" : ""}">Save</button>${left === null ? "" : `<button type="button" data-do="move">Cancel</button>`}</form>` : ""}
    ${open?.type === "income" ? moveForm(open) : set && left !== null ? "" : `<button class="${left === null ? "" : "main "}wide" data-do="move" data-value="income">${icon("add")}Add income</button>`}
    ${left === null ? "" : safePanel(safeToSpend())}`) +
    (income.length ? panel("Income", "", income.slice(0, state.shown).map(m => m.id === open?.id ? "" : line(m.text || "Income", dayName(m.at), `+${rupees(m.price)}`, m.id, "open-move")).join("") + (income.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : "")) : "");
}

// ---- Lent, borrowed and split ----

// [[name, what they owe you: less than 0 if you owe them, their moves]], the biggest first
function people() {
  const found = new Map();
  for (const m of store.moves.filter(m => m.who)) {
    const key = m.who.toLowerCase(), one = found.get(key) || [m.who, 0, []];
    one[1] = Math.round((one[1] + m.price * MOVES[m.type].owed) * 100) / 100;
    one[2].push(m);
    found.set(key, one);
  }
  return [...found.values()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
}

function peopleTile() {
  const all = people(), net = sum(all, p => p[1]), open = all.filter(p => p[1]);
  return slip("people", "Lent and borrowed", !open.length ? all.length ? "Settled" : "Keep track of who owes you" : open.length > 1 ? `${net < 0 ? "You owe" : "Owed to you"}, ${open.length} people` : net < 0 ? `You owe ${open[0][0]}` : `${open[0][0]} owes you`, open.length ? rupees(Math.abs(net)) : "", "grey");
}
function peoplePage() {
  const open = state.move, all = people(), owed = sum(all, p => Math.max(0, p[1])), owing = sum(all, p => Math.max(0, -p[1]));
  const form = m => `<form class="grid edit" data-submit="move" data-id="${esc(m.id || "")}"><div class="wide">${select("What happened", "type", Object.entries(MOVES).filter(t => t[1].owed).map(([id, t]) => [id, id === "gotback" ? "They paid you back" : t.name]), m.type)}</div>
    <label>Who<input name="who" required maxlength="50" value="${esc(m.who || "")}"></label>${field("Amount (₹)", "price", m.price, "required")}
    <label>Day<input type="date" name="day" required value="${isoDay(m.at || Date.now())}" max="${isoDay(Date.now())}"></label>
    <label>What for<input name="text" maxlength="100" value="${esc(m.text || "")}" placeholder="Optional"></label>
    <button class="main go wide">Save</button><button type="button" ${m.id ? "" : `class="wide"`} data-do="move">Cancel</button>${m.id ? `<button type="button" class="danger" data-do="drop-move" data-id="${esc(m.id)}">Remove</button>` : ""}</form>`;
  const editing = open && MOVES[open.type]?.owed, shown = all.filter(p => p[1] || state.person === p[0]);
  return subPage("Lent and borrowed", "", `<p class="note">${[owed && `You're owed ${rupees(owed)}`, owing && `you owe ${rupees(owing)}`].filter(Boolean).join(", ").replace(/^y/, "Y")}</p>
    ${all.length ? "" : `<p class="note">Keep track of who owes you. To share a bill, say who with, as in “dinner 600 split with Rahul”, or tap Split the bill on the check screen.</p>`}
    ${shown.map(([who, net, moves]) => `${line(who, state.person === who ? "" : count(moves.length, "entry").replace("entrys", "entries"), !net ? "Settled" : net > 0 ? `owes you ${rupees(net)}` : `you owe ${rupees(-net)}`, who, "person")}
      ${state.person === who ? `<div class="edit">${net && !editing ? `<button class="main" data-do="settle" data-id="${esc(who)}">${net > 0 ? "They paid you back" : "You paid back"}</button>` : ""}
        ${editing && !open.id ? form(open) : ""}${moves.map(m => open?.id === m.id ? form(m) : line(MOVES[m.type].name, [m.text, dayName(m.at)].filter(Boolean).join(" · "), rupees(m.price), m.id, "open-move")).join("")}</div>` : ""}`).join("")}
    ${editing && !state.person ? form(open) : editing ? "" : `<button class="link more" data-do="move" data-value="lent">${icon("add")}Add lent or borrowed money</button>`}`);
}

const METHODS = ["UPI", "Cash", "Card", "SU", "ID", "Parents"];
// What's paid through SU or the ID card goes on the semester fees. So it's counted on its own, apart from the money in the bank.
const bySU = e => e.method === "SU" || e.method === "ID";
const byOthers = e => bySU(e) || e.method === "Parents";  // never your own money
const ownMoney = entries => purchases(entries).filter(e => !byOthers(e));
const feesName = () => store.entries.some(e => e.method === "ID") ? "SU and ID" : "SU";
// Friends' shares of a split bill are on your SU too
const onSU = entries => sum(purchases(entries).filter(bySU), e => e.price + sum(store.moves.filter(m => m.from === e.id), m => m.price));

// [[from, to, what was spent]], the newest semester first. Days are "2027-01-01", and null is open.
function semesters() {
  const starts = [null, ...store.semesters], at = day => +new Date(`${day}T04:00`);
  return starts.map((from, n) => [from, starts[n + 1] || null]).map(([from, to]) => [from, to, onSU(between(from ? at(from) : 0, to ? at(to) : Infinity))]).reverse();
}

function suPage() {
  const [[from, , total], ...past] = semesters(), list = purchases(between(from ? +new Date(`${from}T04:00`) : 0)).filter(bySU), day = d => new Date(`${d}T12:00`).toLocaleDateString("en-IN", {day: "numeric", month: "short", year: "numeric"});
  const month = onSU(between(monthStart())), dayBefore = d => day(isoDay(new Date(`${d}T12:00`) - 86400000)), earlier = past.filter(s => s[2]);
  return `${subPage(feesName(), state.semester ? "" : `<button class="link" data-do="semester">New semester</button>`, `
    ${strip([cell("This semester", rupees(total), from ? `Since ${day(from)}` : "On your fees"), cell(`In ${monthName()}`, rupees(month), count(purchases(between(monthStart())).filter(bySU).length, "purchase"))])}
    ${feesName() === "SU" ? "" : `<p class="note">SU ${rupees(onSU(list.filter(e => e.method === "SU")))}, ID ${rupees(onSU(list.filter(e => e.method === "ID")))}</p>`}
    ${state.semester ? `<form class="grid edit" data-submit="semester"><label class="wide">First day of the new semester<input type="date" name="from" required value="${isoDay(Date.now())}" max="${isoDay(Date.now())}"></label>
      <p class="note wide">The total starts again from this day. The semester before it stays listed here.</p>
      <button class="main go">Save</button><button type="button" data-do="semester">Cancel</button>${from ? `<button type="button" class="danger wide" data-do="drop-semester">Remove the start on ${day(from)}</button>` : ""}</form>` :
      `<button class="main wide" data-do="new-su">${icon("add")}Add SU purchase</button>`}
    <p class="note">It goes on your semester fees, so it isn't taken from your balance or budgets.</p>`)}
    ${list.length ? panel("Purchases", count(list.length, "purchase"), byDay(list, state.shown, e => line(titleOf(e), `${feesName() === "SU" ? "" : `${e.method} · `}${e.spot || e.category} · ${clock(e.at)}`, rupees(onSU([e])), e.id)) +
      (list.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : "")) : ""}
    ${earlier.length ? panel("Earlier semesters", "", `<dl class="past">${earlier.map(([a, b, n]) => `<div><dt>${a ? `${day(a)} to ${dayBefore(b)}` : `Before ${day(b)}`}</dt><dd>${rupees(n)}</dd></div>`).join("")}</dl>`) : ""}`;
}
const namesIn = text => [...new Map(text.split(/,|&|\band\b/i).map(n => n.trim().slice(0, 50)).filter(Boolean).map(n => [n.toLowerCase(), n[0].toUpperCase() + n.slice(1)])).values()].slice(0, 30);
// A bill on the check screen: d.split is the names, d.ways just a number of people, d.payer who paid if it wasn't you, and d.shares what was
// typed for someone, by name in small letters. Yours is "". Everyone without a typed share splits the rest equally.
const partsOf = d => { const names = d.split === undefined ? 0 : namesIn(d.split).length; return d.split === undefined ? 1 : names ? Math.max(names + 1, payerOf(d) && d.ways || 0) : d.ways || 1; };
const payerOf = d => d.payer && namesIn(d.split || "").find(n => n.toLowerCase() === d.payer.toLowerCase()) || null;
function shareOf(d, who = "") {
  const key = who.toLowerCase(), typed = d.shares || {};
  if (typed[key] !== undefined) return typed[key];
  const set = payerOf(d) ? [] : namesIn(d.split || "").filter(n => typed[n.toLowerCase()] !== undefined).map(n => typed[n.toLowerCase()]);
  return Math.round(Math.max(0, d.price - sum(set, n => n)) / (partsOf(d) - set.length) * 100) / 100;
}
const overBill = d => payerOf(d) ? shareOf(d) > d.price : sum(namesIn(d.split || ""), n => shareOf(d, n)) > d.price + 0.05;
const listed = names => names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

// "Rahul and Priya owe you ₹200 each", "You owe Rahul ₹200"
function whoOwes(d) {
  const names = namesIn(d.split || ""), payer = payerOf(d);
  if (payer) return `You owe ${payer} ${rupees(shareOf(d))}`;
  if (!names.length) return `Friends owe you ${rupees(Math.round((d.price - shareOf(d)) * 100) / 100)}`;
  const each = names.map(n => shareOf(d, n)), same = each.every(n => n === each[0]);
  return same ? `${listed(names)} ${names.length > 1 ? "owe" : "owes"} you ${rupees(each[0])}${names.length > 1 ? " each" : ""}` : listed(names.map((n, i) => `${n} owes you ${rupees(each[i])}`));
}

function splitNote(d) {
  if (partsOf(d) === 1) return "Name the people who shared it, and what they owe is added to Lent and borrowed.";
  if (!d.price) return "Enter the total first.";
  if (overBill(d)) return `Those shares add up to more than ${rupees(d.price)}.`;
  return `Your share is ${rupees(shareOf(d))}. ${whoOwes(d)}, saved under Lent and borrowed.${bySU(d) && !payerOf(d) ? ` All ${rupees(d.price)} goes on your ${d.method}.` : ""}`;
}

// Who paid, and what each one owes
function splitRows(d) {
  const names = namesIn(d.split || ""), payer = payerOf(d);
  if (!names.length || !d.price) return "";
  const share = (label, who) => `<label>${esc(label)}<input name="share" data-who="${esc(who.toLowerCase())}" type="number" inputmode="decimal" min="0" step="any" max="${MOST}" value="${shareOf(d, who)}"></label>`;
  return `<div><p class="ask">Who paid?</p>${chips("Who paid", [["", "You"], ...names.map(n => [n, n])], payer || "", "payer")}</div>
    <div class="grid">${payer ? share("Your share (₹)", "") : names.map(n => share(`${n} owes (₹)`, n)).join("")}</div>`;
}

// Everyone you've lent to or borrowed from, the last one first
const friendsLately = () => people().filter(p => p[0] !== "Friends").sort((a, b) => Math.max(...b[2].map(m => m.at)) - Math.max(...a[2].map(m => m.at))).slice(0, 6).map(p => p[0]);
function splitBox(d) {
  const names = namesIn(d.split).map(n => n.toLowerCase()), known = friendsLately();
  return `<div class="split-by"><label>Split with<input name="split" maxlength="300" autocomplete="off" value="${esc(d.split)}" placeholder="Rahul, Priya"></label>
    ${known.length ? `<div class="chips known" role="group" aria-label="People you've shared with">${known.map(n => `<button data-do="split-with" data-value="${esc(n)}" aria-pressed="${names.includes(n.toLowerCase())}">${esc(n)}</button>`).join("")}</div>` : ""}
    <div class="owing">${splitRows(d)}</div>
    <div class="counted" ${names.length ? "hidden" : ""}><p class="ask">Or only count them</p><div class="chips" role="group" aria-label="Split between">${[2, 3, 4, 5].map(n => `<button data-do="ways" data-value="${n}" aria-pressed="${!names.length && d.ways === n}">÷${n}</button>`).join("")}</div></div>
    <p class="note split" aria-live="polite">${esc(splitNote(d))}</p></div>`;
}

// What others owe for an entry, back on the check screen: {price, split, ways, payer, shares}, or null if a share was changed by hand since
function splitAgain(entry, shares) {
  const bill = Math.round((entry.price + sum(shares, m => m.price)) * 100) / 100, near = (a, b, by = 0.02) => Math.abs(a - b) < by, [only] = shares;
  if (entry.payer) {
    const split = entry.among || entry.payer, equal = near(entry.price, entry.bill / (namesIn(split).length + 1));
    return shares.length === 1 && only.type === "borrowed" && only.who.toLowerCase() === entry.payer.toLowerCase() && near(only.price, entry.price) ? {price: entry.bill, split, payer: entry.payer, shares: equal ? {} : {"": entry.price}} : null;
  }
  const whole = entry.bill && near(entry.bill, bill, 0.1) ? entry.bill : bill, ways = shares.length === 1 && only.who === "Friends" && entry.price ? Math.round(bill / entry.price) : 0;
  if (ways >= 2 && ways <= 9 && near(bill / ways, entry.price)) return {price: whole, split: "", ways};
  if (shares.some(m => m.type !== "lent" || m.who === "Friends")) return null;
  const equal = shares.every(m => near(m.price, entry.price));
  return equal || entry.bill === whole ? {price: whole, split: shares.map(m => m.who).join(", "), shares: equal ? {} : Object.fromEntries(shares.map(m => [m.who.toLowerCase(), m.price]))} : null;
}

const INCOME = /\b(salary|stipend|pocket money|allowance|income|bonus|scholarship|cash ?back|refund|rebate)\b/i;
// What can follow one of those words. Anything else makes it part of a name, such as "income tax" or "bonus chips".
const AFTER_INCOME = /^\s*(?:$|[\d₹.,!]|(?:rs|inr|rupees?|from|of|in|by|via|today|yesterday|this|received|credited|came|got)\b)/i;

// "got 5000 pocket money" is money coming in, not a purchase. Returns what to fill in, or null.
function readMove(text) {
  text = inDigits(text.toLowerCase());
  const price = +(text.match(/\d+(?:\.\d+)?/g) || []).sort((a, b) => b - a)[0];
  if (!price || store.tracks === "calories") return null;
  const owed = readOwed(text, price);
  if (owed) return owed;
  const source = text.match(INCOME), after = source && text.slice(source.index + source[0].length), refund = source?.[0] === "refund" && /^\s*(?:for\b|$)/.test(after.replace(/^[\s\d₹.]+(?:rs|rupees?)?/, ""));
  if (source && !/\b(spent|bought)\b/.test(text) && (refund || AFTER_INCOME.test(after) && !/\b(paid|for)\b/.test(text))) return {type: "income", price, text: source[0][0].toUpperCase() + source[0].slice(1)};
  const from = text.match(/\b(?:got|received)\s+(?:₹|rs\.?\s*)?\d[\d.]*\s*(?:rs\.?|rupees?)?\s+from\s+([a-z ]{2,30})/);  // "got 500 from mom"
  if (from && !/\b(had|ate|drank|bought)\b/.test(text)) return {type: "income", price, text: `From ${from[1].trim().replace(/^./, c => c.toUpperCase())}`};
  return null;
}

// "lent rahul 500", "borrowed 200 from priya", "rahul paid back 300", "paid back priya 200"
function readOwed(text, price) {
  if (/\b(had|ate|drank|bought|eaten)\b/i.test(text)) return null;  // "got back from college, had 2 samosa"
  let rest = ` ${text.toLowerCase().replace(/(\d),(?=\d)/g, "$1").replace(/(?:₹|\brs\.?|\binr)?\s*\d+(?:\.\d+)?\s*(?:rs\.?|rupees?|rupaye|inr|₹)?(?![a-z])/g, " ")} `.replace(/\s+/g, " "), type, what = "";
  if (/ (?:i )?(?:paid back|returned) (?:to )?[a-z]/.test(rest) && /^ (?:i )?(?:paid back|returned)/.test(rest)) type = "paidback";
  else if (/\bi owe [a-z]/.test(rest)) type = "borrowed";
  else if (/\bowes? me\b/.test(rest)) type = "lent";
  else if (/ (?:paid (?:me )?back|paid me|returned|gave back)\b/.test(rest) || /^ (?:i )?got back from /.test(rest)) type = "gotback";
  else if (/\bborrowed\b/.test(rest)) type = "borrowed";
  else if (/\b(?:lent|loaned)\b/.test(rest) || /\bgave (?:to )?[a-z]/.test(rest) && !/\b(donations?|charity|tips?|gifts?|presents?|prasad|fine|deposit|advance|treat|party|exam|test)\b/.test(rest) && !Object.values(SPENDING).some(words => words.test(rest))) type = "lent";
  // "returned shoes 900" is about a purchase, unless it says who to or from
  if (!type || (/\breturned\b/.test(rest) && !/\b(?:to|me)\b/.test(rest) && (/\b(?:refund|shop|amazon|flipkart|myntra)\b/.test(rest) || Object.values(SPENDING).some(words => words.test(rest))))) return null;
  rest = rest.replace(/ for (.+)$/, (_, why) => { what = why.trim(); return " "; }).replace(/\b(i|owes?|have|paid|me|back|returned|got|gave|borrowed|lent|loaned|from|to|today|yesterday|cash|upi|by|in)\b/g, " ").replace(/[^\p{L}\p{M}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
  if (!rest || rest.split(" ").length > 3) return null;
  const who = rest.replace(/(^| )\p{L}/gu, c => c.toUpperCase()), known = people().find(p => p[0].toLowerCase() === who.toLowerCase());
  return {type, price, who: known ? known[0] : who, text: what && what[0].toUpperCase() + what.slice(1)};
}

// "petrol 200 by upi" -> ["petrol 200", "UPI"]
function readMethod(text) {
  let method = null;
  const take = (pattern, name) => { text = text.replace(pattern, () => { method ??= name; return " "; }); };
  take(/[, ]*\b(?:(?:paid|put|added|charged)\s+)?(?:(?:by|in|with|via|on|using|through|from|to|out of)\s+)?(?:(?:the|my)\s+)?(?:su|s\.\s?u\.?|s u)(?:\s+account)?(?![\w'])/gi, "SU");
  take(/[, ]*\b(?:(?:paid|put|charged)\s+)?(?:by|on|with|via|using|through)\s+(?:(?:the|my)\s+)?(?:college\s+)?id(?:\s+card)?\b|[, ]*\bid card\b/gi, "ID");
  take(/[, ]*\b(?:paid\s+)?by\s+(?:my\s+)?(?:parents?|mom|mum|mummy|dad|papa|mother|father)\b|[, ]*\b(?:my\s+)?(?:parents|mom|mum|mummy|dad|papa)\s+paid\b(?!\s+(?:me|back)\b)/gi, "Parents");
  take(/[, ]*\b(?:(?:by|in|with|via|on|using|through|from)\s+)?(?:upi|g ?pay|google pay|phone ?pe|paytm|bhim)\b/gi, "UPI");
  take(/[, ]*\b(?:by|in|with)\s+cash\b|\bcash\s*$/gi, "Cash");
  take(/[, ]*\b(?:by|with|on|using)\s+(?:my\s+)?(?:(?:debit|credit)\s+)?card\b/gi, "Card");
  take(/(?<=\d)\s+(?:(?:debit|credit)\s+)?card\s*$/gi, "Card");  // "medicine 250 card"
  return [text.replace(/\s+/g, " ").trim(), method];
}

// ---- Close to a limit ----

// Every limit and how much of it is used: 0 for under 80%, 1 from 80%, 2 from 100%
function limits() {
  const month = ownMoney(between(monthStart())), eaten = foodsIn(between(dayStart())), {kcal, budget} = store.goals, all = {};
  const add = (key, used, goal, show, name) => { if (goal) all[key] = {used, goal, show, name, level: used >= goal ? 2 : used >= goal * 0.8 ? 1 : 0}; };
  if (store.tracks !== "calories") {
    add("budget", sum(month, e => e.price), budget, rupees, `${monthName()} budget`);
    for (const [c, most] of Object.entries(store.budgets)) add(`b ${c}`, inCategory(month, c), most, rupees, `${c} budget`);
  }
  if (store.tracks !== "money") add("kcal", sum(eaten, i => i.kcal), kcal, n => `${fmt(n)} kcal`, "calorie goal");
  return all;
}

// What to say after logging something: the limits it has just reached. Empty if none.
function reached(before) {
  const now = limits(), news = Object.keys(now).filter(k => now[k].level > (before[k]?.level || 0)).map(k => now[k]).sort((a, b) => b.level - a.level);
  if (news.some(l => l.level === 2)) buzz("wrong");
  return news.slice(0, 2).map(l => l.used > l.goal ? `You're ${l.show(Math.round((l.used - l.goal) * 100) / 100)} over your ${l.name}.` : l.level === 2 ? `That's all of your ${l.name}.` :
    `You've used ${Math.floor(100 * l.used / l.goal)}% of your ${l.name}.`).join(" ");
}

// ---- Your own categories ----

function categoriesPanel() {
  const form = name => `<form class="grid edit" data-submit="category" data-id="${esc(name)}"><label class="wide">Name<input name="name" required maxlength="30" value="${esc(name)}"></label>
    <button class="main go">Save</button><button type="button" data-do="category">Cancel</button>${name ? `<button type="button" class="danger wide" data-do="drop-category" data-id="${esc(name)}">Remove</button>` : ""}</form>`;
  return setting("categories", "Categories", `${Object.keys(CATEGORIES).length}${store.categories.length ? `, ${store.categories.length} of your own` : ""}`, `<p class="note">${Object.keys(BUILT_IN).join(", ")}</p>${store.categories.map(c => state.category === c ? form(c) : line(c, "", "", c, "category")).join("")}
    ${state.category === "" ? form("") : `<button class="link more" data-do="category" data-id="new">${icon("add")}Add a category</button>`}`);
}

function renameCategory(from, to) {
  for (const e of [...store.entries, ...store.shortcuts, ...store.recurring]) if (e.category === from) e.category = to;
  if (store.budgets[from] && to !== "Other") store.budgets[to] = store.budgets[from];
  delete store.budgets[from];
}

// ---- Weight, water and a calorie goal ----

const EXTRAS = {balance: "Balance", people: "Lent and borrowed", savings: "Savings goal", water: "Water", weight: "Weight", fibre: "Fibre and sugar", spots: "Eateries", mess: "Mess menu"};
const OFF_AT_FIRST = ["savings"];
const shows = name => OFF_AT_FIRST.includes(name) ? store.turnedOn.includes(name) : !store.hide.includes(name);

function waterPanel(day) {
  const had = store.water[logDay(day)] || 0, goal = store.goals.water;
  return panel("Water", "", `<div class="water"><button data-do="water" data-value="-1" aria-label="One glass less" ${had ? "" : "disabled"}>${icon("minus")}</button>
    <p role="status"><b class="big" data-count="water">${had}</b> ${goal ? `of ${goal} glasses` : had === 1 ? "glass" : "glasses"}${goal ? `<i class="goal"><u style="width:${Math.min(100, 100 * had / goal)}%"></u></i>` : ""}</p>
    <button data-do="water" data-value="1" aria-label="One more glass">${icon("add")}</button></div>`);
}

// How far along the goal weight is, from 0 to 1, and what to say about it. A goal that's the weight it started from means staying there.
function weightGoal() {
  const {weight: goal, weightFrom: from} = store.goals, now = store.weights[0]?.kg, kg = n => `${fmt(round1(Math.abs(n)), 1)} kg`;
  if (!goal || !now) return null;
  const all = from ? goal - from : 0, off = round1(now - goal);
  if (!all) return {share: Math.max(0, Math.min(1, 1 - (Math.abs(off) - 1) / 5)), says: Math.abs(off) <= 1 ? "On your goal" : `${kg(off)} ${off > 0 ? "above" : "below"} goal`, label: "You", value: kg(now)};
  const share = Math.max(0, Math.min(1, (now - from) / all));
  return {share, says: share === 1 ? "Goal reached" : `${kg(off)} to go`, label: all < 0 ? "Lost" : "Gained", value: share === 1 ? kg(now - from) : `${fmt(share && Math.abs(round1(now - from)), 1)} of ${kg(all)}`};
}

// A kitchen scale. The goal sits in one bowl, and the other fills up on the way there. At the goal, the two are level.
const TILT = 12;
let weighed = 0;  // how full the bowl was when it was last drawn, so it moves from there
function scale({share, label, value}) {
  const was = view === "weight" ? weighed : 0, lean = s => (1 - s) * TILT, side = (sign, s) => {
    const turn = lean(s) * Math.PI / 180;
    return `${(sign * 104 * Math.cos(turn) - sign * 104).toFixed(1)}px, ${(-sign * 104 * Math.sin(turn)).toFixed(1)}px`;
  };
  const bowl = (sign, fill) => `<g class="pan" style="--was:translate(${side(sign, was)});transform:translate(${side(sign, share)})"><g transform="translate(${160 + sign * 104} 26)">
    <path class="string" d="M-44 44L0 0L44 44"/><path class="in" d="M-46 44H46A46 46 0 0 1 -46 44Z"/>${fill}<path class="rim" d="M-46 44H46A46 46 0 0 1 -46 44Z"/></g></g>`;
  weighed = share;
  return `<div class="scale"><svg viewBox="0 0 320 146" role="img" aria-label="${Math.round(100 * share)}% of the way to your goal weight"><clipPath id="bowl"><path d="M-46 44H46A46 46 0 0 1 -46 44Z"/></clipPath>
      <path class="stand" d="M160 26V142M122 142H198"/><g class="beam" style="--was:rotate(${-lean(was).toFixed(2)}deg);transform:rotate(${-lean(share).toFixed(2)}deg)"><path d="M56 26H264"/></g><circle cx="160" cy="26" r="7"/>
      ${bowl(-1, `<path class="goal-kg" d="M-46 44H46A46 46 0 0 1 -46 44Z"/>`)}${bowl(1, `<g clip-path="url(#bowl)"><rect class="so-far" x="-46" y="44" width="92" height="46" style="--was:translateY(${(46 * (1 - was)).toFixed(1)}px);transform:translateY(${(46 * (1 - share)).toFixed(1)}px)"/></g>`)}</svg>
    <dl><div><dt>Goal</dt><dd>${fmt(store.goals.weight, 1)} kg</dd></div><div><dt>${label}</dt><dd>${value}</dd></div></dl></div>`;
}

// What to say instead of setting a goal that could do harm. Height and age are only known from the calorie goal form.
function weightGoalProblem(goal) {
  const {height, age} = store.body || {}, now = store.weights[0]?.kg;
  if (now && goal >= now) return "";
  if (age < 18) return "Under 18, ask a doctor before trying to lose weight. This goal wasn't saved.";
  return height && goal / (height / 100) ** 2 < 18.5 ? `${fmt(goal, 1)} kg is low for your height, so it wasn't saved. A doctor can help you choose a goal.` : "";
}

const weightTile = () => tile("weight", "Weight", store.weights.length ? `${fmt(store.weights[0].kg, 1)} kg` : "");
function weightPage() {
  const all = store.weights, [now] = all, past = now && all.find(w => new Date(now.day) - new Date(w.day) >= 27 * 86400000) || all.at(-1), by = now ? round1(now.kg - past.kg) : 0;
  const points = all.filter(w => new Date(now.day) - new Date(w.day) <= 180 * 86400000).reverse(), x = points.map(w => +new Date(w.day)), y = points.map(w => w.kg);
  const [left, right, low, high] = [x[0], x.at(-1), Math.min(...y) - 0.5, Math.max(...y) + 0.5], path = points.map((_, i) => `${(300 * (x[i] - left) / (right - left || 1)).toFixed(1)},${(70 - 64 * (y[i] - low) / (high - low)).toFixed(1)}`);
  const goal = weightGoal(), form = state.goalForm || !store.goals.weight && {};
  return subPage("Weight", now ? dayName(new Date(`${now.day}T12:00`)) : "", `${now ? `<dl class="weight-now"><dd class="big" data-count="weight">${fmt(now.kg, 1)} kg</dd>${goal ? `<dd role="status">${goal.says}</dd>` : ""}</dl>` : ""}
    ${goal ? scale(goal) : ""}
    ${all.length > 1 ? `<p class="note">${by ? `${fmt(Math.abs(by), 1)} kg ${by > 0 ? "more" : "less"} than` : "The same as"} on ${new Date(`${past.day}T12:00`).toLocaleDateString("en-IN", {day: "numeric", month: "long"})}</p>` : ""}
      ${points.length > 1 ? `<svg class="trend" viewBox="0 0 300 76" preserveAspectRatio="none" role="img" aria-label="Your weight from ${fmt(y[0], 1)} to ${fmt(y.at(-1), 1)} kg"><polyline points="${path.join(" ")}"/></svg>` : ""}
    <form class="grid one" data-submit="weight">${field("Weight today (kg)", "kg", null, 'required min="20" max="400"')}<button>Save</button></form>
    ${form ? `<form class="grid one" data-submit="goal-weight">${field("Goal weight (kg)", "kg", form.kg ?? store.goals.weight, 'required min="20" max="400"')}<button>${store.goals.weight ? "Change" : "Set goal"}</button>
      ${form.problem ? `<p class="wide" role="alert">${esc(form.problem)}</p>` : ""}${state.goalForm && store.goals.weight ? `<div class="wide buttons"><button type="button" data-do="goal-form">Cancel</button><button type="button" class="bad" data-do="no-goal-weight">Remove goal</button></div>` : ""}</form>` :
      `<div class="head"><span>${goal ? "" : `Goal: ${fmt(store.goals.weight, 1)} kg. Save your weight to start.`}</span><button class="link" data-do="goal-form">Change goal</button></div>`}`);
}

const ACTIVITY = [["1.2", "Mostly sitting"], ["1.375", "Light exercise, 1 to 3 days a week"], ["1.55", "Exercise, 3 to 5 days a week"], ["1.725", "Hard exercise, most days"]];
const AIMS = [["0", "Stay the same"], ["-500", "Lose weight slowly"], ["300", "Gain weight slowly"]];

// The Mifflin-St Jeor formula, which is made for adults. Returns {kcal} or {problem}.
function workOutGoal({age, sex, height, kg, activity, aim}) {
  if (age < 18) return {problem: "This formula is for adults. Under 18, ask a doctor what suits you."};
  if (+aim < 0 && kg / (height / 100) ** 2 < 18.5) return {problem: "Your weight is already low for your height, so this won't suggest losing more. A doctor can help you choose a goal."};
  const rest = 10 * kg + 6.25 * height - 5 * age + (sex === "male" ? 5 : -161);
  return {kcal: Math.max(sex === "male" ? 1500 : 1200, Math.round((rest * activity + +aim) / 10) * 10)};
}

function goalForm() {
  const b = store.body || {}, r = state.calc.result;
  return `<form class="grid edit" data-submit="calc">${field("Age", "age", b.age, 'required max="110"')}${select("Sex", "sex", [["male", "Male"], ["female", "Female"]], b.sex)}
    ${field("Height (cm)", "height", b.height, 'required min="100" max="250"')}${field("Weight (kg)", "kg", store.weights[0]?.kg ?? b.kg, 'required min="25" max="400"')}
    <div class="wide">${select("How active you are", "activity", ACTIVITY, b.activity)}</div><div class="wide">${select("What you want", "aim", AIMS, b.aim)}</div>
    ${r ? `<p class="wide" role="status">${r.kcal ? `About <b>${fmt(r.kcal)} kcal</b> a day. This is an estimate.` : esc(r.problem)}</p>` : ""}
    <button class="${r?.kcal ? "" : "main"}">Work it out</button>${r?.kcal ? `<button type="button" class="main go" data-do="use-goal" data-value="${r.kcal}">Use ${fmt(r.kcal)}</button>` : ""}<button type="button" class="${r?.kcal ? "wide" : ""}" data-do="calc">Cancel</button></form>`;
}

function goalsPanel() {
  const {goals, tracks} = store, food = tracks !== "money";
  return `${state.calc ? goalForm() : ""}<form class="grid" data-submit="goals">${food ? field("Calories a day", "kcal", goals.kcal) + field("Protein a day (g)", "protein", goals.protein) + field("Carbs a day (g)", "carbs", goals.carbs) +
      field("Fat a day (g)", "fat", goals.fat) + (shows("fibre") ? field("Fibre a day (g)", "fibre", goals.fibre) + field("Sugar a day (g)", "sugar", goals.sugar) : "") + field("Glasses of water a day", "water", goals.water) : ""}${tracks !== "calories" ? field("Budget a month (₹)", "budget", goals.budget) : ""}
      <button class="main go wide">Save goals</button></form>${food && !state.calc ? `<button class="link start" data-do="calc">Work out my calorie goal</button>` : ""}`;
}

// ---- The first time ----

function setupPage() {
  const on = backupState().on;
  return `<h1>Set up easyTrack</h1>
    ${panel("What to track", "", chips("What to track", Object.entries(KINDS), store.tracks, "tracks"))}
    ${state.calc ? panel("Calorie goal", "", goalForm()) : ""}
    <form class="panel" data-submit="setup"><div class="head"><h2>Goals</h2><span>You can skip these</span></div><div class="grid">${store.tracks !== "money" ? field("Calories a day", "kcal", store.goals.kcal) : ""}${store.tracks !== "calories" ? field("Budget a month (₹)", "budget", store.goals.budget) : ""}</div>
      ${store.tracks !== "money" && !state.calc ? `<button type="button" class="link start" data-do="calc">Work out my calorie goal</button>` : ""}
      <button class="main go wide">Start</button></form>
    ${phone?.web ? panel("Gemini key", geminiKey() ? geminiState().now : "", keyForm()) : ""}
    ${signInPanel()}
    ${!phone?.chooseBackup ? panel("Your log", "", `<p class="note">${ONLINE ? "Without signing in, your log is kept only in this browser." : "Your log is kept only in this browser."}</p><div class="buttons"><button data-do="restore">I have a backup</button></div>`) : panel("Backup", on ? "On" : "", on ? `<p class="note">A copy is saved each time you leave the app.</p>` : `<p class="note">Your log is saved only on this phone. With automatic backup to Google Drive, a lost phone doesn't lose it.</p>
      <div class="buttons"><button data-do="auto-backup">Turn on automatic backup</button><button data-do="restore">I have a backup</button></div>`)}`;
}

function lockPanel() {
  if (!phone?.lockOn) return "";
  const on = phone.lockOn() === true;
  return setting("lock", "App lock", on ? "On" : "Off", `<p class="note">Opens with your fingerprint, or your phone's PIN or pattern. Home screen widgets still show your totals.</p>
    <div class="buttons"><button data-do="lock" data-value="${on ? "off" : "on"}">Turn ${on ? "off" : "on"} the lock</button></div>`);
}

// ---- Backups that save themselves ----

const backupState = () => { try { return JSON.parse(phone?.backupState?.() || "{}"); } catch { return {}; } };
let backedUp = null;

function backUp() {
  const text = JSON.stringify(store);
  if (text === backedUp || !store.entries.length || !backupState().on) return;
  backedUp = text;
  phone.backup(text);
}

function backupPanel() {
  const {on, at, failed} = backupState();
  const auto = Boolean(phone?.chooseBackup);  // a browser has none
  return `${!auto ? `<p class="note">${signedIn() ? "Your log is here and in your Google Drive." : "Everything is saved only in this browser. Clearing its data deletes your log, so save a copy now and then."}</p>` : on ? `<p>${failed ? "The last backup didn't work. Choose the place again." : at ? `Backed up ${dayName(at).toLowerCase()}, ${clock(at)}` : "Saving the first backup…"}</p>
      <p class="note">A copy is saved each time you leave the app. On a new phone, use Restore a backup and pick that file.</p>` :
    `<p class="note">Everything is saved only on this phone. Turn on automatic backup and pick Google Drive, so a lost phone doesn't lose your log.</p>`}
    <div class="buttons">${!auto ? "" : on ? `${failed ? `<button class="main" data-do="auto-backup">Choose the place again</button>` : ""}<button data-do="stop-backup">Turn off automatic backup</button>` : `<button class="main" data-do="auto-backup">Turn on automatic backup</button>`}
      <button data-do="restore">Restore a backup</button><button data-do="backup">Save a copy now</button><button data-do="csv">Save as CSV</button></div>`;
}

// ---- The camera ----

const camera = {stream: null, video: null, timer: null, starting: false, busy: false, last: ""};

function scanPage() {
  const {text, kind, code} = state.scan || {}, waits = state.scan?.reading, menu = state.scanFor;
  return `<section class="panel">${backBar(menu === "mess" ? "Photo of the mess menu" : menu ? `${menu}’s menu` : "Scan")}<div class="camera"><video playsinline muted autoplay aria-label="Camera"></video><i aria-hidden="true"></i></div></section>
    <div class="scan"><p role="status" class="${kind || ""}">${esc(text || menu && "Fit the whole menu in the picture" || "Point at a packet's barcode, or take a photo of a bill, a label or your plate")}</p>
      ${kind === "blocked" || waits ? "" : `<button class="${code ? "" : "main"}" data-do="photo">${icon("camera")}Take a photo</button>${phone?.openPicture ? `<button data-do="picture">Choose a picture</button>` : ""}`}
      ${kind === "key" ? `<button data-do="page" data-value="settings" data-id="key">Open Settings</button>` : ""}
      ${kind === "blocked" ? `<button data-do="mic-settings">Open settings</button>` : code ? `<div class="buttons"><button data-do="label" data-value="${esc(code)}">Type in the label</button><button data-do="rescan">Scan again</button></div>` : ""}
      ${menu ? "" : `<form class="grid" data-submit="barcode"><label>Or type the number<input name="code" inputmode="numeric" pattern="[0-9 ]{8,14}" required autocomplete="off"></label><button>Find</button></form>`}</div>`;
}

function stopCamera() {
  clearTimeout(camera.timer);
  camera.stream?.getTracks().forEach(t => t.stop());
  camera.stream = camera.video = null;
}

// Runs after every draw: the camera is on only while its page is showing
async function runCamera() {
  const video = $(".camera video");
  if (!video || document.hidden) return stopCamera();
  if (camera.stream) {  // the same picture carries on after the page is drawn again
    if (video !== camera.video) video.replaceWith(camera.video);
    return camera.video.play().catch(() => {});
  }
  if (camera.starting || state.scan?.kind === "blocked") return;
  camera.starting = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: "environment", width: {ideal: 1920}, height: {ideal: 1080}}});
    camera.stream = stream;
    window.ZXing || await new Promise((done, failed) => document.head.append(Object.assign(document.createElement("script"), {src: "zxing.js", onload: done, onerror: failed})));
  } catch (error) {
    state.scan = {kind: "blocked", text: error.name === "NotAllowedError" ? "Camera blocked. Allow it for easyTrack, or type the number." : "The camera didn't start. Type the number under the barcode instead."};
  }
  camera.starting = false;
  if (state.page !== "scan" || state.draft || document.hidden) return stopCamera();
  if (state.scan?.kind === "blocked") return draw();
  camera.video = $(".camera video");
  camera.video.srcObject = camera.stream;
  camera.last = "";
  look();
}

// Reads the middle of the picture about seven times a second. A code counts once it's read the same twice.
function look() {
  const video = $(".camera video");
  clearTimeout(camera.timer);
  if (!video || !camera.stream) return;
  if (video.videoWidth && !camera.busy && !state.scan?.code && !state.scan?.reading && !state.scanFor) {
    const code = barcodeIn(video);
    if (code && code === camera.last) { camera.last = ""; foundBarcode(code); } else if (code) camera.last = code;
  }
  camera.timer = setTimeout(look, 140);
}

const sheet = document.createElement("canvas");
let reader;
function barcodeIn(video) {
  const {videoWidth: w, videoHeight: h} = video, wide = Math.min(w, 1000);
  sheet.width = wide; sheet.height = Math.round(wide * h / w / 2);
  sheet.getContext("2d", {willReadFrequently: true}).drawImage(video, 0, h / 4, w, h / 2, 0, 0, sheet.width, sheet.height);
  const {BinaryBitmap, HybridBinarizer, HTMLCanvasElementLuminanceSource, MultiFormatReader, DecodeHintType, BarcodeFormat} = ZXing;
  if (!reader) (reader = new MultiFormatReader()).setHints(new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]], [DecodeHintType.TRY_HARDER, true]]));
  try { return reader.decode(new BinaryBitmap(new HybridBinarizer(new HTMLCanvasElementLuminanceSource(sheet)))).getText(); } catch { return null; }
}

async function foundBarcode(code) {
  code = code.replace(/\D/g, "");
  camera.busy = true;
  buzz("tap");
  const say = (text, more) => { state.scan = {text, ...more}; if (state.page === "scan" && !state.draft) draw(); };
  let food = OWN.find(f => f.barcode === code), problem = "";
  if (!food) {
    say(`Found ${code}. Looking it up…`);
    try { const packet = await packetFor(code); if (packet) food = saveOwnFood(packet); } catch (error) { console.log("lookup failed:", error); problem = "Couldn't reach Open Food Facts. Check your internet."; }
  }
  camera.busy = false;
  if (state.page !== "scan" || state.draft) return;
  if (!food) { buzz("wrong"); return say(problem || "Open Food Facts has no calories for this packet yet. Take a photo of its nutrition label instead.", {code, kind: "unclear"}); }
  state.scan = null;
  logPacket(food);
}

function logPacket(food) {
  startDraft({text: food.name, scanned: true, back: addPage(), kind: store.tracks === "money" ? "money" : store.tracks, items: store.tracks === "money" ? [] : [portionOfPacket(food)],
    price: store.tracks === "calories" ? null : food.price_own ?? null});
  suggestPrice();
  draw();
}

// The picture on the screen now goes to Gemini: a bill becomes an entry, a label becomes a food to check
function takePhoto() {
  const video = $(".camera video");
  if (video?.videoWidth) return usePhoto(video, video.videoWidth, video.videoHeight);
}

// A picture chosen from the phone, in base64
async function usePicture(text) {
  if (state.page !== "scan" || state.draft) return;
  try {
    const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0)), picture = await createImageBitmap(new Blob([bytes]));
    await usePhoto(picture, picture.width, picture.height);
  } catch (error) { console.log("picture failed:", error); notice("That picture couldn't be opened."); }
}

async function usePhoto(picture, width, height) {
  const key = geminiKey(), code = state.scan?.code, menu = state.scanFor;
  const say = (text, kind) => { camera.busy = false; buzz("wrong"); if (state.page !== "scan" || state.draft) return; state.scan = {text, kind, code}; draw(); };
  if (!key) return say("Reading photos needs the free Gemini key. You can add it in Settings.", "key");
  const size = Math.min(1, (menu ? 2200 : 1600) / Math.max(width, height)), photo = document.createElement("canvas");
  photo.width = width * size; photo.height = height * size;
  photo.getContext("2d").drawImage(picture, 0, 0, photo.width, photo.height);
  camera.busy = true;
  state.scan = {text: "Reading the photo…", reading: true, code};
  draw();
  $(".camera video")?.pause();
  const jpeg = photo.toDataURL("image/jpeg", 0.85).split(",")[1];
  let seen;
  try { seen = menu ? await readMenu(jpeg, key, menu === "mess" ? "mess" : "prices") : await readPhoto(jpeg, key); } catch (error) {
    console.log("photo failed:", error);
    return say(error instanceof GeminiError ? error.message : "That photo couldn't be read. Try again.");
  }
  camera.busy = false;
  if (state.page !== "scan" || state.draft) return;
  if (menu) return menuRead(menu, seen) || say("I couldn't read a menu in that. Get closer, or try one part at a time.");
  if (seen.kind === "other") return say("I couldn't find food, a bill or a nutrition label in that. Hold the phone closer and try again.");
  state.scan = null;
  buzz("tap");
  if (seen.kind === "label") {
    ACTIONS.page("foods");
    state.ownFood = {...seen.food, barcode: code || null, thenLog: true};
    draw();
    return $('[data-submit="own-food"]').scrollIntoView({block: "center"});
  }
  if (seen.kind === "food") {
    if (store.tracks === "money") { ACTIONS.page("scan"); return say("That's food. Turn on calories in Settings to log it."); }
    startDraft({text: seen.items.map(i => i.name).join(", "), back: addPage(), kind: "calories", about: "From your photo. The foods and amounts are guesses, so check each one.", items: seen.items.map(i => Object.assign(draftItem(i), {typical: true}))});
    return draw();
  }
  const foods = seen.items.length && store.tracks !== "money";
  if (!foods && store.tracks === "calories") { ACTIONS.page("scan"); return say("That bill has no food to log."); }
  startDraft({text: seen.shop || "Bill", scanned: true, back: addPage(), kind: foods ? store.tracks : "money", price: store.tracks === "calories" ? null : seen.total || null, category: seen.items.length ? "Food" : seen.category, items: foods ? seen.items.map(i => draftItem(i)) : []});
  draw();
}

// A small packet is eaten whole. From a big one it's a serving, or 100 g with the amount open to change.
function portionOfPacket(food) {
  const whole = food.serving_unit !== "pack" || !food.noPack && food.pack_g <= 200, unit = whole ? food.serving_unit : food.serving_g ? "serving" : "gram";
  return Object.assign(draftItem({name: food.name, food, options: [food], quantity: unit === "gram" ? 100 : 1, unit}), {open: !whole});
}

// One packet from Open Food Facts as a food of your own, or null if it isn't there or has no calories
async function packetFor(code) {
  const answer = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_en,brands,product_quantity,serving_quantity,nutriments`, {signal: AbortSignal.timeout(12000)});
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error(answer.status);
  const {product} = await answer.json(), about = product?.nutriments || {}, name = (product?.product_name_en || product?.product_name || "").trim();
  const per100 = key => [about[`${key}_100g`], about[`${key}_prepared_100g`]].map(Number).find(n => isFinite(n) && n >= 0 && n <= 1000) ?? null;
  const kcal = per100("energy-kcal"), brand = (product?.brands || "").split(",")[0].trim();
  if (!name || kcal === null) return null;
  const size = n => +n > 0 && +n <= 5000 ? +n : null, pack = size(product.product_quantity), serving = size(product.serving_quantity), grams = pack || 100;
  const one = key => { const n = per100(key); return n === null ? null : round1(n * grams / 100); };
  return {id: newId(), name: (brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name).slice(0, 100), unit: "pack", grams, serving: serving !== pack ? serving : null, noPack: !pack,
    kcal: one("energy-kcal"), protein_g: one("proteins"), carbs_g: one("carbohydrates"), fat_g: one("fat"), fibre_g: one("fiber"), sugar_g: one("sugars"), price: null, barcode: code, scanned: true};
}
