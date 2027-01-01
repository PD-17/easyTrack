// Finds foods in foods.js and does the arithmetic. No AI in this file. Same rules as food.py in the hackathon app.
const SKIP_WORDS = new Set("ki ka ke and aur with the of a in".split(" "));
const DRINKS = new Set(("chai tea coffee milk lassi juice milkshake shake cola sherbet squash punch water soda beer " +
  "chaas buttermilk lemonade soup").split(" "));
const MACROS = ["kcal", "protein_g", "carbs_g", "fat_g"];
const NUTRIENTS = [...MACROS, "sat_fat_g", "mono_fat_g", "poly_fat_g", "trans_fat_g", "sugar_g", "fibre_g", "sodium_mg",
  "potassium_mg", "cholesterol_mg"];

const wordsOf = text => (text.toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{M}\p{N}_]+/gu) || []).filter(w => !SKIP_WORDS.has(w));

const FOODS = FOOD_DATA.rows.map(row => {
  const food = Object.fromEntries(FOOD_DATA.columns.map((c, i) => [c, row[i]]));
  food.source = FOOD_DATA.sources[food.source];
  food.words = wordsOf(`${food.brand || ""} ${food.name}`);
  return food;
});
const ALIASES = new Map(Object.entries(FOOD_DATA.aliases).map(([alias, n]) => [alias, FOODS[n]]));
const PORTIONS = FOOD_DATA.portions;
const portionOf = (word, unit) => PORTIONS.find(p => p[0] === word && p[1] === unit)?.[2];

// How alike two words are, from 0 to 1, counted like Python's difflib
function matching(a, b) {
  let best = 0, atA = 0, atB = 0, before = [];
  for (let i = 0; i < a.length; i++) {
    const now = [];
    for (let j = 0; j < b.length; j++) {
      if (a[i] !== b[j]) continue;
      now[j] = (before[j - 1] || 0) + 1;
      if (now[j] > best) [best, atA, atB] = [now[j], i - now[j] + 1, j - now[j] + 1];
    }
    before = now;
  }
  return best && best + matching(a.slice(0, atA), b.slice(0, atB)) + matching(a.slice(atA + best), b.slice(atB + best));
}

const known = new Map();
function same(a, b) {
  const key = a + "|" + b;
  let answer = known.get(key);
  if (answer === undefined) {
    const [short, long] = [Math.min(a.length, b.length), Math.max(a.length, b.length)];
    answer = a.replace(/s$/, "") === b.replace(/s$/, "") ||
      short > 3 && 2 * short / (short + long) >= 0.85 && 2 * matching(a, b) / (a.length + b.length) >= 0.85;
    if (known.size > 300000) known.clear();
    known.set(key, answer);
  }
  return answer;
}

// The person's own foods, from store.js. They're also in FOODS, and win over the food list.
const OWN = [];
function ownNamed(name) {
  const wanted = OWN.length ? wordsOf(name) : [];
  return wanted.length && OWN.find(f => f.words.length === wanted.length && wanted.every(w => f.words.some(other => same(w, other)))) || null;
}

// What the person picked when a name wasn't clear, from store.js. Next time it isn't asked again.
const LEARNED = new Map();

const isPackaged = food => food.category !== "DISH";

// Plain names such as "chips" never match a packet: the brand has to be mentioned
function brandNamed(food, brand) {
  const wanted = wordsOf(brand);
  return wanted.length > 0 && wanted.every(w => food.words.some(other => same(w, other)));
}

const exactFood = (name, brand = "") => ownNamed(name) || LEARNED.get(name.trim().toLowerCase()) || listedFood(name, brand);

// The same without what was learned
function listedFood(name, brand = "") {
  const food = ALIASES.get(name.trim().toLowerCase());
  return !food || isPackaged(food) && !brandNamed(food, brand) ? null : food;
}

const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// Foods sharing at least half the words in name, best first. When a named brand fits, only its packets.
function candidates(name, brand = "", limit = 15) {
  const wanted = wordsOf(name);
  if (!wanted.length) return [];
  let found = [];
  for (const food of FOODS) {
    if (food.version_of || isPackaged(food) && !brandNamed(food, brand)) continue;
    if (food.name.toLowerCase().includes("zero sugar") && !wanted.includes("zero")) continue;
    const hits = wanted.filter(w => food.words.some(other => same(w, other))).length;
    if (hits * 2 >= wanted.length)
      found.push([-hits, food.own ? 0 : 1, -wanted.filter(w => food.words.includes(w)).length, new Set(food.words).size, food.pack_g ? 0 : 1, food.name, food]);
  }
  if (found.some(f => isPackaged(f[6]))) found = found.filter(f => isPackaged(f[6]));
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3] || a[4] - b[4] || compare(a[5], b[5]));
  return found.slice(0, limit).map(f => f[6]);
}

// The closest packet when every word was said, since a brand often has near-identical ones
function packetNamed(name, brand) {
  const wanted = wordsOf(name);
  return candidates(name, brand).find(food => isPackaged(food) && new Set(food.words).size <= wanted.length + 2 &&
    wanted.every(w => food.words.some(other => same(w, other)))) || null;
}

// For the search box: every word typed so far starts a word of the food's name
function searchFoods(text, limit = 8) {
  const wanted = wordsOf(text);
  if (!wanted.length) return [];
  const exact = ALIASES.get(text.trim().toLowerCase());
  const found = FOODS.filter(f => f !== exact && wanted.every(w => f.words.some(other => other.startsWith(w))));
  found.sort((a, b) => Boolean(b.own) - Boolean(a.own) || isPackaged(a) - isPackaged(b) || a.words.length - b.words.length || compare(a.name, b.name));
  return [...(exact ? [exact] : []), ...found].slice(0, limit);
}

// How this dish can be made: {Home: food, Restaurant: food, Dhaba: food}, or {} if there's only one
function versionsOf(food) {
  if (!food) return {};
  const plain = food.version_of || food.name, found = {};
  for (const f of FOODS) {
    if (f.source !== food.source || f.version_of !== plain && f.name !== plain) continue;
    const kind = f.version_of ? f.name.slice(f.name.lastIndexOf("(") + 1).replace(/\)$/, "") : "home";
    found[kind[0].toUpperCase() + kind.slice(1).toLowerCase()] = f;
  }
  return Object.keys(found).length > 1 ? found : {};
}

// How much your own katori holds, if you've measured it (set in store.js)
let katori = 0;
const PLATES = Object.entries(FOOD_DATA.plates);

function roughWeight(food, unit) {
  // A plate of samosas is two samosas, not 250 g of them
  if (unit === "bowl" && food && !isPackaged(food) && food.pack_g) return food.pack_g;  // a bowl of Maggi is one packet
  if (unit === "plate" && food && !isPackaged(food) && !food.own) {
    const pieces = PLATES.find(([word]) => food.words.some(w => same(word, w)))?.[1];
    if (pieces && (food.piece_g || PORTIONS.some(([word, u]) => word && u === "piece" && food.words.some(w => same(word, w))))) return pieces * (food.piece_g || roughWeight(food, "piece"));
  }
  if (food && isPackaged(food) && portionOf(food.category, unit)) return portionOf(food.category, unit);
  if (food) {
    const words = wordsOf(food.name);
    if (unit === "pack" && words.some(w => DRINKS.has(w))) return 250;  // a small bottle or can
    const fits = PORTIONS.find(([word, u]) => word && u === unit && words.some(w => same(word.toLowerCase(), w)));
    if (fits) return fits[2];
  }
  if (food && isPackaged(food) && unit === "serving") return roughWeight(food, "pack");
  if (food && unit === "piece")
    return isPackaged(food) ? roughWeight(food, "pack") : food.serving_g || portionOf("", "piece");
  return portionOf("", unit);
}

// [grams in one unit, true if a source gives it or false if it's our estimate]
function unitWeight(food, unit) {
  if (unit === "gram") return [1, true];
  if (unit === "katori" && katori && !(food && isPackaged(food))) return [katori, true];
  if (food) {
    if (unit === "serving" && food.serving_g) return [food.serving_g, true];
    if (unit === "piece" && isPackaged(food) && food.pack_g && !portionOf(food.category, unit)) return [food.pack_g, true];
    const given = unit === "pack" ? food.pack_g : unit === "piece" ? food.piece_g : unit === food.serving_unit ? food.serving_g : null;
    if (given) return [given, true];
  }
  return [roughWeight(food, unit), false];
}

function unitsFor(food) {
  if (food?.own) return food.noWeight ? [food.serving_unit] : [...(food.noPack ? [] : [food.serving_unit]), ...(food.serving_unit === "pack" && food.serving_g ? ["serving"] : []), "gram"];
  if (!food) return ["piece", "plate", "bowl", "katori", "cup", "glass", "pack", "serving", "gram"];
  if (isPackaged(food)) {
    if (food.category === "JUICE") return ["pack", "glass", "cup", "gram"];
    return ["pack", ...["piece", "serving"].filter(u => portionOf(food.category, u)), "gram"];
  }
  const words = wordsOf(food.name), sizes = [...new Set(PORTIONS.filter(([w, u]) => w && ["slice", "scoop", "spoon", "cup"].includes(u) && words.some(x => same(w, x))).map(p => p[1]))];
  if (food.serving_unit === "spoon") return ["spoon", ...sizes.filter(u => u !== "spoon"), "gram"];
  const some = dishUnits(food, words);
  return [...some.slice(0, -1), ...sizes.filter(u => !some.includes(u)), ...(food.pack_g && !some.includes("pack") ? ["pack"] : []), "gram"];
}

function dishUnits(food, words) {
  if (["cup", "glass"].includes(food.serving_unit) || words.some(w => DRINKS.has(w)))
    return ["cup", "glass", ...(words.some(w => ["cola", "soda", "beer"].includes(w)) ? ["pack"] : []), "gram"];
  if (food.piece_g || food.serving_unit !== "plate" && PORTIONS.some(([w, u]) => u === "piece" && w && words.some(x => same(w.toLowerCase(), x))))
    return ["piece", "plate", ...(food.serving_unit === "serving" ? ["serving"] : []), "gram"];
  return [...(["bowl", "plate", "serving"].includes(food.serving_unit) ? [food.serving_unit] : []), ...["katori", "bowl", "plate", "serving"].filter(u => u !== food.serving_unit || u === "katori"), "gram"];
}

// How it's served when nobody says: momos by the plate, a shake by the glass
function servedAs(food, counted) {
  const units = unitsFor(food), unit = food?.serving_unit;
  return units.includes(unit) && (unit === "glass" || ["plate", "bowl"].includes(unit) && !(counted && food.piece_g)) ? unit : units[0];
}

const round1 = n => Math.round(n * 10) / 10;

// Every nutrient for this weight. null means our source doesn't say.
const nutrition = (food, grams) => Object.fromEntries(NUTRIENTS.map(n =>
  [n, !food || !grams || food[n] == null ? null : round1(grams * food[n] / 100)]));

const foodNamed = (name, source) => FOODS.find(f => f.name === name && f.source === source) || null;

// A usual price for whole packets, or null. Dishes have no fixed price, so the app asks.
const packPrice = (food, quantity, unit) =>
  food && quantity && isPackaged(food) && food.price_inr && unitWeight(food, unit)[0] === unitWeight(food, "pack")[0]
    ? quantity * food.price_inr : null;
