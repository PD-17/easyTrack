// The same log on every device, through the person's own Google Drive. The file is in a hidden folder there that only
// easyTrack can open, and it goes straight between this device and Drive. There's no server of ours in between.
const ONLINE = Boolean(window.WEB ? window.WEB.google : window.Phone?.googleKey);
const ABOUT = "https://www.googleapis.com/drive/v3/about?fields=user(permissionId,emailAddress)", DRIVE = "https://www.googleapis.com/drive/v3/files", UPLOAD = "https://www.googleapis.com/upload/drive/v3/files", CLOUD_FILE = "easytrack-log.json";

// What was the same here and in Drive after the last sync: {email, sub, at, file, version, stamp, before, base, prev}.
// base has a short mark for each row, so the next sync can tell what changed here, what changed there, and what was deleted.
const cloud = {busy: false, again: false, trouble: "", key: null, timer: 0, ...(() => { try { return {last: JSON.parse(localStorage.getItem("easytrack-sync")) || null}; } catch { return {last: null}; } })()};
const signedIn = () => Boolean(ONLINE && cloud.last);
function keepCloud() {
  try { if (cloud.last) localStorage.setItem("easytrack-sync", JSON.stringify(cloud.last)); else localStorage.removeItem("easytrack-sync"); } catch (error) { console.log("sync not kept:", error); }
}

// ---- The log as rows: "entry/abc", "goals/kcal" ----

const KEYED = {shortcuts: "id", savings: "id", recurring: "id", foods: "id", spots: "name", weights: "day"}, NAMED = ["goals", "budgets", "water", "names", "mess", "labels"];
const WORDS = ["categories", "semesters", "skipped", "notAgain", "hide", "turnedOn"], SINGLE = ["tracks", "balance", "body", "method", "katori", "payday", "ready"];
const kindOf = key => key.slice(0, key.indexOf("/")), restOf = key => key.slice(key.indexOf("/") + 1);
const isThing = v => v && typeof v === "object" && !Array.isArray(v);
// A row that an older or newer version can't use stays in Drive as it is, and isn't put in the log
function usable(key, value) {
  const kind = kindOf(key);
  if (kind === "entry") return isThing(value) && isFinite(value.at) && Array.isArray(value.items) && value.id === restOf(key);
  if (kind === "move") return isThing(value) && isFinite(value.at) && isFinite(value.price) && Object.hasOwn(MOVES, value.type) && value.id === restOf(key);
  if (KEYED[kind]) return isThing(value) && (kind !== "spots" || Array.isArray(value.menu)) && (kind !== "recurring" || Object.hasOwn(EVERY, value.every)) && (kind !== "savings" || value.target > 0 && typeof value.name === "string");
  if (kind === "labels") return isThing(value) && typeof value.name === "string" && value.name !== "" && typeof value.said === "string" && (value.said !== "" || restOf(key)[0] === "#");
  return NAMED.includes(kind) || WORDS.includes(kind) || kind === "one" && SINGLE.includes(restOf(key));
}
// The same text for the same thing, whatever order its parts are in
const stable = v => Array.isArray(v) ? `[${v.map(stable).join()}]` : isThing(v) ? `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join()}}` : JSON.stringify(v ?? null);
function mark(text) {
  if (text === undefined) return undefined;
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

function rowsOf(log) {
  const rows = new Map(), put = (kind, name, value) => { if (value !== null && value !== undefined) rows.set(`${kind}/${name}`, value); };
  for (const e of log.entries) put("entry", e.id, e);
  for (const m of log.moves) put("move", m.id, m);
  for (const [kind, by] of Object.entries(KEYED)) for (const x of log[kind]) put(kind, String(x[by]), x);
  for (const kind of NAMED) for (const [name, value] of Object.entries(log[kind])) put(kind, name, value);
  for (const kind of WORDS) for (const word of log[kind]) put(kind, word, 1);
  for (const name of SINGLE) if (stable(log[name]) !== stable(EMPTY[name])) put("one", name, log[name]);
  return rows;
}

// base: marks from the last sync. On a device's first sync there are none, so nothing is taken for deleted.
function merged(base, mine, theirs, first) {
  const rows = new Map();
  for (const key of new Set([...mine.keys(), ...theirs.keys()])) {
    const here = mine.has(key) ? stable(mine.get(key)) : undefined, there = theirs.has(key) ? stable(theirs.get(key)) : undefined;
    let take = "mine";
    if (here !== there) {
      const changedHere = mark(here) !== base[key], changedThere = mark(there) !== base[key];
      if (!changedHere) take = "theirs";
      else if (changedThere) take = here === undefined ? "theirs" : there === undefined ? "mine" :  // a change counts for more than a deletion
        kindOf(key) === "recurring" ? theirs.get(key).n > mine.get(key).n ? "theirs" : "mine" : first ? "theirs" : "mine";
    }
    const from = take === "mine" ? mine : theirs;
    if (from.has(key)) rows.set(key, from.get(key));
  }
  return rows;
}

// Returns whether anything here changed
function takeRows(rows) {
  const now = rowsOf(store);
  if (now.size === rows.size && [...rows].every(([key, value]) => now.has(key) && (now.get(key) === value || stable(now.get(key)) === stable(value)))) return false;
  const of = kind => [...rows].filter(([key]) => kindOf(key) === kind).map(([key, value]) => [restOf(key), now.has(key) && stable(now.get(key)) === stable(value) ? now.get(key) : value]);
  const inOrder = (kind, had) => { const all = new Map(of(kind)); return [...had.filter(name => all.has(name)), ...[...all.keys()].filter(name => !had.includes(name))].map(name => [name, all.get(name)]); };
  store.entries = of("entry").map(r => r[1]).sort((a, b) => b.at - a.at);
  store.moves = of("move").map(r => r[1]).sort((a, b) => b.at - a.at);
  for (const [kind, by] of Object.entries(KEYED)) store[kind] = inOrder(kind, store[kind].map(x => String(x[by]))).map(r => r[1]);
  store.shortcuts.sort((a, b) => (a.rank ?? 1000) - (b.rank ?? 1000));
  store.weights.sort((a, b) => compare(b.day, a.day));
  for (const kind of NAMED) store[kind] = {...(kind === "goals" ? EMPTY.goals : {}), ...Object.fromEntries(of(kind))};
  for (const kind of WORDS) store[kind] = inOrder(kind, store[kind]).map(r => r[0]);
  store.semesters.sort();
  const single = Object.fromEntries(of("one"));
  for (const name of SINGLE) store[name] = Object.hasOwn(single, name) ? single[name] : EMPTY[name];
  applyCategories();
  learnNames();
  addOwnFoods();
  return true;
}

// ---- Drive ----

class SyncError extends Error {}  // its message is for the person

// A key to Drive lasts about an hour. The phone gets a new one from its own Google account, and the web app from Google's page (google.js).
// It goes in cloud.key as {token, until, sub, email}. stale: a key that Google has stopped taking
let phoneAnswer = null;
function askPhone(ask) {
  phoneAnswer?.({problem: "stopped"});
  return new Promise(done => { phoneAnswer = done; ask(); });
}
async function driveKey(stale = "") {
  if (!stale && cloud.key?.until > Date.now() + 60000) return cloud.key;
  if (window.WEB) { cloud.key = webKey(stale); if (!cloud.key) throw new SyncError(navigator.onLine === false ? "offline" : "renew"); return cloud.key; }
  const given = await askPhone(() => phone.googleKey(stale));
  if (given.token) return cloud.key = {...cloud.key, token: given.token, until: Date.now() + 45 * 60000};
  cloud.key = null;
  if (given.problem === "busy") throw new SyncError(navigator.onLine === false ? "offline" : "Google isn't answering right now. It'll try again.");
  throw new SyncError("signed-out");
}
// Whose Drive it is. Asked once for each sign-in.
async function whoseDrive() {
  const key = await driveKey();
  if (key.sub) return key;
  const {user} = await drive(ABOUT) || {};
  if (!user?.permissionId) throw new SyncError("Google Drive isn't answering right now. It'll try again.");
  Object.assign(cloud.key, {sub: user.permissionId, email: user.emailAddress || ""});
  if (window.WEB) keepWebKey(cloud.key);
  return cloud.key;
}

async function drive(address, options = {}, again = true) {
  const key = await driveKey();
  let answer;
  try { answer = await fetch(address, {...options, headers: {...options.headers, Authorization: `Bearer ${key.token}`}, signal: AbortSignal.timeout(60000)}); } catch { throw new SyncError(navigator.onLine === false ? "offline" : "Google Drive couldn't be reached. It'll try again."); }
  if (answer.status === 401 && again) { await driveKey(key.token); return drive(address, options, false); }
  if (answer.status === 404) return null;
  if (answer.status === 403 && /storageQuota/i.test(await answer.clone().text())) throw new SyncError("Your Google storage is full, so your log can't be synced.");
  if (answer.status === 401 || answer.status === 403) throw new SyncError("Google Drive refused. If the Drive API isn't turned on in Google Cloud yet, turn it on. Otherwise sign out and in again.");
  if (!answer.ok) throw new SyncError("Google Drive isn't answering right now. It'll try again.");
  return answer.json();
}

const fileList = async () => (await drive(`${DRIVE}?spaces=appDataFolder&orderBy=createdTime&fields=files(id,version)&q=${encodeURIComponent(`name = '${CLOUD_FILE}' and trashed = false`)}`))?.files || [];
async function fileText(id) {
  const data = await drive(`${DRIVE}/${id}?alt=media`);
  if (!data) return null;
  if (!isThing(data.rows)) throw new SyncError("The log in your Google Drive couldn't be read. Nothing was changed.");
  if (data.format > 1) throw new SyncError("Your log was saved by a newer easyTrack. Update this one to sync.");
  return data;
}

async function syncOnce() {
  const key = await whoseDrive(), last = cloud.last;
  if (last.sub && last.sub !== key.sub) throw new SyncError(`This log belongs to ${last.email}. Sign out first to use ${key.email}.`);
  Object.assign(last, {sub: key.sub, email: key.email});
  const [found, ...extra] = await fileList(), mineNow = JSON.stringify([...rowsOf(store)].map(([k, v]) => [k, mark(stable(v))]).sort());
  if (found && !extra.length && found.id === last.file && found.version === last.version && mineNow === JSON.stringify(Object.entries(last.base || {}).sort())) return false;
  const files = [];
  for (const file of found ? [found, ...extra] : []) { const data = await fileText(file.id); if (data) files.push(data); }
  const there = files[0] || null, seen = there ? [...there.seen || [], there.stamp] : [];

  // From here to saving, nothing waits, so an entry saved meanwhile can't slip through
  const mine = rowsOf(store), all = new Map(files.slice().reverse().flatMap(f => Object.entries(f.rows)));
  const theirs = new Map([...all].filter(([k, v]) => usable(k, v))), unknown = [...all].filter(([k]) => !theirs.has(k));
  // Another device may have written over this one's last change at the same moment. Then go by the sync before that.
  let base = !there || extra.length ? {} : !last.stamp || seen.includes(last.stamp) ? last.base || {} : seen.includes(last.before) ? last.prev || {} : {};
  const first = !Object.keys(base).length, lost = rows => { const had = Object.keys(base).filter(k => k.startsWith("entry/")); return had.length >= 8 && had.filter(k => !rows.has(k)).length > had.length / 2; };
  if (unread || lost(mine) || lost(theirs)) base = {};  // most of a log doesn't disappear on purpose, so nothing is deleted
  if (first && there) for (const [k, v] of rowsOf(EMPTY)) if (mine.has(k) && stable(mine.get(k)) === stable(v)) mine.delete(k);  // what every new app starts with
  const rows = merged(base, mine, theirs, first);
  const changed = takeRows(rows);
  if (changed && !save()) throw new SyncError("This device couldn't save what came from Google Drive. Its storage may be full.");
  if (changed) synced();

  const marks = Object.fromEntries([...rows].map(([k, v]) => [k, mark(stable(v))]));
  const same = there && !extra.length && theirs.size === rows.size && [...rows].every(([k, v]) => theirs.has(k) && stable(theirs.get(k)) === stable(v));
  let stamp = there?.stamp, file = found;
  if (!same) {
    if (found && (await drive(`${DRIVE}/${found.id}?fields=version`))?.version !== found.version) return true;  // it changed while this one was busy: start over
    stamp = newId();
    const text = JSON.stringify({app: "easytrack", format: 1, stamp, seen: seen.filter(Boolean).slice(-40), rows: Object.fromEntries([...unknown, ...rows])});
    if (found) file = await drive(`${UPLOAD}/${found.id}?uploadType=media&fields=id,version`, {method: "PATCH", headers: {"Content-Type": "application/json"}, body: text});
    else {
      const edge = `easytrack${newId()}`;
      file = await drive(`${UPLOAD}?uploadType=multipart&fields=id,version`, {method: "POST", headers: {"Content-Type": `multipart/related; boundary=${edge}`},
        body: `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({name: CLOUD_FILE, parents: ["appDataFolder"]})}\r\n--${edge}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${edge}--`});
    }
    if (!file) return true;  // the file was deleted meanwhile
    for (const old of extra) await drive(`${DRIVE}/${old.id}`, {method: "PATCH", headers: {"Content-Type": "application/json"}, body: JSON.stringify({name: `merged-${CLOUD_FILE}`})});
  }
  if (!cloud.last) return false;  // signed out meanwhile
  Object.assign(cloud.last, {file: file.id, version: file.version, before: last.stamp, prev: last.base, stamp, base: marks});
  return false;
}

async function syncNow() {
  if (!signedIn() || broken) return;
  if (cloud.busy) { cloud.again = true; return cloud.busy; }
  clearTimeout(cloud.timer);
  cloud.waits = false;
  const work = async () => {
    for (let most = 5; most; most--) { cloud.again = false; if (!await syncOnce() && !cloud.again) break; }
    cloud.last && Object.assign(cloud.last, {at: Date.now(), out: false});
    cloud.trouble = "";
  };
  cloud.busy = (navigator.locks ? navigator.locks.request("easytrack-sync", () => { refreshCloud(); return work(); }) : work()).catch(error => {
    console.log("sync failed:", error);
    cloud.trouble = error instanceof SyncError ? error.message : "Syncing didn't work. It'll try again.";
    if (cloud.trouble === "signed-out" && cloud.last) cloud.last.out = true;
  }).finally(() => { keepCloud(); cloud.busy = false; showCloud(); });
  showCloud();
  return cloud.busy;
}
// Another tab may have synced since
function refreshCloud() { try { const kept = JSON.parse(localStorage.getItem("easytrack-sync")); if (kept?.sub === cloud.last?.sub && kept?.at > (cloud.last.at || 0)) cloud.last = kept; } catch { /* keep this tab's */ } }

// Called after every save. A few seconds later, so several changes go together.
function changed() { if (cloud.busy) cloud.again = true; else if (signedIn()) { cloud.waits = true; clearTimeout(cloud.timer); cloud.timer = setTimeout(syncNow, 3000); } }

// ---- On the screen ----

// Draws again, unless the person is in the middle of something
const atRest = () => !sheetBox.open && !state.draft && !state.busy && !state.listening && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName) && state.page !== "scan";
function synced() { if (!atRest()) return; if (state.page === "setup" && store.ready) state.page = "ai"; draw(); }
function showCloud() { if (["settings", "setup"].includes(state.page) && atRest()) draw(); }

const GOOGLE = `<svg class="google" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
const signInButton = () => `<button class="main" data-do="sign-in">${GOOGLE}Sign in with Google</button>`;
function cloudLine() {
  if (!ONLINE) return "";
  const {last, trouble, busy} = cloud, out = last?.out;
  if (state.leaving) return setting("google", "Google account", "Signing out", `<p class="note" role="alert">Your latest changes may not be in Google Drive yet. Signing out removes them from this browser.</p>
    <div class="buttons"><button data-do="stay">Stay signed in</button><button class="danger" data-do="leave-anyway">Sign out anyway</button></div>`);
  const when = last?.at ? `${dayName(last.at).toLowerCase()}, ${clock(last.at)}` : "";
  return setting("google", "Google account", !last ? "Not signed in" : out ? "Sign in again" : busy ? "Syncing…" : trouble === "renew" ? "Waiting to sync" : trouble && trouble !== "offline" ? "Not synced" : "Synced", last ? `<p>${esc(last.email || "")}</p>
    <p class="note" role="status">${busy ? "Syncing…" : out ? "Google needs you to sign in again. Everything you log meanwhile is kept here." : trouble === "renew" ? "Google's access lasts an hour at a time. Your log is kept here, and syncs when you tap Sync now or next open easyTrack." : trouble === "offline" ? `You're offline. ${when ? `Last synced ${when}.` : ""}` : trouble && trouble !== "signed-out" ? esc(trouble) : when ? `Synced ${when}` : ""}</p>
    <div class="buttons">${out ? signInButton() : `<button data-do="sync"${busy ? " disabled" : ""}>Sync now</button>`}<button data-do="sign-out">Sign out</button></div>` :
    `<p class="note">Sign in to have the same log on your phone and on the web. It's kept in a hidden folder in your own Google Drive that only easyTrack can open. easyTrack can't see your other files.</p>
    <div class="buttons">${signInButton()}</div>`);
}
// On the first screen, for someone who already has a log
const signInPanel = () => !ONLINE ? "" : signedIn() ? panel("Google account", "", `<p class="note" role="status">${cloud.busy ? `Getting your log${cloud.last.email ? ` for ${esc(cloud.last.email)}` : ""}…` : esc(cloud.trouble || `Signed in${cloud.last.email ? ` as ${cloud.last.email}` : ""}`)}</p>`) :
  panel("Use it on your phone and the web", "", `<p class="note">Sign in and your log is the same on both. It stays in your own Google Drive.</p><div class="buttons">${signInButton()}</div>`);

const SIGN_IN_TROUBLE = {stopped: "Signing in wasn't finished. Nothing was changed.", busy: "Google didn't answer. Try signing in again.", drive: "Google Drive wasn't allowed, so there's nowhere to keep your log. Sign in again and allow it.",
  setup: "Google doesn't know this app yet. Finish the Google Cloud steps, then try again."};
async function signIn() {
  if (window.WEB) return goToGoogle();
  const given = await askPhone(() => phone.googleSignIn());
  if (!given.token) return notice(SIGN_IN_TROUBLE[given.problem] || SIGN_IN_TROUBLE.stopped);
  notice("Signing in…");
  await begin({token: given.token, until: Date.now() + 45 * 60000});
  notice(cloud.trouble ? "Signed in, but not synced yet. See Settings." : "Signed in and synced", null, !cloud.trouble);
  draw();
}
function begin(key) {  // signed in. The same account goes on from its last sync.
  cloud.key = key;
  cloud.last = {...cloud.last, out: false};
  keepCloud();
  return syncNow();
}

// In a browser the log goes too, since others may use it. On the phone it stays.
async function signOut() {
  if (window.WEB) {
    if (!cloud.last.out) await syncNow();
    if (cloud.trouble || cloud.last.out) { state.leaving = true; return draw(); }
  }
  return leaveGoogle(Boolean(window.WEB));
}
async function leaveGoogle(forget) {
  cloud.last = null; cloud.key = null; cloud.trouble = ""; state.leaving = false;
  keepCloud();
  if (window.WEB) webKey("all"); else phone.googleSignOut();
  if (forget) { localStorage.removeItem(LOG); localStorage.removeItem(DRAFT); location.replace(location.pathname); return; }
  notice("Signed out. Your log is still on this phone.");
  draw();
}

let openedSync = true;  // app.js waits for a sync before logging recurring payments, if signed in
addEventListener("online", () => syncNow());
setInterval(() => { if (!document.hidden && navigator.onLine !== false) syncNow(); }, 120000);
