// Lists, days and times open in the app's own sheet, in place of the phone's popups. The box in the form stays as it is and holds the value.

const CHOICES = 'select, input[type="date"], input[type="time"]';
const picker = {box: null, find: null, month: 0, time: null, part: "hour", drag: null, let: 0};
const sheetBox = document.createElement("dialog");
sheetBox.id = "sheet";
sheetBox.setAttribute("aria-labelledby", "sheet-title");
document.body.append(sheetBox);

const pad = n => String(n).padStart(2, "0");
const dayText = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const option = (value, text, on, more = "") => `<button type="button" data-pick="${esc(value)}" aria-pressed="${on}" ${more}>${esc(text)}</button>`;

function openSheet(box) {
  if (box.disabled || sheetBox.open) return;
  const place = box.form?.dataset.submit ? placeOfForm(box.form) : null, near = box.closest("[data-item], [data-row]"), {item, row} = near?.dataset || {};
  // A page drawn again behind the sheet has new boxes, so the same one is looked up then
  picker.find = () => box.isConnected ? box : [...document.querySelectorAll(`#page [name="${box.name}"]`)].find(b => (b.form?.dataset.submit ? placeOfForm(b.form) : null) === place && b.closest("[data-item]")?.dataset.item === item && b.closest("[data-row]")?.dataset.row === row);
  picker.box = box;
  const now = box.type === "date" ? new Date(`${box.value || box.max || box.min || isoDay(Date.now())}T12:00`) : null;
  picker.month = now && now.getFullYear() * 12 + now.getMonth();
  picker.time = box.type === "time" ? (box.value || "12:00").split(":").map(Number) : null;
  picker.part = "hour"; picker.drag = null;
  sheetBox.dataset.tint = box.type !== "time" ? "" : state.draft?.kind === "money" ? "money" : "food";
  const label = box.getAttribute("aria-label") || [...box.closest("label")?.childNodes || []].find(n => n.nodeType === 3 && n.textContent.trim())?.textContent.trim() || "Choose";
  sheetBox.innerHTML = `<div class="head"><h2 id="sheet-title">${esc(label)}</h2><button type="button" class="link" data-pick-close>Cancel</button></div><div class="body"></div>`;
  drawSheet();
  sheetBox.showModal();
  (sheetBox.querySelector('.body [aria-pressed="true"]') || sheetBox.querySelector(".body button:enabled"))?.focus({preventScroll: true});
}

function drawSheet() {
  const body = sheetBox.querySelector(".body"), {box} = picker;
  if (box.tagName === "SELECT") body.innerHTML = `<div class="chips">${[...box.options].map(o => option(o.value, o.text, o.value === box.value, o.disabled ? "disabled" : "")).join("")}</div>`;
  else body.innerHTML = box.type === "date" ? calendar(box) + (box.hasAttribute("data-optional") && box.value ? `<button type="button" class="wide" data-pick="">No date</button>` : "") : timeOf(picker.time);
  if (box.type === "time") showTime();
}

function calendar({value, min, max}) {
  const year = Math.floor(picker.month / 12), month = picker.month % 12, days = new Date(year, month + 1, 0).getDate(), before = (new Date(year, month, 1).getDay() + 6) % 7;
  const today = isoDay(Date.now()), allowed = day => (!min || day >= min) && (!max || day <= max), first = dayText(year, month, 1), last = dayText(year, month, days);
  const turn = (by, name, off) => `<button type="button" class="plain" data-pick-month="${by}" aria-label="${name}" ${off ? "disabled" : ""}>${icon(by < 0 ? "left" : "right")}</button>`;
  return `<div class="turn">${turn(-1, "Month before", min && min >= first)}<b aria-live="polite">${new Date(year, month, 1).toLocaleDateString("en-IN", {month: "long", year: "numeric"})}</b>${turn(1, "Month after", max && max <= last)}</div>
    <div class="calendar">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<span aria-hidden="true">${d}</span>`).join("")}${"<i></i>".repeat(before)}${[...Array(days)].map((_, n) => { const day = dayText(year, month, n + 1);
      return option(day, String(n + 1), day === value, `${day === today ? 'aria-current="date"' : ""} ${allowed(day) ? "" : "disabled"} aria-label="${new Date(year, month, n + 1).toLocaleDateString("en-IN", {weekday: "long", day: "numeric", month: "long"})}"`); }).join("")}</div>`;
}

// A clock to turn: the hour first, then the minutes. A tap picks a number on it, and dragging the hand picks any minute.
function timeOf([hour, minute]) {
  const hours = picker.part === "hour", part = (name, label, text) => `<button type="button" class="part" data-pick-part="${name}" aria-pressed="${picker.part === name}" aria-label="${label}">${text}</button>`;
  return `<div class="clock">${part("hour", "Hour", hour % 12 || 12)}<b aria-hidden="true">:</b>${part("minute", "Minutes", pad(minute))}
      <div class="half" role="group" aria-label="Half of the day">${["AM", "PM"].map((t, n) => `<button type="button" data-pick-half="${n}" aria-pressed="${n === Math.floor(hour / 12)}">${t}</button>`).join("")}</div></div>
    <div class="dial" role="group" aria-label="${hours ? "Hour" : "Minutes"}"><i class="hand"></i>${[...Array(12)].map((_, n) => { const value = hours ? n || 12 : n * 5, turn = n * Math.PI / 6;
      return `<button type="button" data-pick-${picker.part}="${value}" style="left:${(50 + 39 * Math.sin(turn)).toFixed(2)}%;top:${(50 - 39 * Math.cos(turn)).toFixed(2)}%">${hours ? value : pad(value)}</button>`; }).join("")}</div>
    <p class="sr" aria-live="polite"></p>
    <button type="button" class="main wide" data-pick="">Done</button>`;
}

// Puts the time that's picked on the clock that's showing
function showTime() {
  const [hour, minute] = picker.time, hours = picker.part === "hour", now = hours ? hour % 12 || 12 : minute, find = q => sheetBox.querySelector(q), text = `${hour % 12 || 12}:${pad(minute)}`;
  find('[data-pick-part="hour"]').textContent = hour % 12 || 12;
  find('[data-pick-part="minute"]').textContent = pad(minute);
  find(".hand").style.transform = `rotate(${hours ? hour % 12 * 30 : minute * 6}deg)`;
  find(".hand").classList.toggle("between", !hours && minute % 5 > 0);
  for (const b of sheetBox.querySelectorAll(".dial button")) b.setAttribute("aria-pressed", +(b.dataset.pickHour ?? b.dataset.pickMinute) === now);
  for (const b of sheetBox.querySelectorAll("[data-pick-half]")) b.setAttribute("aria-pressed", +b.dataset.pickHalf === Math.floor(hour / 12));
  find(".sr").textContent = `${text} ${hour > 11 ? "PM" : "AM"}`;
  find(".main").dataset.pick = `${pad(hour)}:${pad(minute)}`;
}
function setHand(value) {
  const {time} = picker, before = time.join();
  if (picker.part === "hour") time[0] = value % 12 + (time[0] > 11 ? 12 : 0); else time[1] = value;
  if (time.join() === before) return;
  if (picker.part === "hour" || value % 5 === 0) buzz("tap");
  showTime();
}
const turnTo = part => { picker.part = part; drawSheet(); };

// Where the finger is on the clock. A tap goes to the nearest number, since it covers a few minutes at once.
function handAt(event, exact) {
  const {left, top, width} = sheetBox.querySelector(".dial").getBoundingClientRect(), x = event.clientX - left - width / 2, y = event.clientY - top - width / 2;
  if (Math.hypot(x, y) < width * 0.08) return;  // too near the middle to point anywhere
  const turn = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
  setHand(picker.part === "hour" ? Math.round(turn / 30) % 12 : exact ? Math.round(turn / 6) % 60 : Math.round(turn / 30) * 5 % 60);
}
sheetBox.addEventListener("pointerdown", event => {
  const dial = event.target.closest(".dial");
  if (!dial || event.button) return;
  event.preventDefault();
  dial.setPointerCapture(event.pointerId);
  picker.drag = {x: event.clientX, y: event.clientY, moved: false};
  handAt(event);
});
sheetBox.addEventListener("pointermove", event => {
  const {drag} = picker;
  if (!drag) return;
  drag.moved ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8;
  if (drag.moved) handAt(event, true);
});
for (const end of ["pointerup", "pointercancel"]) sheetBox.addEventListener(end, () => {
  if (!picker.drag) return;
  picker.drag = null;
  picker.let = performance.now();
  if (end === "pointerup" && picker.part === "hour") turnTo("minute");
});
sheetBox.addEventListener("keydown", event => {
  const by = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[event.key], dial = event.target.closest(".dial");
  if (!by || !dial) return;
  event.preventDefault();
  setHand(picker.part === "hour" ? (picker.time[0] + by + 12) % 12 : (picker.time[1] + by + 60) % 60);
  dial.querySelector('[aria-pressed="true"]')?.focus({preventScroll: true});
});

function choose(value) {
  const box = picker.find?.();
  sheetBox.close();
  if (!box || box.value === value) return;
  box.value = value;
  for (const type of ["input", "change"]) box.dispatchEvent(new Event(type, {bubbles: true}));
}

sheetBox.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) { if (event.target === sheetBox) sheetBox.close(); return; }  // outside the sheet
  const {pick, pickMonth, pickHour, pickMinute, pickHalf, pickPart} = button.dataset, time = picker.time;
  if (button.closest(".dial") && performance.now() - picker.let < 400) return;  // the finger already set it
  buzz("tap");
  if (pick !== undefined) return choose(pick);
  if (button.hasAttribute("data-pick-close")) return sheetBox.close();
  if (pickMonth) picker.month += +pickMonth;
  if (pickHalf) { time[0] = time[0] % 12 + 12 * pickHalf; return showTime(); }
  if (pickPart) turnTo(pickPart);
  if (pickMinute) setHand(+pickMinute);
  if (pickHour) { setHand(+pickHour); turnTo("minute"); }  // by keyboard or a screen reader
  if (pickHour || pickMinute || pickPart) return sheetBox.querySelector(pickPart ? `[data-pick-part="${pickPart}"]` : '.dial [aria-pressed="true"]')?.focus({preventScroll: true});
  const [name, by] = Object.entries(button.dataset)[0];
  drawSheet();
  const again = `[data-${name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}="${by}"]:enabled`;
  (sheetBox.querySelector(again) || sheetBox.querySelector(".body button:enabled"))?.focus({preventScroll: true});
});

// style.css lets a touch on one of these boxes through to its label
document.addEventListener("click", event => {
  const box = event.target.closest?.("label")?.querySelector(CHOICES);
  if (box) { event.preventDefault(); openSheet(box); }
});
document.addEventListener("mousedown", event => { if (event.target.matches?.(CHOICES)) event.preventDefault(); });
document.addEventListener("keydown", event => {
  if (!event.target.matches?.(CHOICES) || event.altKey && event.key === "Tab") return;
  if (["Enter", " "].includes(event.key) || event.target.tagName === "SELECT" && ["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); openSheet(event.target); }
});
