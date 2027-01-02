// Canteen, mess and hostel foods the big list lacks or gets wrong, added to it before food.js reads it.
// Each is a rough recipe for one portion: [usual unit, cooked grams, grams in a piece or null, {ingredient: grams}, other names].
// Fried foods list the oil they soak up. The rest of the weight is water. Add a missing food here.
{
  // kcal, protein, carbs, fat, fibre and sugar in 100 g, from USDA and IFCT 2017. Instant noodles are as on Maggi's label.
  const IN = {atta: [320, 10.6, 64.2, 1.5, 11.4, 1.8], maida: [364, 10.3, 76.3, 1, 2.7, 0.3], besan: [387, 22.4, 57.8, 6.7, 10.8, 10.9], cornflour: [381, 0.3, 91.3, 0.1, 0.9, 0], oil: [884, 0, 0, 100, 0, 0],
    butter: [717, 0.9, 0.1, 81.1, 0, 0.1], ghee: [876, 0.3, 0, 99.5, 0, 0], cheese: [314, 20, 1.5, 25, 0, 2.3], paneer: [258, 18.9, 12.4, 14.8, 0, 11.6], milk: [73, 3.3, 4.9, 4.5, 0, 4.9], curd: [61, 3.5, 4.7, 3.3, 0, 4.7],
    egg: [143, 12.6, 0.7, 9.5, 0, 0.4], chicken: [165, 31, 0, 3.6, 0, 0], bread: [266, 8.9, 49, 3.3, 2.7, 5.7], "instant noodles": [384, 8.2, 59.6, 12.5, 2.9, 2], rice: [130, 2.7, 28, 0.3, 0.4, 0.1],
    potato: [77, 2, 17.5, 0.1, 1.8, 0.9], onion: [40, 1.1, 9.3, 0.1, 1.7, 4.2], tomato: [18, 0.9, 3.9, 0.2, 1.2, 2.6], cabbage: [25, 1.3, 5.8, 0.1, 2.5, 3.2], carrot: [41, 0.9, 9.6, 0.2, 2.8, 4.7], peas: [81, 5.4, 14.5, 0.4, 5.7, 5.7],
    capsicum: [20, 0.9, 4.6, 0.2, 1.7, 2.4], mushroom: [22, 3.1, 3.3, 0.3, 1, 2], karela: [17, 1, 3.7, 0.2, 3.7, 0.1], tinda: [20, 1.4, 3.4, 0.2, 2, 0.4], spinach: [23, 2.9, 3.6, 0.4, 2.2, 0.4], "raw mango": [60, 0.8, 15, 0.4, 3, 2.4], "ker sangri": [300, 15, 55, 2],
    "soya chunks": [345, 52, 33, 0.5, 17.5, 16.4], sugar: [387, 0, 100, 0, 0, 99.8], honey: [304, 0.3, 82.4, 0, 0.2, 82.1], jam: [278, 0.4, 69, 0.1, 1.1, 48.5], ketchup: [101, 1, 27.4, 0.1, 0.3, 21.3], mayonnaise: [680, 1, 0.6, 75, 0, 0.6],
    chocolate: [535, 7.7, 59.4, 29.7, 3.4, 51.5], "chocolate syrup": [279, 2.1, 65, 1.1, 2.6, 49.7], "ice cream": [207, 3.5, 23.6, 11, 0.7, 21.2], sesame: [573, 17.7, 23.5, 49.7, 11.8, 0.3], lemon: [22, 0.4, 6.9, 0.2, 0.3, 2.5], coffee: [1, 0.1, 0, 0, 0, 0],
    "roasted chana": [369, 22.5, 58.1, 5.2, 12.2, 10.7], oats: [379, 13.2, 67.7, 6.5, 10.1, 1], whey: [352, 78, 6.3, 1.6, 3.1, 0], "greek yogurt": [97, 9, 4, 5, 0, 4], peanuts: [587, 24.4, 21.3, 49.7, 8.4, 4.9]};
  const ADD = {
    // Canteen
    "Maggi (cooked)": ["plate", 250, null, {"instant noodles": 70}, "maggi, maggie, maggi noodles, masala maggi, plain maggi, maggi masala, instant noodles, 2 minute noodles, two minute noodles", 250],
    "Cheese maggi": ["plate", 275, null, {"instant noodles": 70, cheese: 25}, "cheese maggie, maggi with cheese, cheese masala maggi", 275],
    "Egg maggi": ["plate", 310, null, {"instant noodles": 70, egg: 50, oil: 5}, "egg maggie, anda maggi, maggi with egg", 310],
    "Veg maggi": ["plate", 300, null, {"instant noodles": 70, onion: 20, tomato: 20, peas: 10, oil: 4}, "vegetable maggi, veg masala maggi, tadka maggi, fried maggi, onion maggi, butter maggi", 300],
    "Paneer maggi": ["plate", 300, null, {"instant noodles": 70, paneer: 40, oil: 4}, "maggi with paneer", 300],
    "Bread omelette": ["plate", 190, null, {bread: 56, egg: 100, onion: 15, oil: 9}, "bread omlette, bread omlet, bread omelet, omelette bread, omelette with bread, anda bread, bread anda, bread egg"],
    "Cheese omelette": ["piece", 135, 135, {egg: 100, cheese: 20, oil: 7}, "cheese omlette, cheese omelet"],
    "Bread butter": ["plate", 66, null, {bread: 56, butter: 10}, "butter bread, bread and butter, butter toast, toast butter, bread with butter"],
    "Bread jam": ["plate", 76, null, {bread: 56, jam: 20}, "jam bread, bread and jam, jam toast, bread with jam"],
    "Bread butter jam": ["plate", 86, null, {bread: 56, butter: 10, jam: 20}, "bread jam butter, butter jam bread, bread butter and jam"],
    "Chilli potato": ["plate", 220, null, {potato: 180, cornflour: 22, oil: 20, capsicum: 20, onion: 20, ketchup: 15}, "chili potato, chilly potato, chilli potatoes, crispy chilli potato"],
    "Honey chilli potato": ["plate", 220, null, {potato: 180, cornflour: 22, oil: 20, capsicum: 15, honey: 22, sesame: 3, ketchup: 10}, "honey chili potato, honey chilly potato, honey chilli potatoes"],
    "Paneer momos": ["plate", 160, 27, {maida: 60, paneer: 55, onion: 20, cabbage: 15, oil: 3}, "paneer momo, steamed paneer momos"],
    "Fried paneer momos": ["plate", 165, 28, {maida: 60, paneer: 55, onion: 20, cabbage: 15, oil: 18}, "paneer fried momos"],
    "Fried chicken momos": ["plate", 165, 28, {maida: 60, chicken: 50, onion: 25, oil: 18}, "chicken fried momos"],
    "Cheese fries": ["serving", 170, null, {potato: 190, oil: 17, cheese: 30}, "cheesy fries, loaded fries, fries with cheese"],
    "Paneer shawarma": ["piece", 220, 220, {maida: 45, paneer: 70, mayonnaise: 18, oil: 5, cabbage: 20, onion: 10}, "paneer shwarma, paneer shawarma roll"],
    "Veg shawarma": ["piece", 200, 200, {maida: 45, potato: 50, mayonnaise: 18, oil: 8, cabbage: 25, onion: 10}, "veg shwarma"],
    "Chicken wings": ["plate", 180, 30, {chicken: 145, cornflour: 12, oil: 18}, "fried chicken wings, chicken wing"],
    "Veg puff": ["piece", 90, 90, {maida: 34, butter: 14, potato: 35, peas: 5, oil: 2}, "veg patties, veg pattie, patties, pattice, puff, aloo puff, aloo patties, veg patty, vegetable puff"],
    "Egg puff": ["piece", 95, 95, {maida: 34, butter: 14, egg: 25, onion: 20, oil: 2}, "egg patties"],
    "Paneer puff": ["piece", 95, 95, {maida: 34, butter: 14, paneer: 35, onion: 10, oil: 2}, "paneer patty"],
    "Chicken puff": ["piece", 95, 95, {maida: 34, butter: 14, chicken: 30, onion: 15, oil: 2}, "chicken patties"],
    "Chocolate shake": ["glass", 300, null, {milk: 200, "ice cream": 35, "chocolate syrup": 25, sugar: 10}, "chocolate milkshake, choco shake, chocolate milk shake"],
    "KitKat shake": ["glass", 300, null, {milk: 200, "ice cream": 35, chocolate: 25, sugar: 8}, "kitkat milkshake, kit kat shake, kit kat milkshake"],
    "Strawberry shake": ["glass", 300, null, {milk: 200, "ice cream": 35, sugar: 22}, "strawberry milkshake"],
    "Vanilla shake": ["glass", 300, null, {milk: 200, "ice cream": 60, sugar: 12}, "vanilla milkshake"],
    "Mojito": ["glass", 300, null, {sugar: 30, lemon: 15}, "virgin mojito, mint mojito, blue lagoon, mocktail"],
    "Choco lava cake": ["piece", 90, 90, {chocolate: 30, butter: 14, egg: 15, maida: 13, sugar: 16}, "choco lava, chocolava, lava cake, chocolate lava cake, chocolate lava"],
    "Paneer burger": ["piece", 190, 190, {bread: 55, paneer: 60, maida: 8, oil: 10, mayonnaise: 10, onion: 15, tomato: 15}, "paneer tikka burger"],
    "Cheese sandwich": ["piece", 130, 130, {bread: 56, cheese: 30, butter: 8, tomato: 20}, "cheese grilled sandwich, cheese toast, cheese chilli toast, chilli cheese toast"],
    "Schezwan fried rice": ["plate", 300, null, {rice: 230, cabbage: 30, carrot: 20, oil: 15}, "schezwan rice, veg schezwan fried rice"],
    "Paneer fried rice": ["plate", 320, null, {rice: 220, paneer: 45, carrot: 20, oil: 14}],
    "Egg noodles": ["plate", 300, null, {maida: 60, egg: 60, cabbage: 40, oil: 15}, "egg chowmein, egg hakka noodles"],
    "Chicken burger (fried)": ["piece", 190, 190, {bread: 55, chicken: 65, maida: 10, oil: 11, mayonnaise: 12, onion: 15}, "crispy chicken burger, zinger burger"],
    "Cheese balls": ["plate", 120, 20, {potato: 50, cheese: 35, maida: 15, oil: 14}, "cheese ball, cheese corn balls, corn cheese balls"],
    // Mess
    "Butter roti": ["piece", 45, 45, {atta: 30, butter: 5}, "roti with butter, butter chapati, butter tandoori roti, butter phulka, buttered roti"],
    "Ghee roti": ["piece", 44, 44, {atta: 30, ghee: 4}, "ghee chapati, roti with ghee, ghee wali roti"],
    "Karela sabzi": ["katori", 120, null, {karela: 110, onion: 25, oil: 9}, "karela, bitter gourd, karela fry, karela ki sabzi, bitter gourd sabzi"],
    "Tinda sabzi": ["katori", 150, null, {tinda: 130, onion: 15, tomato: 20, oil: 7}, "tinda, tinda masala, tinde, tinde ki sabzi"],
    "Cabbage sabzi": ["katori", 130, null, {cabbage: 120, peas: 15, oil: 7}, "patta gobhi, patta gobi, patta gobhi sabzi, patta gobi sabzi, cabbage, bandh gobi, patta gobi matar, cabbage fry"],
    "Soya chunk curry": ["katori", 150, null, {"soya chunks": 20, onion: 30, tomato: 30, oil: 8}, "soya curry, soyabean sabzi, soya bean sabzi, soya sabzi, soya chunks curry, nutri, nutri curry, nutrela sabzi, nutri kulcha sabzi, soya bean, soyabean, soya badi, soya chunks sabzi"],
    "Aloo soya": ["katori", 150, null, {"soya chunks": 12, potato: 50, onion: 20, tomato: 25, oil: 8}, "aloo nutri, aloo nutrela, aloo soyabean, aloo soya sabzi"],
    "Mushroom masala": ["katori", 150, null, {mushroom: 90, onion: 35, tomato: 35, oil: 10}, "mushroom curry, mushroom sabzi, kadai mushroom"],
    "Gatte ki sabzi": ["katori", 150, null, {besan: 28, curd: 35, oil: 11, onion: 15}, "gatte, gatta curry, gatte ki sabji, besan gatte, gatta"],
    "Ker sangri": ["katori", 100, null, {"ker sangri": 30, oil: 12}, "ker sangri ki sabzi, kair sangri"],
    "Mixed pickle": ["spoon", 15, null, {"raw mango": 9, oil: 3}, "pickle, achaar, achar, aachar, mango pickle, aam ka achar, mix achar, lemon pickle"],
    "Ghewar": ["piece", 90, 90, {maida: 25, ghee: 18, sugar: 30, milk: 15}, "malai ghewar, rabdi ghewar"],
    // Coffee with its size on the menu, mostly milk
    "Espresso": ["cup", 36, null, {coffee: 36}, "espresso shot, single espresso, coffee espresso shot"],
    "Americano": ["cup", 150, null, {coffee: 150}, "americano, cafe americano"],
    "Cappuccino (no sugar)": ["cup", 180, null, {milk: 120, coffee: 60}, "cappuccino, cappucino, capuccino"],
    "Cafe latte (no sugar)": ["cup", 240, null, {milk: 195, coffee: 45}, "latte, cafe latte, caffe latte"],
    // The mess live counter. The person weighed it up: 100 g of paneer in a full bhurji, 50 g in a half one and in the curry. The rest is estimated.
    "Paneer bhurji (mess)": ["plate", 190, null, {paneer: 100, onion: 40, tomato: 40, capsicum: 10, oil: 12}],
    "Half paneer bhurji (mess)": ["plate", 95, null, {paneer: 50, onion: 20, tomato: 20, capsicum: 5, oil: 6}],
    "Paneer curry (mess)": ["katori", 180, null, {paneer: 50, onion: 40, tomato: 50, oil: 12}],
    "Roasted paneer (mess)": ["plate", 110, null, {paneer: 100, onion: 15, oil: 5}, "roasted paneer, roast paneer, grilled paneer"],
    "Veg rice (mess)": ["plate", 220, null, {rice: 180, cabbage: 15, carrot: 15, peas: 10, oil: 8}, "veg rice, vegetable rice"],
    // Snacks and the gym
    "Roasted chana": ["serving", 30, null, {"roasted chana": 30}, "bhuna chana, bhune chane, roasted gram, roasted chickpeas"],
    "Protein bar": ["piece", 60, 60, {whey: 24, oats: 15, peanuts: 8, honey: 12}, "protein bars", 60],
    "Greek yogurt": ["bowl", 150, null, {"greek yogurt": 150}, "greek yoghurt, hung curd, plain greek yogurt"],
    "Burrito (veg)": ["piece", 250, 250, {maida: 55, rice: 60, "roasted chana": 20, cheese: 25, tomato: 30, oil: 9}, "burrito, veg burrito, bean burrito"],
    "Bubble tea": ["glass", 350, null, {milk: 120, sugar: 25, cornflour: 28}, "boba tea, boba, bubble milk tea"],
    "Overnight oats": ["bowl", 250, null, {oats: 45, milk: 150, honey: 10}, "oats with milk, milk oats, oats in milk"],
    // Values in the big list that were far off
    "Khakhra": ["piece", 11, 11, {atta: 9, oil: 2}, "khakra, methi khakhra, masala khakhra"],
    "Sweet lassi": ["glass", 250, null, {curd: 185, sugar: 24}, "lassi, meethi lassi, punjabi lassi, dahi lassi"]};

  // A plate holds this many pieces. Anything else on a plate is 250 g.
  FOOD_DATA.plates = {spring: 4, samosa: 2, kachori: 2, idli: 2, vada: 2, vadai: 2, poori: 4, puri: 4, roti: 2, chapati: 2, phulka: 2, paratha: 1, dosa: 1, uttapam: 1, naan: 1, kulcha: 1, sandwich: 1, burger: 1, roll: 1,
    shawarma: 1, pakora: 4, pakoda: 4, bhaji: 4, tikki: 2, cutlet: 2, egg: 2, omelette: 1, jalebi: 3, ladoo: 2, jamun: 2, rasgulla: 2, thepla: 2, khakhra: 2, cheela: 2, bread: 2, toast: 2, pav: 2, puff: 1, patties: 1, pizza: 2,
    pancake: 2, cake: 1, pastry: 1, brownie: 1, kebab: 4, nuggets: 6};
  // Sizes that fit the food better than the general ones
  FOOD_DATA.portions.unshift(["fries", "piece", 5], ["fries", "plate", 150], ["fries", "cup", 60], ["nuggets", "piece", 16], ["pakora", "piece", 20], ["pakoda", "piece", 20], ["patties", "piece", 90], ["pastry", "piece", 75], ["cake", "piece", 60],
    ["pancake", "piece", 60], ["pizza", "slice", 105], ["bread", "slice", 28], ["cake", "slice", 60], ["cream", "scoop", 66], ["whey", "scoop", 30], ["sugar", "spoon", 5], ["honey", "spoon", 20], ["jam", "spoon", 20], ["butter", "spoon", 14], ["ghee", "spoon", 13],
    ["oil", "spoon", 13], ["ketchup", "spoon", 17], ["mayonnaise", "spoon", 14], ["chutney", "spoon", 15], ["pickle", "spoon", 15], ["pickle", "piece", 10], ["chana", "cup", 60], ["chia", "spoon", 12], ["peanuts", "spoon", 15], ["soup", "bowl", 250],
    ["energy", "pack", 250], ["bull", "pack", 250], ["", "pizza", 250], ["", "slice", 50], ["", "scoop", 60], ["", "spoon", 15]);

  const {columns, rows, aliases, sources} = FOOD_DATA, at = Object.fromEntries(columns.map((c, i) => [c, i])), source = sources.indexOf("Our recipe, USDA and IFCT ingredients");
  for (const [name, [unit, grams, piece, parts, others, pack]] of Object.entries(ADD)) {
    const row = Array(columns.length).fill(null);
    Object.entries({name, category: "DISH", serving_unit: unit, serving_g: grams, piece_g: piece, pack_g: pack || null, source, confidence: "low"}).forEach(([c, v]) => { row[at[c]] = v; });
    ["kcal", "protein_g", "carbs_g", "fat_g", "fibre_g", "sugar_g"].forEach((c, n) => { if (Object.keys(parts).every(i => n in IN[i])) row[at[c]] = Math.round(1000 * Object.entries(parts).reduce((sum, [i, g]) => sum + IN[i][n] * g / 100, 0) / grams) / 10; });
    const old = rows.findIndex(r => r[at.name] === name && r[at.category] === "DISH"), place = old < 0 ? rows.push(row) - 1 : (rows[old] = row, old);
    for (const alias of [name.toLowerCase(), ...(others || "").split(", ").filter(Boolean)]) aliases[alias] = place;
  }
  // More names for dishes that are already there
  for (const [name, others] of [["Jeera aloo", "aloo jeera, jeera alu, aloo zeera, sukhe aloo"], ["Mango pickle (Aam ka achaar)", "pickle, achar, achaar, aachar, mango pickle, aam ka achar"]]) {
    const place = rows.findIndex(r => r[at.name] === name);
    if (place >= 0) for (const alias of others.split(", ")) aliases[alias] = place;
  }
  // Energy drinks: the numbers are for 100 ml, and a can's size was missing
  for (const [name, brand, kcal, carbs, ml, others, confidence] of [["Red Bull Energy Drink", "Red Bull", 45, 11, 250, "red bull, redbull, red bull energy drink", "medium"], ["Monster Energy Drink", "Monster", 47, 11.9, 350, "monster, monster energy, monster energy drink", "low"]]) {
    const old = rows.findIndex(r => r[at.name] === name), place = old < 0 ? rows.push(Array(columns.length).fill(null)) - 1 : old;
    for (const [c, v] of Object.entries({name, brand, category: "JUICE", serving_unit: "pack", serving_g: ml, pack_g: ml, kcal, protein_g: 0, carbs_g: carbs, fat_g: 0, source: sources.indexOf("Product listing"), confidence})) rows[place][at[c]] = v;
    for (const alias of others.split(", ")) aliases[alias] = place;
  }
}
