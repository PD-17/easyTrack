// What was eaten over weeks and months, and the fibre and sugar in it.

// Fibre and sugar are saved with each food since version 3.2. For what was logged before, they're looked up in the food list.
function nutrientOf(item, f) {
  if (item[f] !== undefined || item.edited || !MORE.includes(f)) return item[f] ?? null;
  const key = `${item.name}|${item.source}`;
  if (!lookedUp.has(key)) lookedUp.set(key, foodNamed(item.name, item.source));
  const food = lookedUp.get(key);
  return food?.[f] == null ? null : item.grams ? round1(item.grams * food[f] / 100) : food.kcal && item.kcal !== null ? round1(item.kcal * food[f] / food.kcal) : null;
}
const listing = items => items.filter(i => MORE.every(f => nutrientOf(i, f) !== null)).length;

// One nutrient: what was had, and what's left of its goal. A goal for protein or fibre is good to reach. The others are limits.
const GOAL_OF = {protein_g: "protein", carbs_g: "carbs", fat_g: "fat", fibre_g: "fibre", sugar_g: "sugar"}, TO_REACH = ["protein_g", "fibre_g"];
function nutrientCell(name, f, had, note, share) {
  const goal = store.goals[GOAL_OF[f]], reach = TO_REACH.includes(f), over = goal && had > goal && !reach, grams = n => `${fmt(n)} g`;
  return `<div><dt>${name}</dt><dd><b data-count="${name}">${grams(had)}</b></dd><dd class="note">${goal ? reach && had >= goal ? "Goal reached" : `${grams(Math.abs(goal - had))} ${over ? "over" : "left"}` : note}</dd>
    ${goal || share ? `<i class="goal${over ? " over" : ""}"><u style="width:${Math.min(100, goal ? 100 * had / goal : share)}%"></u></i>` : ""}</div>`;
}

// Under protein, carbs and fat. Some foods don't list these two, so it says how many do.
function moreRow(eaten) {
  if (!shows("fibre") || !eaten.length) return "";
  const known = listing(eaten), all = f => sum(eaten, i => nutrientOf(i, f));
  return `<dl class="trio">${nutrientCell("Fibre", "fibre_g", all("fibre_g"), "")}${nutrientCell("Sugar", "sugar_g", all("sugar_g"), "")}
    ${known < eaten.length ? `<div><dt>Listed for</dt><dd><b>${known} of ${eaten.length}</b></dd><dd class="note">foods</dd></div>` : ""}</dl>`;
}

// [[the day's start, its foods]] for each day with food, the newest first
function foodDays(from, to) {
  const days = new Map();
  for (const e of between(from, to)) if (e.items.length) { const day = dayStart(e.at); if (!days.has(day)) days.set(day, []); days.get(day).push(...e.items); }
  return [...days];
}
// An ordinary day of a month. Today isn't over, so it only counts when it's the first.
function usualDay(at) {
  const all = foodDays(monthStart(at), monthStart(at + 1)), days = all.length > 1 ? all.filter(d => d[0] !== dayStart()) : all;
  return {all, days, each: f => days.length ? days.reduce((n, d) => n + sum(d[1], i => nutrientOf(i, f)), 0) / days.length : 0};
}

// The month's days as bowls, filled up to the calorie goal. Without a goal, the fullest one is the day with the most.
function bowls(at, all) {
  const totals = new Map(all.map(([day, items]) => [day, sum(items, i => i.kcal)])), goal = store.goals.kcal, full = goal || Math.max(...totals.values(), 1);
  const from = monthStart(at), days = Math.round((monthStart(at + 1) - from) / 86400000), before = (new Date(from).getDay() + 6) % 7;
  return `<div class="bowls">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<span aria-hidden="true">${d}</span>`).join("")}${"<em></em>".repeat(before)}${[...Array(days)].map((_, n) => {
    const day = dayStart(from, n), kcal = totals.get(day), over = goal && kcal > goal * 1.05, name = new Date(day).toLocaleDateString("en-IN", {day: "numeric", month: "long"});
    return `<button class="${over ? "over" : ""}" data-do="open-day" data-value="${day}" ${day > dayStart() ? "disabled" : ""} aria-label="${name}, ${kcal === undefined ? "nothing logged" : `${fmt(kcal)} kcal${over ? ", over your goal" : ""}`}"><i><u style="height:${kcal ? Math.min(100, 100 * kcal / full).toFixed(0) : 0}%"></u></i>${n + 1}</button>`;
  }).join("")}</div>`;
}

function foodMonths() {
  const at = state.month, now = usualDay(at), before = usualDay(at - 1), kcal = now.each("kcal"), was = before.each("kcal"), by = Math.round(kcal - was), goal = store.goals.kcal;
  const met = goal ? now.days.filter(d => sum(d[1], i => i.kcal) <= goal * 1.05).length : 0, items = now.days.flatMap(d => d[1]), known = listing(items), meals = MEALS.map(m => [m, sum(items.filter(i => i.meal === m), i => i.kcal) / (now.days.length || 1)]).filter(m => m[1]), most = Math.max(...meals.map(m => m[1]), 1);
  const cell = (name, f) => nutrientCell(name, f, now.each(f), "");
  return panel("By month", "", `${monthPick(at, store.entries.findLast(e => e.items.length).at, n => usualDay(n).each("kcal"), n => fmt(Math.round(n)), "kcal on a usual day", n => `${fmt(Math.round(n))} kcal a day`)}
    ${now.days.length && before.days.length ? `<p>${by ? `${fmt(Math.abs(by))} kcal a day ${by > 0 ? "more" : "less"} than in ${monthName(at - 1)}.` : `The same as in ${monthName(at - 1)}.`}</p>` : ""}
    ${now.days.length ? `<p class="note">${count(now.days.length, "day")} logged${goal ? `, ${met} of them within ${fmt(goal)} kcal` : ""}${now.all.length > now.days.length ? ". Today isn't counted yet" : ""}.</p>` : `<p class="note">No food logged in ${monthName(at)}.</p>`}
    ${bowls(at, now.all)}
    ${now.days.length ? `<h3><span>Each day, on average</span></h3><dl class="trio">${cell("Protein", "protein_g")}${cell("Carbs", "carbs_g")}${cell("Fat", "fat_g")}${shows("fibre") ? cell("Fibre", "fibre_g") + cell("Sugar", "sugar_g") : ""}</dl>
      ${shows("fibre") && known < items.length ? `<p class="note">Fibre and sugar are listed for ${known} of ${count(items.length, "food")}, so the real numbers are higher.</p>` : ""}
      ${bars(meals.map(([meal, n]) => [meal, `${fmt(Math.round(n))} kcal`, n / most]))}` : ""}`);
}

// ---- One meal of a day ----

// What's usually had at this meal: [the newest entry of each], the most often first. Only what was had more than once
function usualAt(meal, had) {
  const seen = new Map(), names = new Set(had.map(i => i.name));
  for (const e of store.entries) {
    if (e.at < Date.now() - 60 * 86400000 || !e.items.length || e.items.some(i => i.meal !== meal || names.has(i.name)) || store.notAgain.includes(againKey(e))) continue;
    const one = seen.get(againKey(e)) || {entry: e, times: 0};
    one.times++;
    seen.set(againKey(e), one);
  }
  return [...seen.values()].filter(s => s.times > 1).sort((a, b) => b.times - a.times).slice(0, 5).map(s => s.entry);
}

function mealPage() {
  const meal = state.bowl, asks = meal === "Late night" ? "What did you have late at night?" : `What did you have for ${meal.toLowerCase()}?`;
  if (state.listening || state.busy) return voice();
  const today = dayStart(), day = state.day ?? today, now = day === today, list = between(day, dayStart(day, 1)).reverse().flatMap(e => e.items.filter(i => i.meal === meal).map(i => [e, i])), had = list.map(r => r[1]);
  const kcal = sum(had, i => i.kcal), all = sum(foodsIn(between(day, dayStart(day, 1))), i => i.kcal), kcalOf = items => sum(items.filter(i => i.meal === meal), i => i.kcal);
  const others = foodDays(dayStart(today, -30), dayStart(today, 1)).filter(d => d[0] !== day).map(d => kcalOf(d[1])).filter(Boolean), usual = others.length > 2 ? `Usually ${fmt(sum(others, n => n) / others.length)}` : "";
  const paid = store.tracks === "both" ? sum([...new Set(list.map(r => r[0]))].filter(e => e.items.every(i => i.meal === meal) && e.kind !== "calories"), e => e.price) : 0;
  const mess = now && messAt(meal) && !list.some(r => r[0].spot === "Mess"), before = now && !had.length && mealsOn(dayStart(today, -1), meal).length, often = usualAt(meal, had);
  return `${topBar(meal, dayName(day))}
    ${had.length ? `${strip([cell("Calories", had.every(i => i.kcal === null) ? "?" : fmt(kcal), usual || (all && kcal < all ? `${Math.round(100 * kcal / all)}% of the day` : "kcal")), ...(paid ? [cell("Paid", rupees(paid), "")] : [])])}
      <dl class="trio">${[["Protein", "protein_g"], ["Carbs", "carbs_g"], ["Fat", "fat_g"]].map(([name, f]) => `<div><dt>${name}</dt><dd><b>${fmt(sum(had, i => i[f]))} g</b></dd></div>`).join("")}</dl>
      <div>${list.map(([e, i]) => line(i.name, `${amountAndWeight(i)} · ${clock(e.at)}`, i.kcal === null ? "no calories" : fmt(i.kcal), e.id)).join("")}</div>
      ${now ? "" : `<button class="link more" data-do="copy-meal" data-id="${day}" data-value="${meal}">Log it today</button>`}` :
      `<p class="note">${now ? `Nothing logged for ${meal.toLowerCase()} yet.` : `Nothing was logged for ${meal.toLowerCase()} on this day.`}${usual ? ` ${usual} kcal.` : ""}</p>`}
    ${mess || before || often.length ? panel("Quick add", "", `<div class="pills">${mess ? `<button class="ate" data-do="mess-meal" data-value="${meal}"><span>Mess ${meal.toLowerCase()}</span></button>` : ""}${before ? `<button class="ate" data-do="copy-meal" data-id="${dayStart(today, -1)}" data-value="${meal}"><span>Same as yesterday</span></button>` : ""}
      ${often.map(e => `<button class="ate" data-do="again" data-id="${esc(e.id)}"><span>${esc(titleOf(e))}</span><small>${worthOf(e)}</small></button>`).join("")}</div>`) : ""}
    ${now && (others.length || had.length) ? panel("Last 7 days", "kcal", week(entries => kcalOf(foodsIn(entries)), n => fmt(n))) : ""}
    ${composer(asks)}`;
}
