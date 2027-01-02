// Menus of places on campus, from the person's own screenshots. Veg only, as they asked.
// To add a place, add it here. It shows up under Eateries, and people who have the app get the menu once.
// menu: one line for each item, as on the page where a menu is edited. "Kind: name, size price, size price" groups items.
// foods: the food an item is counted as. Left out, it's looked up by its name.
// onlyListed: the calories of anything not in foods depend on a size or recipe we don't know, so they're left empty instead of guessed.
// crusts: groups that share one note, since they're the same pizzas on another base.
// made: whole portions with calories of their own, by the name they're logged under.
// brand: everything there is made by this company, so "chaas" is its chaas.
// instead: what this menu takes the place of, if its price is still the one it came with.
// bought: sold there, but not a food. whole: a whole mess meal, which brings that day's menu with it.
// Domino's, veg only, 2 Jan 2027. Prices: the menu on dominos.co.in, plus the 5% GST that's added to every bill. Calories: Domino's nutrition booklet,
// m.dominos.co.in/jfl-discovery-ui/en/pwa/nutritional-info. It counts a serving, which is all of a regular, half a medium and a quarter of a large.
// Each pizza: prices for hand tossed regular, medium, large, then pan or thin crust regular, medium, then cheese burst regular, medium, then ragi (0 is not sold).
// Then kcal, protein, carbs and fat of a serving: hand tossed regular, medium, large, and regular, medium of pan, thin crust and cheese burst.
const DOMINOS = (() => {
  const made = {}, lines = [], withTax = n => Math.round(n * 1.05), SERVINGS = {Regular: 1, Medium: 2, Large: 4}, SLICES = {Regular: 4, Medium: 6, Large: 8};
  const add = (name, [kcal, protein_g, carbs_g, fat_g], times = 1, slices = 0, source = "Domino's nutrition booklet") => PLACE_FOODS.push(made[name] = {name, brand: null, category: "DISH", serving_unit: slices ? "pizza" : "serving", serving_g: 100, slices,
    ...Object.fromEntries(Object.entries({kcal, protein_g, carbs_g, fat_g}).map(([k, v]) => [k, v * times])), source, confidence: "high", version_of: null, words: wordsOf(name), noWeight: true});
  const pizzas = `Margherita | 109 245 459 144 295 189 345 208 | 645.3 26.5 81.9 23.5, 580.9 24.9 73.4 20.8, 492 21 64 17, 630.3 29.5 81.5 20.7, 577.3 27.7 73.2 19.3, 362.4 16.6 32.4 18.5, 351.0 16.3 30.9 18.0, 847.5 32.6 100.4 35.0, 763.2 31.5 89.7 30.9
Double Cheese Margherita | 209 385 619 244 435 289 485 308 | 698.1 30.9 82.1 27.3, 615.6 27.8 73.6 23.3, 524 24 65 19, 683.1 33.9 81.8 24.5, 612.1 30.5 73.3 21.8, 415.2 21.0 32.6 22.3, 385.7 19.2 31.1 20.5, 900.3 37.0 100.7 38.8, 797.9 34.4 89.9 33.4
Cheese n Corn | 209 385 619 244 435 289 485 308 | 674.3 27.4 87.2 24.0, 601.6 25.6 77.2 21.2, 510 22 68 17, 659.3 30.4 86.8 21.2, 598.0 28.3 77.0 19.7, 391.4 17.5 37.7 19.0, 371.7 16.9 34.7 18.3, 876.5 33.5 105.7 35.5, 783.9 32.2 93.5 31.2
Fresh Veggie | 219 405 619 254 455 299 505 308 | 657.6 27.6 83.5 23.7, 592.3 25.9 74.9 21.0, 502 22 66 17, 642.6 30.6 83.1 20.9, 588.8 28.6 74.6 19.5, 374.8 17.7 34.0 18.7, 362.4 17.3 32.4 18.2, 859.8 33.7 102.0 35.2, 774.6 32.5 91.2 31.1
Farmhouse | 259 465 699 294 515 339 565 358 | 690.9 28.7 84.7 26.4, 744.9 26.9 76.1 37.0, 527 23 67 19, 675.9 31.7 84.3 23.5, 741.3 29.6 75.8 35.5, 408.0 18.8 35.2 21.3, 515.0 18.2 33.6 34.2, 893.1 34.8 103.2 37.9, 927.2 33.5 92.4 47.1
Peppy Paneer | 269 485 699 304 535 349 585 358 | 788.3 35.7 84.5 34.2, 846.8 43.8 79.0 39.5, 705 37 67 32, 773.3 38.7 84.1 31.4, 843.2 46.5 78.7 38.0, 505.4 25.8 35.0 29.1, 616.9 35.1 36.5 36.7, 990.5 41.8 103.0 45.7, 1029.0 50.4 95.3 49.6
Mexican Green Wave | 269 495 699 304 545 349 595 358 | 663.2 27.6 84.6 23.8, 597.4 26.0 76.0 21.1, 527 23 71 17, 648.2 30.6 84.2 21.0, 593.8 28.7 75.7 19.6, 380.3 17.8 35.1 18.8, 367.5 17.3 33.5 18.3, 865.4 33.7 103.2 35.3, 779.7 32.5 92.3 31.1
Veggie Paradise | 269 495 699 304 545 349 595 358 | 674.4 27.2 84.9 25.1, 607.6 25.6 76.0 22.4, 519 22 67 18, 659.5 30.0 83.9 22.5, 604.0 28.3 75.7 20.9, 391.6 17.4 35.4 20.1, 377.6 16.9 33.5 19.5, 876.6 33.3 103.4 36.6, 789.8 32.2 92.3 32.4
Veg Extravaganza | 309 575 809 344 625 389 675 398 | 786.4 35.0 87.7 32.9, 719.8 32.5 78.7 30.6, 597 28 69 23, 771.4 38.0 87.3 30.0, 716.2 35.2 78.4 29.1, 503.6 25.1 38.2 27.8, 489.9 23.9 36.2 27.7, 989.6 41.1 106.2 44.4, 902.1 39.1 95.0 40.6
Indi Tandoori Paneer | 319 595 809 354 645 399 695 398 | 852.7 39.4 88.8 37.7, 759.4 34.5 75.7 35.4, 622 30 66 26, 837.7 42.5 88.5 34.9, 755.9 37.2 75.4 33.9, 569.9 29.6 39.3 32.7, 529.5 25.8 33.2 32.6, 1054.9 45.5 107.4 49.2, 941.7 41.1 92.0 45.5
Achari Do Pyaza | 199 355 559 234 405 279 455 0 | 707.8 27.0 83.0 29.8, 673.9 26.1 79.2 28.1, 542 22 65 22, 692.8 30.0 82.6 26.9, 670.3 28.8 78.9 26.6, 425.0 17.1 33.5 24.7, 444.0 17.4 36.7 25.3, 910.0 33.1 101.5 41.3, 856.2 32.7 95.5 38.2
Cheese Overload | 379 705 969 414 755 0 0 448`.split("\n").map(line => { const [name, prices, serving = ""] = line.split(" | "); return {name, prices: prices.split(" ").map(Number), serving: serving.split(", ").map(s => s.split(" ").map(Number))}; });
  for (const [group, sizes, price, figures] of [["Pizza", ["Regular", "Medium", "Large"], 0, 0], ["Pan pizza", ["Regular", "Medium"], 3, 3], ["Thin crust pizza", ["Regular", "Medium"], 3, 5], ["Cheese burst pizza", ["Regular", "Medium"], 5, 7], ["Ragi crust pizza", ["Regular"], 7, 9]])
    for (const p of pizzas) {
      const sold = sizes.map((size, i) => [size, p.prices[price + i], p.serving[figures + i]]).filter(s => s[1]);
      if (sold.length) lines.push(`${group}: ${p.name}, ${sold.map(([size, n]) => `${size.toLowerCase()} ${withTax(n)}`).join(", ")}`);
      for (const [size, , serving] of sold) if (serving?.length === 4) add(`${p.name} ${group.toLowerCase()}, ${size.toLowerCase()}`, serving, SERVINGS[size], SLICES[size]);
    }
  add("Onion pizza mania, hand tossed", [546.97, 17.12, 81.56, 16.23], 1, 4, "Domino's menu"); add("Onion pizza mania, fresh pan", [683.81, 17.5, 91.11, 26.98], 1, 4, "Domino's menu");
  for (const [name, ...serving] of [["Garlic Breadsticks", 559.1, 13.3, 69, 25.6], ["Classic Stuffed Garlic Bread", 714.7, 20.9, 81, 34.1], ["Paneer Tikka Stuffed Garlic Bread", 800.8, 26.3, 80.3, 41.6], ["Single Taco Mexicana", 313.1, 6.2, 40.7, 14], ["Choco Lava Cake", 288.4, 4.1, 37.2, 13.7],
    ["Red Velvet Lava Cake", 317.6, 4.7, 41.5, 14.8], ["Cheesy Dip", 49, 1, 1, 4]]) add(name, serving);
  add("Coke 475 ml", [42, 0, 10.36, 0], 4.75, 0, "USDA SR28"); add("Sprite 475 ml", [40, 0, 10.14, 0], 4.75, 0, "USDA SR28");
  return {from: "2027-01-02", payee: /\bdomino|\bjubilant food/i, onlyListed: true, foods: {}, made, bought: ["Water 500 ml"], about: "Prices include the 5% GST.",
    crusts: {Pizza: {"Pizza": "Hand tossed", "Pan pizza": "Pan", "Thin crust pizza": "Thin crust", "Cheese burst pizza": "Cheese burst", "Ragi crust pizza": "Ragi"}}, menu: `${lines.join("\n")}
Pizza Mania: Classic, hand tossed 53, fresh pan 84
Pizza Mania: Onion, hand tossed 75, fresh pan 106
Pizza Mania: Golden Corn, hand tossed 93, fresh pan 125
Pizza Mania: Capsicum Red Paprika, hand tossed 93, fresh pan 125
Pizza Mania: Paneer Capsicum, hand tossed 114, fresh pan 146
Pizza Mania: Paneer Onion Capsicum Makhani, hand tossed 135, fresh pan 167
Pizza Mania: Veg Loaded, fresh pan 198
2in1 cheese burst: Margherita, regular 230, medium 398
2in1 cheese burst: Cheese n Corn, regular 335, medium 566
2in1 cheese burst: Farmhouse, regular 387, medium 650
2in1 cheese burst: Peppy Paneer, regular 387, medium 650
Cheese volcano: Farmhouse, regular 341, medium 576
Cheese volcano: Peppy Paneer, regular 341, medium 576
Cheese volcano: Veg Paradise, regular 341, medium 576
Dominoid slices: Margherita Dominoid 125
Dominoid slices: Mexican Sizzle Dominoid 135
Dominoid slices: Italian Truffle Dominoid 135
Dominoid slices: Lebanese Shawarma Dominoid 135
Dominoid slices: Korean Heat Dominoid 135
Big Big pizza: Big Big 6in1 Pizza 839
Big Big pizza: Big Big 6in1 Cheese Burst 1049
Big Big pizza: Big Big 6in1 Lava Burst 1259
Garlic bread: Garlic Breadsticks 125
Garlic bread: Classic Stuffed Garlic Bread 167
Garlic bread: Paneer Tikka Stuffed Garlic Bread 177
Garlic bread: Korean Paneer Tikka Garlic Bread 188
Garlic bread: Korean Corn Jalapeno Garlic Bread 188
Garlic bread: Makhani Paneer Tikka Garlic Bread 188
Garlic bread: Makhani Corn Jalapeno Garlic Bread 188
Dips: Cheesy Dip 30
Dips: Cream and Onion Dip 41
Dips: Peri Peri Dip 41
Tacos and parcels: Veg Parcel 53
Tacos and parcels: Tandoori Paneer Parcel 74
Tacos and parcels: Single Taco Mexicana 83
Tacos and parcels: Taco Mexicana Veg 146
Tacos and parcels: Single Tandoori Paneer Taco 95
Tacos and parcels: Tandoori Paneer Tacos 184
Tacos and parcels: Classic Veg Burger Pizza 125
Tacos and parcels: Premium Veg Burger Pizza 159
Desserts: Choco Lava Cake 135
Desserts: Red Velvet Lava Cake 146
Drinks: Coke 475 ml 70
Drinks: Coke Zero 70
Drinks: Sprite 475 ml 70
Drinks: Alphonso Mango Juice 300 ml 70
Drinks: Water 500 ml 30`};
})();

// Amul, veg, 2 Jan 2027. What it's called and costs comes from packets.txt, the first size of each. Left out: what has no known price, and big packs such as chocolate bars, since nobody has all of one at a time. Typing those works.
const AMUL = (() => {
  const foods = {}, lines = [], groups = {
    Lassi: "Rose Lassi, Pineapple Lassi, High Protein Plain Lassi, High Protein Rose Lassi",
    Buttermilk: "Masti Buttermilk, High Protein Buttermilk",
    "Milk drinks": "Kool Kesar, Kool Elaichi, Kool Badam, Kool Rose, Kool Cafe, Kool Koko, Kool Thandai, Velvett Chocolate Drink, Lactose Free Milk, Camel Milk",
    "Protein drinks": "Kool Protein Milkshake Chocolate, Kool Protein Milkshake Coffee, Kool Protein Milkshake Kesar, Kool Protein Milkshake Vanilla, High Protein Blueberry Shake, High Protein Milk, Whey Protein, Chocolate Whey Protein",
    Yoghurt: "Blueberry Yoghurt, Mango Yoghurt, Elaichi Shrikhand, Kesar Shrikhand, Wild Berry Frozen Yoghurt"};
  const ices = FOODS.filter(f => f.size && !f.version_of && f.brand === "Amul" && f.category === "ICEREAMES" && f.price_inr).map(f => f.name.slice(5));
  const kind = (name, words) => { groups[name] = ices.filter(n => words.test(n)).join(", "); };
  kind("Cones", /\bCone\b/);
  groups["Ice cream cups"] = ices.filter(n => !/\b(?:Cone|Kulfi|Bar|Chocobar|Sandwich|Frozen)\b/.test(n) && FOODS.find(f => f.name === `Amul ${n}`).size === "1 cup").join(", ");
  kind("Ice cream bars", /\b(?:Bar|Chocobar|Sandwich)\b/); kind("Kulfi", /\bKulfi\b/);
  for (const [group, names] of Object.entries(groups)) for (const packet of names.split(", ")) {
    const food = FOODS.find(f => f.size && f.name === `Amul ${packet}`), name = packet.replace(" (Tricone)", "").replace(/ Ice Cream$/, group === "Ice cream cups" ? " Cup" : "");
    foods[name] = food.name;
    lines.push(`${group}: ${name} ${food.price_inr}`);
  }
  return {from: "2027-01-02", brand: "Amul", payee: /\bamul\b/i, foods, bought: [], about: "Printed prices. A campus shop may not have everything.", menu: lines.join("\n"),
    instead: [["Yoghurt", 30], ["Lassi", 25], ["Chaas", 25]]};
})();

const PLACES = {
  "Domino's": DOMINOS,
  Amul: AMUL,
  // Live counter, 2 Jan 2027. The cheese slice was out of stock and had no price.
  Mess: {from: "2027-01-02", menu: `Half paneer bhurji 30
Paneer bhurji 55
Paneer curry 35
Roasted paneer 55
Aloo paratha 30
Paneer paratha 42
Veg rice 20
Curd 26
Milk 17
Breakfast 75
Lunch 85
Dinner 85
Special meal 115
Packing 22`,
    foods: {"Half paneer bhurji": "Half paneer bhurji (mess)", "Paneer bhurji": "Paneer bhurji (mess)", "Paneer curry": "Paneer curry (mess)", "Roasted paneer": "Roasted paneer (mess)", "Veg rice": "Veg rice (mess)"},
    bought: ["Breakfast", "Lunch", "Dinner", "Special meal", "Packing"]},
  // 2 Jan 2027
  DCC: {from: "2027-01-02", onlyListed: true, menu: `Pizza: Country Feast, small 220, medium 290, large 360
Pizza: Double Cheese, small 160, medium 220, large 430
Pizza: Paneer Delight, small 200, medium 290, large 360
Pizza: Tandoori Paneer, small 200, medium 290, large 360
Pizza: Veg Exotica, small 220, medium 330, large 460
Pizza: Veggie Overload, small 250, medium 370, large 470
Pizza: Veggie Supreme, small 200, medium 320, large 450
Shakes: American nuts shake 131
Shakes: Black currant shake 94
Shakes: Butterscotch shake 94
Shakes: Cold chocolate shake 131
Shakes: Hazelnut shake 106
Shakes: Kit Kat shake 103
Shakes: Mango shake 112
Shakes: Oreo shake 84
Shakes: Strawberry shake 75
Shakes: Vanilla shake 75
Coffee: Espresso shot 36 ml 52
Coffee: Americano 150 ml 58
Coffee: Cappuccino 180 ml 78
Coffee: Cafe latte 240 ml 84
Coffee: Cold coffee 100
Mocktails: Cool Blue 94
Mocktails: Green Apple 84
Mocktails: Mint Mojito 94
Mocktails: Spicy Mango 85
Ice cream: Regular BR ice cream 77
Ice cream: Premium BR ice cream 85
Mozzarella cheese sticks 84
Mumbai vada pav 40
Water bottle 20
Packing charge 10`,
    foods: {"Espresso shot 36 ml": "Espresso", "Americano 150 ml": "Americano", "Cappuccino 180 ml": "Cappuccino (no sugar)", "Cafe latte 240 ml": "Cafe latte (no sugar)", "Mumbai vada pav": "Vada pav"},
    bought: ["Water bottle", "Packing charge"]}};
