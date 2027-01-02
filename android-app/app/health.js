// Health Connect, where Android's health apps share what they know. Only on Android 14 and later, where it's part of the phone.
// easyTrack sends food, water and weight, and reads steps, calories burned, workouts and weight. Google Health and other apps read and write there too.
const HEALTH = "easytrack-health", MEAL_CODES = {Breakfast: 1, Lunch: 2, Dinner: 3}, GLASS = 0.25;  // litres
const HEALTH_SENDS = {food: "food", water: "water", weight: "weight"}, HEALTH_READS = {steps: "steps", burned: "calories burned", workouts: "workouts", weights: "weight"};
// sent: a short mark of each thing Health Connect has from here, so only what changed is sent. days: {day: {steps, burned}}
const health = {on: false, since: 0, sent: {}, allowed: [], days: {}, workouts: [], readAt: 0, ...(() => { try { return JSON.parse(localStorage.getItem(HEALTH)); } catch { return {}; } })()};
const healthCan = typeof window.Phone?.healthAllowed === "function";
const keepHealth = () => { try { localStorage.setItem(HEALTH, JSON.stringify(health)); } catch (error) { console.log("health not kept:", error); } };
const healthOn = () => healthCan && health.on && store.tracks !== "money";
const healthMay = what => health.allowed.includes(what);

// ---- Sending ----

let healthBatch = null, healthTimer = null, healthTrouble = "";
const markOf = value => { let n = 7; for (const c of JSON.stringify(value)) n = Math.imul(31, n) + c.charCodeAt(0) | 0; return n.toString(36); };

// Everything Health Connect should have from here: {key: what to send}. The key starts with its kind.
function forHealth() {
  const all = {}, now = Date.now(), {since} = health;
  if (healthMay("food")) for (const e of store.entries) {
    if (e.at < since || e.at > now || !e.items.some(i => i.kcal !== null)) continue;
    const total = f => e.items.some(i => nutrientOf(i, f) !== null) ? round1(sum(e.items, i => nutrientOf(i, f))) : null;
    all[`food:${e.id}`] = {at: e.at, name: titleOf(e).slice(0, 200), meal: MEAL_CODES[e.items[0].meal] || 4, kcal: total("kcal"), ...Object.fromEntries([...MACROS, ...MORE].map(f => [f, total(f)]))};
  }
  if (healthMay("water")) for (const [day, n] of Object.entries(store.water)) {
    const from = +new Date(`${day}T04:00`), to = dayStart(from, 1);
    if (n && to > since && from < now - 60000) all[`water:${day}`] = {from, to, litres: n * GLASS};
  }
  if (healthMay("weight")) for (const w of store.weights) {
    const at = +new Date(`${w.day}T12:00`);
    if (!w.from && at >= since - 43200000) all[`weight:${w.day}`] = {at, kg: w.kg};
  }
  return all;
}

// Sends what changed since last time, a hundred at a time. What it can't send now waits for the next time the app is opened.
function sendHealth() {
  clearTimeout(healthTimer); healthTimer = null;
  if (!healthOn() || healthBatch || broken) return;
  const all = forHealth(), now = Date.now(), put = [], drop = [], marks = {};
  for (const [key, value] of Object.entries(all)) if (health.sent[key] !== markOf(value)) { marks[key] = markOf(value); put.push({...value, key, version: now, at: Math.min(value.at ?? value.to, now)}); }
  for (const key of Object.keys(health.sent)) if (!all[key] && healthMay(key.split(":")[0])) { marks[key] = null; drop.push(key); }
  if (!put.length && !drop.length) return;
  const some = [put.slice(0, 100), drop.slice(0, 100)], more = put.length > 100 || drop.length > 100;
  healthBatch = {id: String(now), marks: Object.fromEntries([...some[0].map(p => p.key), ...some[1]].map(key => [key, marks[key]])), more};
  window.Phone.healthSend(JSON.stringify({id: healthBatch.id, put: some[0], drop: some[1]}));
}
window.healthChanged = () => { if (healthOn()) { clearTimeout(healthTimer); healthTimer = setTimeout(sendHealth, 1500); } };

// ---- Reading ----

function readHealth(force) {
  if (!healthOn() || !force && Date.now() - health.readAt < 60000) return;
  health.readAt = Date.now();
  window.Phone.healthRead(JSON.stringify({from: +new Date(`${isoDay(Date.now() - 7 * 86400000)}T00:00`), days: 8, weightsFrom: Date.now() - 30 * 86400000}));
}

// Weight from a scale or another app, for days without one saved here
function takeWeights(read) {
  let changed = false;
  for (const {at, kg} of [...read].sort((a, b) => a.at - b.at)) {
    const day = isoDay(at), had = store.weights.find(w => w.day === day), w = {day, kg: round1(kg), from: "health"};
    if (had && (!had.from || had.kg === w.kg) || !(kg >= 20 && kg <= 400)) continue;
    store.weights = [...store.weights.filter(x => x !== had), w].sort((a, b) => compare(b.day, a.day)); changed = true;
  }
  if (changed) { if (store.goals.weight) store.goals.weightFrom ??= store.weights[0].kg; save(); }
}

// What the phone answers. allowed: what the person has let easyTrack do there
function fromHealth(given) {
  const quiet = () => { if (["food", "activity", "weight", "settings"].includes(state.page) && !state.draft && !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) draw(); };
  if (given.allowed) {
    const asked = given.asked, before = health.allowed.join();
    health.allowed = given.allowed;
    if (asked) { health.on = given.allowed.length > 0; health.since ||= dayStart(Date.now(), -30); healthTrouble = health.on ? "" : "Nothing was allowed, so nothing is shared. If Android didn't ask, allow easyTrack in Health Connect, then tap Connect again."; }
    if (!given.allowed.length) health.on = false;
    keepHealth();
    if (asked && health.on) { notice("Connected to Health Connect", null, true); buzz("done"); }
    if (healthOn()) { sendHealth(); readHealth(asked || before !== health.allowed.join()); }
    if (asked) draw(); else if (before !== health.allowed.join()) quiet();
    return;
  }
  if (given.batch) {
    const batch = healthBatch; healthBatch = null;
    if (!batch || batch.id !== given.batch) return;
    if (given.failed) { console.log("health not sent:", given.failed); healthTrouble = "The last change couldn't be sent. It'll be tried again when you open the app."; return quiet(); }
    healthTrouble = "";
    for (const [key, mark] of Object.entries(batch.marks)) if (mark === null) delete health.sent[key]; else health.sent[key] = mark;
    keepHealth();
    if (batch.more) sendHealth(); else quiet();
    return;
  }
  Object.assign(health, {days: given.days || {}, workouts: given.workouts || []});
  keepHealth();
  takeWeights(given.weights || []);
  quiet();
}

// ---- On the screen ----

const WORKOUTS = {1: "Badminton", 3: "Basketball", 4: "Cycling", 5: "Stationary bike", 6: "Boot camp", 7: "Boxing", 8: "Calisthenics", 9: "Cricket", 10: "Dancing", 11: "Exercise class", 17: "Breathing", 18: "Gymnastics", 20: "HIIT", 21: "Hiking", 24: "Martial arts", 27: "Pilates",
  29: "Climbing", 31: "Rowing", 33: "Run", 34: "Treadmill", 37: "Skating", 41: "Football", 43: "Squash", 44: "Stairs", 45: "Strength training", 46: "Stretching", 48: "Swimming", 49: "Swimming", 50: "Table tennis", 51: "Tennis", 52: "Volleyball", 53: "Walk", 55: "Weightlifting", 57: "Yoga", 59: "Stairs", 60: "Elliptical", 61: "Rowing"};
const workoutName = w => w.title || WORKOUTS[w.type] || "Workout";
const minutes = n => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ""}`;
const healthDay = (at = Date.now()) => health.days[logDay(at)] || {};
const activityTile = () => { const {steps, burned} = healthDay(); return tile("activity", "Activity", steps ? `${fmt(steps)} steps` : burned ? `${fmt(Math.round(burned))} kcal` : ""); };

function activityPage() {
  const now = healthDay(), days = [...Array(7)].map((_, n) => dayStart(Date.now(), -n)).map(at => [at, healthDay(at)]), most = Math.max(...days.map(d => d[1].steps || 0), 1), {workouts} = health;
  const fact = (name, value, note) => `<div><dt>${name}</dt><dd><b data-count="${name}">${value}</b></dd><dd class="note">${note}</dd></div>`, today = workouts.filter(w => logDay(w.at) === logDay(Date.now()));
  const facts = [healthMay("burned") && fact("Burned", `${fmt(Math.round(now.burned || 0))}`, "kcal from moving"), healthMay("workouts") && fact("Workouts", today.length, today.length ? minutes(sum(today, w => w.minutes)) : "today")].filter(Boolean);
  const any = workouts.length || days.some(d => d[1].steps || d[1].burned);
  return subPage("Activity", "Today", `${healthMay("steps") ? `<p class="walked"><b class="big" data-count="steps">${fmt(now.steps || 0)}</b> steps</p>` : ""}${facts.length ? `<dl class="trio">${facts.join("")}</dl>` : ""}
    <p class="note">${any ? "From Health Connect. Your calorie goal stays the same, whatever you burn." : "Nothing in Health Connect for this week yet. Turn on Health Connect in your exercise app's settings, so it shares your steps and workouts."}</p>`) +
    (days.some(d => d[1].steps) ? panel("Last 7 days", "", bars(days.map(([at, d]) => [dayName(at), `${fmt(d.steps || 0)} steps`, (d.steps || 0) / most, d.burned ? `${fmt(Math.round(d.burned))} kcal burned` : ""]))) : "") +
    (workouts.length ? panel("Workouts", "", `<div class="workouts">${workouts.map(w => `<p><span><b>${esc(workoutName(w))}</b><small>${dayName(w.at)}, ${clock(w.at)}</small></span><span class="value">${minutes(w.minutes)}</span></p>`).join("")}</div>`) : "");
}

// For a question such as "how many steps did I walk today"
function healthAnswer({what, span}) {
  const within = at => at >= span.from && at < span.to, oldest = dayStart(Date.now(), -6), ofWeek = span.from < oldest ? "in the last 7 days" : span.says;
  if (what === "workouts") { const all = health.workouts.filter(w => within(w.at)); return all.length ? `You did ${count(all.length, "workout")} ${ofWeek}, ${minutes(sum(all, w => w.minutes))} in all: ${listOf([...new Set(all.map(workoutName))])}.` : `There are no workouts in Health Connect ${ofWeek}.`; }
  const days = [...Array(7)].map((_, n) => dayStart(Date.now(), -n)).filter(within), total = Math.round(days.reduce((n, at) => n + (healthDay(at)[what] || 0), 0)), unit = what === "steps" ? "steps" : "kcal";
  return !days.length ? "Health Connect only shows me your last 7 days." : !total ? `Health Connect has no ${what === "steps" ? "steps" : "calories burned"} ${ofWeek}.` : `You ${what === "steps" ? "walked" : "burned"} ${fmt(total)} ${unit} ${ofWeek}.${days.length > 1 ? ` That's ${fmt(Math.round(total / days.length))} a day.` : ""}`;
}

function healthPanel() {
  if (!healthCan) return "";
  const supported = window.Phone.healthAllowed() !== "", on = healthOn(), some = names => listOf(Object.keys(names).filter(healthMay).map(k => names[k])), missing = on && [...Object.keys(HEALTH_SENDS), ...Object.keys(HEALTH_READS)].some(k => !healthMay(k));
  const trouble = healthTrouble ? `<p role="alert">${esc(healthTrouble)}</p>` : "";
  return setting("health", "Health Connect", !supported ? "Not on this phone" : on ? "Connected" : "Off", !supported ? `<p>Health Connect is built into Android 14 and later. This phone has an older version.</p>` :
    `${on ? `${some(HEALTH_SENDS) ? `<p>Sends your <b>${some(HEALTH_SENDS)}</b>.</p>` : ""}${some(HEALTH_READS) ? `<p>Reads your <b>${some(HEALTH_READS)}</b>.</p>` : ""}${missing ? `<p class="note">You haven't allowed the rest.</p>` : ""}` :
      `<p>Android's shared place for health data. Google Health and many exercise apps use it too.</p>
      <ul class="plain-list"><li>easyTrack adds your food, water and weight, from the last 30 days on. A glass of water counts as 250 ml.</li><li>It reads your steps, calories burned, workouts and weight.</li></ul>`}
    ${trouble}
    <div class="buttons">${on ? "" : `<button class="main" data-do="connect-health">Connect</button>`}${on && missing ? `<button data-do="connect-health">Allow more</button>` : ""}<button data-do="open-health">Open Health Connect</button>${on ? `<button class="bad" data-do="stop-health">Turn off</button>` : ""}</div>
    <p class="note">${on ? "Turning it off stops sharing. What's already in Health Connect stays until you delete it there." : "You choose what to allow."} Steps, calories burned and workouts stay on this phone. Weight that it reads is saved in your log, so it's also in your backups.</p>`);
}

const HEALTH_ACTIONS = {
  "connect-health": () => { healthTrouble = ""; window.Phone.connectHealth(); return false; },
  "open-health": () => { window.Phone.openHealth(); return false; },
  "stop-health": () => { health.on = false; Object.assign(health, {days: {}, workouts: [], readAt: 0}); healthTrouble = ""; keepHealth(); notice("Health Connect is off", null, true); }};

// The person can change what's allowed in Health Connect at any time, so it's checked each time the app is opened
function checkHealth() { if (healthCan && health.on) { const now = window.Phone.healthAllowed(); if (now) fromHealth({allowed: JSON.parse(now)}); } }
if (healthCan) { document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkHealth(); }); addEventListener("load", checkHealth); }
