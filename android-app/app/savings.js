// Savings goals. Off until they're turned on in Settings, under What to show. What's put aside stays in the balance, since it's still
// in the bank, but it isn't counted as safe to spend. Each amount is a move of money of its own, with the goal it's for.
const savedFor = id => Math.round(sum(store.moves.filter(m => m.goal === id), m => m.type === "saved" ? m.price : -m.price) * 100) / 100;
// A goal is done once what it was for is in the log. If that purchase is deleted, the goal is back.
const isBought = g => Boolean(g.entry && store.entries.some(e => e.id === g.entry));
const openGoals = () => store.savings.filter(g => !isBought(g));
const putAside = () => shows("savings") ? sum(openGoals(), g => Math.max(0, savedFor(g.id))) : 0;

const savingsTile = () => { const goals = openGoals(), all = sum(goals, g => g.target); return tile("savings", "Savings", goals.length ? `${Math.floor(Math.min(100, 100 * putAside() / all))}%` : ""); };

// "₹420 a week gets you there by 1 Mar"
function paceOf(g, left) {
  if (!g.by || left <= 0) return "";
  const end = new Date(`${g.by}T12:00`), days = Math.round((dayStart(+end) - dayStart()) / 86400000), day = end.toLocaleDateString("en-IN", {day: "numeric", month: "short", ...(end.getFullYear() !== new Date().getFullYear() && {year: "numeric"})});
  return days <= 0 ? `You wanted it by ${day}.` : days < 14 ? `${rupees(Math.ceil(left / days))} a day gets you there by ${day}.` : `${rupees(Math.ceil(left / (days / 7)))} a week gets you there by ${day}.`;
}

// Ten notes in a pile, each a tenth of the goal. They turn blue from the bottom up.
const pile = share => `<div class="pile" aria-hidden="true">${[...Array(10)].map((_, n) => `<i><u style="width:${Math.round(100 * Math.max(0, Math.min(1, share * 10 - (9 - n))))}%"></u></i>`).join("")}</div>`;

function savingForm(g) {
  return `<form class="grid edit" data-submit="saving" data-id="${esc(g.id || "")}"><label class="wide">What for<input name="name" required maxlength="60" value="${esc(g.name || "")}" placeholder="Headphones, a trip"></label>
    ${field("How much (₹)", "target", g.target, 'required min="1"').replace('min="0" ', "")}<label>By when<input type="date" name="by" data-optional min="${isoDay(dayStart(Date.now(), 1) + 28800000)}" value="${g.by || ""}"></label>
    <button class="main go wide">Save</button><button type="button" ${g.id ? "" : `class="wide"`} data-do="saving">Cancel</button>${g.id ? `<button type="button" class="danger" data-do="drop-saving" data-id="${esc(g.id)}">Remove</button>` : ""}</form>`;
}
const putForm = m => `<form class="grid edit" data-submit="move" data-id="${esc(m.id || "")}">${field(m.type === "took" ? "Take out (₹)" : "Put aside (₹)", "price", m.price, 'required min="0.01"').replace('min="0" ', "")}
  <label>Day<input type="date" name="day" required value="${isoDay(m.at || Date.now())}" max="${isoDay(Date.now())}"></label>
  <button class="main go wide">Save</button><button type="button" ${m.id ? "" : `class="wide"`} data-do="move">Cancel</button>${m.id ? `<button type="button" class="danger" data-do="drop-move" data-id="${esc(m.id)}">Remove</button>` : ""}</form>`;

function goalCard(g) {
  const saved = savedFor(g.id), left = Math.round((g.target - saved) * 100) / 100, open = state.move?.goal === g.id ? state.move : null, moves = store.moves.filter(m => m.goal === g.id);
  if (state.saving === g.id) return savingForm(g);
  return `<section class="saving"><div class="head"><h2>${esc(g.name)}</h2><span><button class="link" data-do="saving" data-id="${esc(g.id)}">Change</button></span></div>
    <div class="saved">${pile(saved / g.target)}<div><b class="big" data-count="saved ${esc(g.id)}">${rupees(saved)}</b><p>of ${rupees(g.target)}</p><p class="note">${left > 0 ? `${rupees(left)} to go.` : "You've got all of it."} ${paceOf(g, left)}</p></div></div>
    ${open && !open.id ? putForm(open) : `<div class="buttons">${left > 0 ? `<button class="main" data-do="put" data-value="saved" data-id="${esc(g.id)}">${icon("add")}Put money aside</button>` : `<button class="main" data-do="buy" data-id="${esc(g.id)}">Log the purchase</button>`}
      ${saved > 0 ? `<button data-do="put" data-value="took" data-id="${esc(g.id)}">Take out</button>` : ""}</div>`}
    ${moves.slice(0, state.shown).map(m => m.id === open?.id ? putForm(open) : line(m.type === "took" ? "Taken out" : "Put aside", dayName(m.at), `${m.type === "took" ? "−" : "+"}${rupees(m.price)}`, m.id, "open-move")).join("")}
    ${moves.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : ""}</section>`;
}

function savingsPage() {
  const goals = openGoals(), bought = store.savings.filter(isBought), adding = state.saving === "new" || !store.savings.length;
  return subPage("Savings", "", `${goals.length ? goals.map(goalCard).join("") : ""}
    ${adding ? savingForm({}) : `<button class="link more" data-do="saving" data-id="new">${icon("add")}Add a goal</button>`}
    ${goals.length && balanceNow() !== null ? `<p class="note">What you put aside stays in your balance, but it isn't counted as safe to spend.</p>` : ""}`) +
    (bought.length ? panel("Bought", "", bought.map(g => state.saving === g.id ? savingForm(g) : line(g.name, `Saved ${rupees(savedFor(g.id))}`, "", g.id, "saving")).join("")) : "");
}

// "saved 500 for headphones", "put 200 aside". Filled in on the Savings page, to check before it's saved.
function readSaving(text) {
  if (!shows("savings")) return null;
  const said = inDigits(text.toLowerCase()).replace(/(\d),(?=\d)/g, "$1"), goals = openGoals(), price = +said.match(/\d+(?:\.\d+)?/)?.[0];
  if (!goals.length || !price || !/^(?:i )?(?:have )?(?:saved?|put|set|kept?|add(?:ed)?)\b/.test(said) || !/^(?:i )?(?:have )?saved?\b|\baside\b|\b(?:to|into|in|towards?) (?:my )?(?:savings?\b|goal\b)/.test(said) && !goals.some(g => said.includes(g.name.toLowerCase()))) return null;
  const named = goals.find(g => wordsOf(g.name).some(w => w.length > 2 && wordsOf(said).some(other => same(w, other))));
  return {type: "saved", goal: (named || goals[0]).id, price};
}

function saveGoal(given, id) {
  const old = store.savings.find(g => g.id === id), g = {...old, id: old?.id || newId(), name: given.name.trim(), target: Math.round(+given.target * 100) / 100, by: given.by || null};
  store.savings = old ? store.savings.map(x => x === old ? g : x) : [...store.savings, g];
  state.saving = null; save(); notice("Goal saved", null, true); buzz("done");
}

const SAVING_ACTIONS = {
  saving: (_, id) => { Object.assign(state, {saving: id && state.saving !== id ? id : null, move: null}); },
  put: (value, id) => { Object.assign(state, {move: {type: value, goal: id}, saving: null}); },
  buy: (_, id) => { const g = store.savings.find(x => x.id === id); startDraft({kind: "money", text: g.name, price: g.target, category: "Shopping", goal: g.id, back: state.page, items: []}); },
  "drop-saving": (_, id) => {
    const g = store.savings.find(x => x.id === id), moves = store.moves.filter(m => m.goal === id);
    state.removed = [g, moves]; store.savings = store.savings.filter(x => x !== g); store.moves = store.moves.filter(m => m.goal !== id); state.saving = null; save(); notice("Goal removed", "saving");
  }};
function bringGoal() {
  const [g, moves] = state.removed;
  store.savings.push(g); store.moves = [...store.moves, ...moves].sort((a, b) => b.at - a.at); save(); notice("Put back");
}
