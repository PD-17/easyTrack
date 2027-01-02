// Statements from PNB and Google Pay. The PDF is read on this phone, compared with the log, and only what's missing is offered.

const STATEMENTS = {pnb: {name: "PNB", how: "In PNB ONE or net banking, open your account statement, choose the dates and download the PDF."},
  gpay: {name: "Google Pay", how: "In Google Pay, open See transaction history, tap the three dots at the top, then Get statement."}};

const choosePage = () => subPage("Import a statement", "", `<p class="note">Finds payments you forgot to log, and skips the ones you already did.</p>
  <div class="buttons"><button data-do="import" data-value="pnb">PNB</button><button data-do="import" data-value="gpay">Google Pay</button></div>`) + `<section class="panel"><button class="line" data-do="page" data-value="labels"><span><b>Labels</b><small>Your own names for the people and shops you pay</small></span>${icon("right")}</button></section>`;

// ---- Reading the PDF ----

let pdf;
async function pdfLines(bytes, password) {
  if (!pdf) {
    const [reader, worker] = await Promise.all([import("./pdf.js"), import("./pdf.worker.js")]);
    globalThis.pdfjsWorker = worker;  // so it runs in this page, without a worker file to fetch
    pdf = reader;
  }
  const file = await pdf.getDocument({data: bytes.slice(), password, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0}).promise, lines = [];
  for (let n = 1; n <= Math.min(file.numPages, 200); n++) {
    const {items} = await (await file.getPage(n)).getTextContent(), rows = [];
    for (const i of items.filter(i => i.str.trim())) {
      const [x, y] = [i.transform[4], i.transform[5]], row = rows.find(r => Math.abs(r.y - y) < 3);
      if (row) row.parts.push({x, end: x + i.width, text: i.str}); else rows.push({page: n, y, parts: [{x, end: x + i.width, text: i.str}]});
    }
    for (const r of rows.sort((a, b) => b.y - a.y)) { r.parts.sort((a, b) => a.x - b.x); r.text = joined(r.parts); lines.push(r); }
  }
  file.loadingTask?.destroy?.();
  return lines;
}

// Letters drawn one by one are put back together. A real gap becomes a space.
const joined = parts => parts.reduce((all, p, i) => all + (i && p.x - parts[i - 1].end > 1 && !/\s$/.test(all) ? " " : "") + p.text, "").replace(/\s+/g, " ").trim();

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function readDate(text) {
  const [, d, m, y] = text.match(/^(\d{1,2})[\s/.-]*(\d{1,2}|[a-z]{3})[a-z]*[\s,/.-]*(\d{4}|\d{2})$/i) || [], month = isNaN(m) ? MONTHS.indexOf(String(m).toLowerCase()) : m - 1;
  const at = new Date(y < 100 ? 2000 + +y : +y, month, +d, 12);
  return y && month >= 0 && month < 12 && at.getDate() === +d && at.getFullYear() > 2009 ? at.getTime() : null;
}
const money = text => +(text.replace(/,/g, "").match(/\d+(?:\.\d+)?/)?.[0] || 0);

const UPI_NUMBER = /\bUPI\s*(?:transaction|reference|ref\b\.?)\s*(?:ID|number|no\b\.?)?\s*:?\s*/i;
// Google Pay prints what was sent and received in all, without transfers between own accounts. Returns whether the payments add up to it.
function addsUp(all, rows) {
  const printed = all.match(/statement period[\s\S]{0,200}?₹\s*([\d,]+(?:\.\d+)?)\s*₹\s*([\d,]+(?:\.\d+)?)/i), total = out => sum(rows.filter(r => r.out === out && !r.self), r => r.amount);
  return !printed || Math.abs(total(true) - money(printed[1])) < 0.011 && Math.abs(total(false) - money(printed[2])) < 0.011;
}

// Google Pay: a date, "Paid to" or "Received from" and the amount, then the time and the UPI number, then the bank
function readGooglePay(lines) {
  const rows = [];
  let row = null;
  for (const {text} of lines) {
    const start = text.match(/^(\d{1,2}\s+[a-z]{3}[a-z]*,?\s+\d{4})\b\s*(.*)$/i), day = start && readDate(start[1]);
    if (day && !/^\s*(?:-|to\b|–)/i.test(start[2])) rows.push(row = {day, lines: [start[2]]}); else if (row) row.lines.push(text);
  }
  return rows.map(({day, lines}) => {
    // Its number is called "UPI transaction ID" on some statements and "UPI reference number" on others. Some PDFs lose the ₹ sign, so the number that ends the first line is the amount then
    const all = lines.join("\n"), signed = all.match(/(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d{1,2})?)/i), paid = signed || lines[0].match(/\s[^\w\s]*([\d,]*\d(?:\.\d{1,2})?)\s*$/), ref = all.match(new RegExp(`${UPI_NUMBER.source}(\\w+)`, "i"))?.[1], time = all.match(/\b(\d{1,2}):(\d{2})\s*([ap])\.?m/i);
    const way = all.match(/\b(paid to|sent to|received from|self transfer to|refund from|cashback from)\s+/i);
    if (!paid || !way) return null;
    // The name can go on to the next lines, until the bank it was paid by or to
    const kept = [];
    for (const [n, l] of all.slice(way.index + way[0].length).split("\n").entries()) {
      const end = n ? l.search(/\b(?:paid by|paid to|received in|page \d+|note\s*:)/i) : -1, left = (end > 0 ? l.slice(0, end) : end === 0 ? "" : l).replace(!signed && !n ? paid[0].trim() : "", "").replace(/(?:₹|\brs\.?|\binr)\s*[\d,]+(?:\.\d{1,2})?/i, "").replace(/\b\d{1,2}:\d{2}\s*[ap]\.?m\.?/i, "").replace(new RegExp(`${UPI_NUMBER.source}\\w*`, "i"), "").trim();
      if (left) kept.push(left);
      if (n && end >= 0) break;
    }
    const at = new Date(day);
    if (time) at.setHours(time[1] % 12 + (/p/i.test(time[3]) ? 12 : 0), +time[2]);
    return {at: at.getTime(), timed: Boolean(time), out: /^(paid|sent|self)/i.test(way[1]), self: /^self/i.test(way[1]), amount: money(paid[1]), name: calmed(kept.join(" ").slice(0, 80)) || "Google Pay", ref: ref || null};
  }).filter(r => r?.amount > 0);
}

// A bank's table: each row has a date, an amount and the balance after it. The balance says whether money went in or out.
function readBank(lines) {
  const rows = [], MONEY = /(?<![\d.,/-])\d[\d,]*\.\d{2}(?!\d)(?:\s*\(?(?:cr|dr)\b\.?\)?)?/gi, DATE = /(?<!\d)(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}[\s-][a-z]{3}[\s,-]+\d{2,4})(?!\d)/i;
  let columns = null, loose = [], page = 0, above = false;
  const isHead = t => /\bbalance\b/i.test(t) && /(withdraw|debit|\bdr\b|deposit|credit)/i.test(t) && !/\d\.\d{2}/.test(t);
  for (const l of lines) {
    if (l.page !== page) { page = l.page; loose = []; }
    if (isHead(l.text)) {
      const at = pattern => { const p = l.parts.find(p => pattern.test(p.text)); return p ? (p.x + p.end) / 2 : null; };
      columns = {out: at(/withdraw|debit|\bdr\b/i), in: at(/deposit|credit|\bcr\b/i)}; loose = []; l.head = true;
      continue;
    }
    const date = l.text.match(DATE), day = date && date.index < 40 && readDate(date[1]), found = [...l.text.matchAll(MONEY)];
    if (day && found.length && /\d/.test(l.text)) {
      const numbers = found.map(f => ({value: money(f[0]), sign: /dr/i.test(f[0]) ? -1 : 1, marked: /[cd]r/i.test(f[0]), text: f[0], x: placeOf(l, f.index + f[0].length / 2)}));
      const balance = numbers.findLast(n => n.marked) || numbers.at(-1), before = numbers.filter(n => n !== balance && n.value > 0), amount = before.at(-1);
      if (!rows.some(r => r.page === page)) above = loose.length > 0;  // text that's centred on its row starts above it
      const row = {page, y: l.y, day, balance: balance.value * balance.sign, amount: amount?.value || 0, x: amount?.x, words: [], more: []};
      row.words = [l.text.replace(date[0], " ").replace(MONEY, " ").replace(DATE, " ")];
      rows.push(row);
      if (above) for (const w of loose) nearest(rows, w).more.push(w);
      loose = [];
    } else if (/opening balance|closing balance|brought forward|grand total|^page\b|page \d+ of|statement of|computer.generated|does not require/i.test(l.text)) loose = [];
    else if (above) loose.push(l);
    else if (rows.at(-1)?.page === page) rows.at(-1).more.push(l); else loose.push(l);
  }
  for (const r of rows) { r.more.sort((a, b) => b.y - a.y); r.words = [...r.more.filter(w => w.y > r.y).map(w => w.text), ...r.words, ...r.more.filter(w => w.y <= r.y).map(w => w.text)].join(" ").replace(/\s+/g, " ").trim(); }
  // Oldest first or newest first: whichever makes the balances add up
  const fits = (a, b) => Math.abs(Math.abs(b.balance - a.balance) - b.amount) < 0.011, up = rows.filter((r, i) => i && fits(rows[i - 1], r)).length, down = rows.filter((r, i) => i && fits(r, rows[i - 1])).length;
  if (down > up) rows.reverse();
  let unsure = 0;
  const read = rows.map((r, i) => {
    if (!r.amount) return null;
    let out = null;
    if (i && fits(rows[i - 1], r)) out = r.balance < rows[i - 1].balance;
    else if (columns && columns.out !== null && columns.in !== null) { out = Math.abs(r.x - columns.out) < Math.abs(r.x - columns.in); if (i) unsure++; }
    else if (/\/(dr|cr)\b/i.test(r.words)) { out = /\/dr\b/i.test(r.words); if (i) unsure++; }
    if (out === null) { unsure++; return null; }
    const ref = r.words.replace(/\s/g, "").match(/(?<!\d)\d{12}(?!\d)/)?.[0] || null;
    return {at: r.day, timed: false, out, amount: r.amount, name: payeeIn(r.words), ref, cash: out && /\b(atm|cash wdl|cash withdrawal|awb|nfs)\b/i.test(r.words), key: `${isoDay(r.day)} ${out ? "-" : "+"}${r.amount} ${r.balance}`};
  }).filter(Boolean);
  return {rows: read, unsure};
}
const nearest = (rows, w) => rows.slice(-2).reduce((a, b) => b.page === w.page && Math.abs(b.y - w.y) < (a.page === w.page ? Math.abs(a.y - w.y) : Infinity) ? b : a);
function placeOf(line, index) {  // where on the page this character of the line is
  let seen = 0;
  for (const p of line.parts) { const size = p.text.trim().length; if (index <= seen + size + 1) return p.x + (p.end - p.x) * Math.min(1, Math.max(0, (index - seen) / (size || 1))); seen += size + 1; }
  return line.parts.at(-1).end;
}

// "UPI/DR/412345678901/RAMESH K/SBIN/ramesh@ok/Pay" -> "Ramesh K"
function payeeIn(words) {
  const parts = words.split("/").map(p => p.trim()), at = parts.findIndex(p => /^\d[\d\s]{10,}$/.test(p));
  const name = at >= 0 && parts.slice(at + 1).find(p => /^[\p{L}][\p{L}\s.&'-]{1,}$/u.test(p) && !/^(dr|cr|upi|p2a|p2m|payment.*)$/i.test(p));
  const said = (name || words.replace(/\b(UPI|DR|CR|NEFT|IMPS|RTGS|TRF|TO|BY|FROM)\b/g, " ").replace(/\d{6,}|[/|:_*-]+/g, " ")).replace(/\s+/g, " ").trim().slice(0, 60);
  return said ? calmed(said) : "Bank transaction";
}
const calmed = name => name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s.])\p{L}/gu, c => c.toUpperCase()) : name;  // "RAMESH K" -> "Ramesh K"

// ---- Comparing it with the log ----

const SHOPS = {Fun: /\b(pvr|inox|cinepolis|cinemas?|bookmyshow)\b/i, Travel: /\b(railways?|irctc|redbus|uber|rapido|olacabs|makemytrip)\b/i, Bills: /\b(my ?jio|jio|airtel|spotify|netflix)\b/i,
  Food: /\b(swiggy|zomato|blinkit|zepto|domino|pizza|mc ?donald|kfc|burger|cafe|canteen|restaurant|bhojnalaya|dhaba|juice|bakery|sweets|tea|chai|amul|dairy|kitchen|snacks|mess\b)|food/i,
  Shopping: /\b(amazon|flipkart|myntra|ajio|meesho|print|printers|store|super ?market|stationers)\b/i};

function compareRows(read) {
  // A bill you split is logged as your share, so it's compared with the whole amount that left the bank
  const shares = new Map();
  for (const m of store.moves) if (m.from) shares.set(m.from, (shares.get(m.from) || 0) + m.price);
  const logged = [...ownMoney(store.entries).filter(e => e.method !== "Cash" && !e.payer && e.price > 0).map(e => ({x: e, out: true, at: e.at, amount: e.bill || e.price + (shares.get(e.id) || 0)})),
    ...store.moves.filter(m => !m.from).map(m => ({x: m, out: MOVES[m.type].sign < 0, at: m.at, amount: m.price}))];
  const skipped = new Set(store.skipped), used = new Set(), keyOf = r => r.ref || r.key || `${r.at} ${r.out ? "-" : "+"}${r.amount}`;
  const rows = read.map(r => ({...r, key: keyOf(r), payee: r.name, same: logged.find(l => !used.has(l.x) && l.x.ref && l.x.ref === keyOf(r) && used.add(l.x))?.x || null}));
  // Then by amount, within a day. The closest pairs go first, so two chais on one day find their own lines.
  // A payment already brought in from the other app has that app's number, so only numbers of the same kind tell two payments apart
  const fromBank = key => /^\d{4}-\d\d-\d\d [+-]/.test(key);
  const pairs = rows.flatMap(r => r.same ? [] : logged.filter(l => (!l.x.ref || fromBank(l.x.ref) !== fromBank(r.key)) && l.out === r.out && Math.abs(l.amount - r.amount) < 0.011).map(l => ({r, l, far: r.timed ? Math.abs(l.at - r.at) : Math.abs(new Date(isoDay(l.at)) - new Date(isoDay(r.at)))})).filter(p => p.far <= 129600000));
  for (const {r, l} of pairs.sort((a, b) => a.far - b.far)) if (!r.same && !used.has(l.x)) { r.same = l.x; used.add(l.x); }
  return rows.sort((a, b) => b.at - a.at).map(r => {
    const friend = people().find(p => p[1] && p[0] !== "Friends" && r.name.toLowerCase().split(" ")[0] === p[0].toLowerCase().split(" ")[0]);
    const left = skipped.has(r.key), as = knownAs(r.payee);
    return {...r, left, on: !r.same && !left && !r.cash && !r.self, ...as,
      as: r.out ? friend && friend[1] < 0 ? "paidback" : "spent" : friend && friend[1] > 0 ? "gotback" : "income", who: friend?.[0] || ""};
  });
}

// ---- The screens ----

async function openStatement(text) {
  if (state.page !== "statement") return;
  state.file = {from: state.file?.from, bytes: Uint8Array.from(atob(text), c => c.charCodeAt(0))};
  await unlockStatement();
}

async function unlockStatement(password) {
  const f = state.file;
  Object.assign(f, {reading: true, problem: ""});
  draw();
  try {
    if (String.fromCharCode(...f.bytes.slice(0, 1024)).indexOf("%PDF") < 0) throw new Error("not a pdf");
    const lines = await pdfLines(f.bytes, password), all = lines.map(l => l.text).join("\n");
    const gpay = (all.match(/^.*\b(paid to|received from)\b/gim) || []).length > 0 && (UPI_NUMBER.test(all) || /google pay/i.test(all));
    const found = gpay ? {rows: readGooglePay(lines), unsure: 0} : readBank(lines);
    if (state.file !== f) return;
    Object.assign(f, {locked: false, bytes: null, name: gpay ? "Google Pay" : /punjab national|\bpnb\b|\bpunb/i.test(all) ? "PNB" : "Bank", unsure: found.unsure, off: gpay && !addsUp(all, found.rows)});
    if (found.rows.length) f.rows = compareRows(found.rows);
    else f.problem = all.trim() ? "I couldn't find any payments in that PDF. Check that it's the statement itself." : "That PDF is only a picture, so it can't be read. Download the statement again from the app.";
  } catch (error) {
    if (state.file !== f) return;
    if (error?.name === "PasswordException") Object.assign(f, {locked: true, problem: password ? "That password didn't open it." : ""});
    else { console.log("statement failed:", error); f.problem = "That file couldn't be read. Choose the statement as a PDF."; }
  }
  f.reading = false;
  buzz(f.problem ? "wrong" : "tap");
  if (state.page === "statement") draw();
}

function rowView(r) {
  const n = state.file.rows.indexOf(r), open = state.file.open === n, about = [until(r.at), r.out ? r.as === "paidback" ? `You paid ${r.who} back` : r.spot && r.spot !== r.name ? r.spot : r.category : r.as === "gotback" ? `${r.who} paid you back` : "Income", r.cash && "Cash withdrawal", r.self && "To your own account"].filter(Boolean).join(" · ");
  return `<div class="row" data-row="${n}"><button class="tick" data-do="row-on" data-id="${n}" role="checkbox" aria-checked="${r.on}" aria-label="Add ${esc(r.name)}, ${rupees(r.amount)}">${icon("check")}</button>
    ${line(r.name, about, `${r.out ? "" : "+"}${rupees(r.amount)}`, n, "row-open")}
    ${open ? `<div class="grid edit"><label class="wide">Name<input name="name" maxlength="80" value="${esc(r.name)}"></label>${!r.out ? "" : select("Category", "category", categories(), r.category) + (store.spots.length ? select("Where", "spot", [["", "Not set"], ...store.spots.map(s => [s.name, s.name])], r.spot) : "")}
      ${r.who ? `<div class="wide">${select("What it was", "as", r.out ? [["spent", "A purchase"], ["paidback", `You paid ${r.who} back`]] : [["income", "Income"], ["gotback", `${r.who} paid you back`]], r.as)}</div>` : ""}</div>` : ""}</div>`;
}

// Everyone paid in this statement, the most often first. A tap gives them a label, and the tick takes all their payments or none.
function payeesPanel(out) {
  const all = new Map(), f = state.file;
  for (const r of out) { const key = labelFor(r.payee) || oneWord(r.payee); all.set(key, [...(all.get(key) || []), r]); }
  const sorted = [...all].sort((a, b) => b[1].length - a[1].length || sum(b[1], r => r.amount) - sum(a[1], r => r.amount)), shown = f.everyone ? sorted : sorted.slice(0, 6);
  return panel("Who you paid", "Tap to label", `<div>${shown.map(([key, rows]) => {
    const on = rows.filter(r => r.on).length, label = store.labels[key], payee = rows[0].payee, title = label?.name || payee;
    return `<div class="row"><button class="tick" data-do="payee-on" data-id="${esc(key)}" role="checkbox" aria-checked="${on === rows.length ? "true" : on ? "mixed" : "false"}" aria-label="Add all from ${esc(title)}">${icon("check")}</button>
      ${line(title, `${count(rows.length, "payment")} · ${label ? label.part ? label.said : payee : knownAs(payee).spot || knownAs(payee).category}`, rupees(sum(rows, r => r.amount)), payee, "payee")}
      ${state.label && state.label.payee === payee ? payeeForm() : ""}</div>`; }).join("")}</div>
    ${sorted.length > shown.length ? `<button class="quiet wide" data-do="everyone">Show all ${sorted.length}</button>` : ""}`);
}
// The payments themselves, some at a time
const paymentsPanel = (title, list) => { const shown = state.file.shown || 15; return panel(title, "Tap to change", `<div>${list.slice(0, shown).map(rowView).join("")}</div>
  ${list.length > shown ? `<button class="quiet wide" data-do="more-rows">Show more of ${list.length}</button>` : ""}`); };

function statementPage() {
  if (!state.file) return choosePage();
  const f = state.file, about = STATEMENTS[f.from] || STATEMENTS.pnb;
  if (!f.rows) return `${topBar(`${about.name} statement`)}
    <section class="panel">${f.reading ? `<div class="doing"><b class="dots" aria-hidden="true"><u></u><u></u><u></u></b><p role="status">Reading the statement<small>It stays on this device</small></p></div>` : `
      ${f.problem ? `<div class="trouble blocked" role="alert"><b>${icon("unclear")}</b><p>${esc(f.problem)}</p></div>` : ""}
      ${f.locked ? `<form class="grid" data-submit="password"><label class="wide">The statement's password<input name="password" type="password" required autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <p class="note wide">${f.from === "pnb" ? "For PNB it's often your full account number. The message that came with the statement says. " : ""}It's used once and not saved.</p><button class="main go wide">Open</button></form>` : `
      <p>${about.how}</p><div class="buttons"><button class="main" data-do="pick-file">Choose the PDF</button></div><p class="note">It's read on this device and isn't sent anywhere.</p>`}`}</section>`;
  const fresh = f.rows.filter(r => !r.same && !r.left), out = fresh.filter(r => r.out), back = fresh.filter(r => !r.out), known = f.rows.filter(r => r.same), left = f.rows.filter(r => !r.same && r.left), on = f.rows.filter(r => r.on);
  return `<section>${topBar(`${f.name} statement`)}<p class="note">${count(f.rows.length, "payment")}, ${until(f.rows.at(-1).at)} to ${until(f.rows[0].at)}. ${known.length ? `${known.length} already in your log.` : ""}</p></section>
    ${f.unsure ? `<div class="trouble offline" role="alert"><b>${icon("unclear")}</b><p>${count(f.unsure, "line")} didn't add up with the balance, so compare this with your statement.</p></div>` : ""}
    ${f.off ? `<div class="trouble offline" role="alert"><b>${icon("unclear")}</b><p>These payments don't add up to the totals printed on the statement, so compare them before you add them.</p></div>` : ""}
    ${out.length ? payeesPanel(out) : ""}
    ${out.length ? paymentsPanel("Money out", out) : ""}
    ${back.length ? paymentsPanel("Money in", back) : ""}
    ${fresh.length ? "" : `<p>Everything in it is already in your log.</p>`}
    ${left.length ? `<details><summary>${left.length} you left out before</summary><div>${left.slice(0, 200).map(rowView).join("")}</div></details>` : ""}
    ${known.length ? `<details><summary>${known.length} already in your log</summary><div>${known.map(r => line(r.same.items ? titleOf(r.same) : r.same.text || MOVES[r.same.type].name, `${until(r.at)} · ${r.name}`, rupees(r.amount), r.key, "nothing")).join("")}</div></details>` : ""}
    <div class="actions"><button class="main go" data-do="save-rows">${on.length ? `${icon("check")}Add ${on.length}` : "Done"}</button><button data-do="page" data-value="money">Cancel</button></div>`;
}

let imported = null;
function saveRows() {
  const {rows} = state.file, on = rows.filter(r => r.on), tags = [], before = limits();
  imported = {entries: [], moves: [], tags, skipped: store.skipped};
  for (const r of rows) {
    if (r.same) { if (!r.same.ref) { tags.push([r.same, r.same.payee, r.same.spot]); r.same.ref = r.key; if (r.same.items) { r.same.payee = r.payee; if (!r.same.spot && r.spot) r.same.spot = r.spot; } } continue; }
    if (!r.on) continue;
    const id = newId();
    if (r.out && r.as === "spent") {
      imported.entries.push(id);
      store.entries.push({id, at: Math.min(r.at, Date.now()), text: r.name.trim() || r.payee, kind: "money", price: r.amount, method: "UPI", category: r.category, items: [], ...(r.spot && {spot: r.spot}), ref: r.key, payee: r.payee});
    } else {
      imported.moves.push(id);
      store.moves.push({id, at: Math.min(r.at, Date.now()), type: r.as, price: r.amount, text: (r.name.trim() || r.payee).slice(0, 100), ...(r.as !== "income" && {who: r.who}), ref: r.key});
    }
  }
  store.skipped = [...new Set([...store.skipped.filter(k => !on.some(r => r.key === k)), ...rows.filter(r => !r.same && !r.on).map(r => r.key)])].slice(-3000);
  store.entries.sort((a, b) => b.at - a.at); store.moves.sort((a, b) => b.at - a.at);
  save();
  ACTIONS.page("money");
  buzz("done");
  const news = reached(before);
  notice(on.length ? `Added ${count(on.length, "payment")}${news ? `. ${news}` : ""}` : "Nothing added", on.length ? "import" : null, true);
  draw();
}

function undoImport() {
  store.entries = store.entries.filter(e => !imported.entries.includes(e.id));
  store.moves = store.moves.filter(m => !imported.moves.includes(m.id));
  for (const [x, payee, spot] of imported.tags) { delete x.ref; if (payee) x.payee = payee; else delete x.payee; if (spot) x.spot = spot; else delete x.spot; }
  store.skipped = imported.skipped;
  save();
  notice("Removed");
}
