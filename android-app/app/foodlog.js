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
