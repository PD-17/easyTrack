// Labels: the person's own names for what they spend on, such as a trip, or ANC for the shop that Google Pay calls Sodexo.
// All of them are in store.labels:
//   "sodexo": {said: "Sodexo", name: "ANC", category: "Food", part: true}  Payments to Sodexo get the label ANC. With part, any payee that has it in its name counts.
//   "#goa trip": {said: "", name: "Goa trip"}  The label itself. It doesn't need anyone who is paid.
// An entry keeps a label only if it was chosen by hand ("" is none). Otherwise it has the one of who was paid, or of a place with the same name.

const MOST_IN_LABEL = 40;
const labelKey = name => `#${name.toLowerCase()}`;
const isLabel = name => Object.values(store.labels).some(l => l.name === name);

// The row of store.labels for someone who was paid
function labelFor(payee) {
  const said = oneWord(payee), same = key => key === said;
  return Object.entries(store.labels).filter(([key, l]) => same(key) || l.part && said.includes(key) || said.length > 9 && key.startsWith(said))  // banks cut long names short
    .map(l => l[0]).sort((a, b) => same(b) - same(a) || b.length - a.length)[0] || null;
}
const ownLabel = e => e.payee && store.labels[labelFor(e.payee)]?.name || e.spot && isLabel(e.spot) && e.spot || "";
const labelOf = e => e.label ?? ownLabel(e);
// On a line that already says the same as its title or place, a label says nothing new
const labelNote = e => { const name = state.page !== "label" && labelOf(e); return name && name !== titleOf(e) && name !== e.spot && name; };

// Every label with its entries, the last used first
function allLabels() {
  const all = new Map(), one = name => all.get(name) || all.set(name, {name, entries: [], payees: []}).get(name);
  for (const e of store.entries) { const name = labelOf(e); if (name) one(name).entries.push(e); }
  for (const [key, l] of Object.entries(store.labels)) { const {payees} = one(l.name); if (l.said) payees.push([key, l]); }
  return [...all.values()];
}

// A label as typed. One that exists already, or an eatery, keeps its own spelling.
function labelNamed(typed) {
  const name = typed.replace(/\s+/g, " ").trim().replace(/^#\s*/, "").slice(0, MOST_IN_LABEL).trim(), same = other => other.toLowerCase() === name.toLowerCase();
  return allLabels().find(l => same(l.name))?.name || spotNamed(name)?.name || name;
}
const keepLabel = name => { if (!isLabel(name)) store.labels[labelKey(name)] = {said: "", name}; };

// ---- On the check screen ----

const NEW = "#";  // can't be a label, since a # in front is left out
function labelPill(d) {
  const now = labelOf(d), names = allLabels().map(l => l.name), shown = d.label === undefined && now === d.spot ? "" : now;
  return pill("Label", "label", [["", "No label"], [NEW, "New label"], ...[...new Set([...(now ? [now] : []), ...names])].slice(0, 60).map(n => [n, n])], shown, "Label");
}
const newLabelBox = d => d.naming ? `<div class="grid"><label class="wide">New label<input name="new-label" maxlength="${MOST_IN_LABEL}" autocomplete="off" enterkeyhint="done"></label></div>` : "";

function pickLabel(d, value) {
  d.naming = value === NEW;
  if (!d.naming) return d.label = value;
  setTimeout(() => setTimeout(() => $('[name="new-label"]')?.focus(), 0), 0);  // once the screen has been drawn
}
function typeLabel(d, value) {
  const name = labelNamed(value);
  if (name) d.label = name;
  d.naming = false;
}
// What the saved entry keeps of it
function labelToSave(d) {
  if (d.label === undefined || d.label === null) return {};
  if (d.label) keepLabel(d.label);
  return d.label === ownLabel(d) ? {} : {label: d.label};
}

// ---- The pages ----

const labelNameForm = name => `<form class="grid edit" data-submit="label-name" data-id="${esc(name)}"><label class="wide">${name ? "Name" : "New label"}<input name="name" required maxlength="${MOST_IN_LABEL}" autocomplete="off" value="${esc(name)}"></label>
  <button class="main go">Save</button><button type="button" data-do="label-edit">Cancel</button>${name ? `<button type="button" class="danger wide" data-do="label-remove">Remove this label</button>` : ""}</form>`;

function labelsPage() {
  const all = allLabels();
  return subPage("Labels", "", `<p class="note">${all.length ? "What you've spent on each, in all. Choose a label when you check an entry." : "Give expenses a name of your own, such as a trip, and see what it cost in all. Choose a label when you check an entry."}</p>
    ${all.length ? `<div class="cards">${all.map(({name, entries, payees}) => { const paid = purchases(entries);
      return `<button class="card" data-do="open-label" data-id="${esc(name)}"><b>${esc(name)}</b>${paid.length ? `<span>${rupees(sum(paid, e => e.price))}</span>` : ""}<small>${paid.length ? count(paid.length, "purchase") : payees.length ? `Paid to ${esc(payees[0][1].said)}` : "Not used yet"}</small></button>`; }).join("")}</div>` : ""}
    ${state.labelEdit ? labelNameForm("") : `<button class="link more" data-do="label-edit">${icon("add")}Add a label</button>`}`);
}

// What a label cost in each of its months, and the calories in it
function labelMonths({name, entries}) {
  const months = [...new Set(entries.map(e => monthOf(e.at)))].slice(0, 12), food = store.tracks !== "money";
  if (!months.some(n => n < 0)) return [];  // this month is at the top already
  const rows = months.map(n => { const there = entries.filter(e => monthOf(e.at) === n), paid = purchases(there); return [n, sum(paid, e => e.price), paid.length, food ? sum(there, kcalOf) : 0]; }), most = Math.max(...rows.map(r => r[1]), 1);
  return rows.map(([n, paid, times, kcal]) => [`${monthName(n)} ${new Date(monthStart(n)).getFullYear()}`, rupees(paid), paid / most, [times && count(times, "purchase"), kcal && `${fmt(kcal)} kcal`].filter(Boolean).join(" · "), false, {label: name, month: n, ...(!times && {measure: "kcal"})}]);
}

function labelPage() {
  const one = allLabels().find(l => l.name === state.labelled);
  if (!one) { state.page = "labels"; return labelsPage(); }
  const paid = purchases(one.entries), month = paid.filter(e => e.at >= monthStart()), others = PAID_OTHERWISE.map(([method, says]) => [sum(paid.filter(e => e.method === method), e => e.price), says]).filter(o => o[0]), first = paid.at(-1);
  return `${topBar(one.name, `<button class="link" data-do="label-edit">${state.labelEdit ? "Done" : "Edit"}</button>`)}
    ${state.labelEdit ? labelNameForm(one.name) : ""}
    ${strip([cell("In all", rupees(sum(paid, e => e.price)), first ? `${count(paid.length, "purchase")} since ${new Date(first.at).toLocaleDateString("en-IN", {day: "numeric", month: "short"})}` : "No purchases yet"), cell(monthName(), rupees(sum(month, e => e.price)), count(month.length, "purchase"))])}
    ${others.length ? `<p class="note">${others.map(([n, says]) => `${rupees(n)} of it ${says}.`).join(" ")}</p>` : ""}
    ${(rows => rows.length ? panel("By month", "", bars(rows)) : "")(labelMonths(one))}
    ${panel("Used for payments to", "", `<div>${one.payees.map(([key, l]) => state.label?.key === key ? payeeForm() : line(l.said, "On every statement you import", l.category, key, "name-payee")).join("")}</div>
      ${state.label && !state.label.key ? payeeForm() : `<button class="link more" data-do="name-payee">${icon("add")}Add someone you pay</button>`}`)}
    ${one.entries.length ? panel("Entries", "", byDay(one.entries, state.shown, entryRow) + (one.entries.length > state.shown ? `<button class="quiet wide" data-do="more">Show more</button>` : "")) : ""}`;
}

// Renames it everywhere. Nothing that had the label loses it.
function renameLabel(old, name) {
  const had = store.entries.filter(e => labelOf(e) === old);
  for (const [key, l] of Object.entries(store.labels)) if (l.name === old) { if (l.said) store.labels[key] = {...l, name}; else delete store.labels[key]; }
  keepLabel(name);
  for (const s of store.shortcuts) if (s.label === old) s.label = name;
  for (const e of had) {
    if (e.payee && !e.items.length && e.text === old) e.text = name;  // an import is called by its label
    if (e.label === old || labelOf(e) !== name) e.label = name;
  }
}
function removeLabel(name) {
  const rows = Object.entries(store.labels).filter(l => l[1].name === name), had = store.entries.filter(e => e.label === name);
  for (const [key] of rows) delete store.labels[key];
  for (const e of had) delete e.label;
  const cuts = store.shortcuts.filter(s => s.label === name);
  for (const s of cuts) delete s.label;
  state.dropped = {name, rows, had: had.map(e => e.id), cuts: cuts.map(s => s.id)};
}
function bringLabel() {
  const {name, rows, had, cuts = []} = state.dropped;
  for (const s of store.shortcuts) if (cuts.includes(s.id)) s.label ??= name;
  for (const [key, l] of rows) store.labels[key] ??= l;
  for (const e of store.entries) if (had.includes(e.id)) e.label ??= name;
}
function saveLabelName(old, typed) {
  const name = labelNamed(typed), same = name.toLowerCase() === old.toLowerCase(), wanted = same ? typed.replace(/\s+/g, " ").trim().replace(/^#\s*/, "") : name;
  if (!name || !same && allLabels().some(l => l.name === name)) { buzz("wrong"); return notice(name ? `You already have ${name}.` : "Type a label first."); }
  if (old) { if (wanted !== old) renameLabel(old, wanted); } else keepLabel(wanted);
  save(); buzz("done");
  ACTIONS["open-label"]("", wanted);
  notice(old ? "Saved" : `Added ${wanted}`, null, true);
}

// ---- Someone who is paid, and the label their payments get ----

// An eatery whose name is in the payee's: "Dominos Pizza" is Domino's
const spaced = text => ` ${text.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
const spotIn = payee => store.spots.find(s => s.name !== "Mess" && (spaced(payee).includes(spaced(s.name)) || PLACES[s.name]?.payee?.test(payee)))?.name || "";
// How a payment to this payee goes into the log
function knownAs(payee) {
  const label = store.labels[labelFor(payee)];
  if (label) return {name: label.name, spot: spotNamed(label.name)?.name || "", category: Object.hasOwn(CATEGORIES, label.category) ? label.category : "Other"};
  const before = store.entries.find(e => e.payee && e.payee === payee), spot = before ? before.spot || "" : spotIn(payee);
  return {name: payee, spot, category: before?.category || (spot ? "Food" : Object.keys(SHOPS).find(c => SHOPS[c].test(payee)) || Object.keys(SPENDING).find(c => SPENDING[c].test(payee.toLowerCase())) || "Other")};
}

// On a label's own page, the label is already known. On a statement, the payee is.
function payeeForm() {
  const {key, payee, said, name, category} = state.label, here = state.page === "label", names = [...new Set([...store.spots.map(s => s.name), ...allLabels().map(l => l.name)])].slice(0, 16);
  return `<form class="grid edit" data-submit="label" data-id="${esc(key || payee || "new")}">${payee ? `<p class="wide"><b>${esc(payee)}</b></p>` : `<label class="wide">Name on the statement<input name="said" required maxlength="60" autocomplete="off" placeholder="Sodexo" value="${esc(said || "")}"></label>`}
    ${here ? "" : `<label class="wide">Your label<input name="name" required maxlength="${MOST_IN_LABEL}" autocomplete="off" value="${esc(name || "")}"></label>
    ${names.length ? `<div class="wide">${chips("Labels and eateries", names.map(n => [n, n]), names.find(n => n.toLowerCase() === (name || "").toLowerCase()), "label-spot")}</div>` : ""}`}
    <div class="wide">${select("Category", "category", categories(), category || "Other")}</div>
    <button class="main go">Save</button><button type="button" data-do="label-close">Cancel</button>${key ? `<button type="button" class="danger wide" data-do="drop-label">${here ? `Remove ${esc(said)}` : "Remove this label"}</button>` : ""}</form>`;
}

function openLabel(key, payee) {
  const l = store.labels[key], now = state.label, name = state.page === "label" ? state.labelled : "";
  state.label = now && (key ? now.key === key && now.payee === payee : now.payee === payee) ? null : l ? {key, payee, ...l} : payee ? {payee, name: "", category: knownAs(payee).category} :
    {name, category: store.entries.find(e => labelOf(e) === name)?.category || "Other"};
}

// Saves who it's for, and uses it on this statement and on payments that were imported before
function savePayee(given) {
  const old = state.label, said = (old.payee && !old.key ? old.payee : given.said || old.said).trim(), key = old.key && oneWord(said) === oneWord(old.said) ? old.key : oneWord(said), name = labelNamed(given.name ?? old.name);
  if (!name || key.length < 3) { buzz("wrong"); return notice(name ? "The name on the statement needs at least 3 letters." : "Type a label first."); }
  const was = new Map(store.entries.filter(e => e.payee).map(e => [e, [e.payee, knownAs(e.payee).name]]));
  if (old.key && old.key !== key) delete store.labels[old.key];
  store.labels[key] = {said, name, category: given.category, ...((old.key ? old.part : !old.payee) && {part: true})};
  let changed = 0;
  for (const [e, names] of was) {
    if (labelFor(e.payee) !== key) continue;
    const {spot, category} = knownAs(e.payee), before = JSON.stringify(e);
    if (!e.items.length && names.includes(e.text)) { Object.assign(e, {text: name, category}); if (spot) e.spot = spot; else delete e.spot; } else if (spot && !e.spot) e.spot = spot;
    if (JSON.stringify(e) !== before) changed++;
  }
  relabel();
  state.label = null; save(); buzz("done");
  notice(`${said} is now ${name}${changed ? `. ${count(changed, "older payment")} changed too` : ""}`, null, true);
}
function dropPayee() {
  const {key, name} = state.label, here = state.page === "label";
  delete store.labels[key];
  if (here) keepLabel(name);  // the label itself stays
  state.label = null; relabel(); save();
  notice(here ? "Removed. The label stays." : "Label removed");
}
// A payment the person changed by hand stays as they left it
function relabel() { for (const r of state.file?.rows || []) if (!r.changed) { const as = knownAs(r.payee); if (r.out) Object.assign(r, as); else r.name = as.name; } }
