// Two sample labels for fictional products: zones in percent of the sheet, as they appear in the spec page the app creates.
// A zone row is: name, x, y, width, height, owner, class, approved text or value.
export const SAMPLES = {
 carton: {
  file: "tavorelle-carton",
  spec: "Label spec: Tavorelle 0.5 mg carton",
  summary: "Tavorelle 0.5 mg carton: change UK pack to Ireland pack",
  intro: "The Tavorelle 0.5 mg carton moves from the UK pack to the Ireland pack. Nothing else on the carton may change.",
  owned: ["Strength, side", "Strength, front"],
  declared: [
   ["Manufacturer", "use the Ireland entity, “7 Harbour Row, Port Avelin, Ireland”"],
   ["Barcode", "new GTIN for the Ireland pack, 9521234500278"],
   ["Warnings", "add the line “Read the package leaflet before use.”"],
  ],
  zones: [
   ["Strength, side", 45.3, 47.1, 12.1, 8.7, "Regulatory Affairs", "Critical", "0.5 mg"],
   ["Strength, front", 4.9, 35, 37.5, 26.2, "Regulatory Affairs", "Critical", "0.5 mg"],
   ["Name, front", 5.4, 8.4, 25.7, 27.4, "Regulatory Affairs", "Critical", "Tavorelle tavorelline tablets"],
   ["Name, side", 45.1, 14, 12.6, 10.8, "Regulatory Affairs", "Critical", "Tavorelle tavorelline tablets"],
   ["Pack size, front", 5.5, 62.2, 15.1, 29.3, "Packaging", "Standard", "For oral use 28 tablets"],
   ["Pack size, side", 46.5, 85.9, 9.6, 5.1, "Packaging", "Standard", "28 tablets"],
   ["Active substance", 60.4, 11.1, 29.8, 8.2, "Regulatory Affairs", "Critical", "Each tablet contains 0.5 mg tavorelline. Also contains lactose."],
   ["Dosage", 60.4, 21.9, 26.1, 8.2, "Medical Affairs", "Critical", "Take ONE tablet ONCE a day. Swallow whole with water. Do not chew."],
   ["Storage", 60.4, 33, 17.8, 7.5, "Quality", "Standard", "Do not store above 25 °C. Keep in the original carton."],
   ["Warnings", 60.4, 43.4, 28.9, 7.7, "Regulatory Affairs", "Critical", "Keep out of the sight and reach of children. Read the package leaflet before use."],
   ["Manufacturer", 60.4, 55.6, 31.6, 7, "Regulatory Affairs", "Standard", "Marrowdale Laboratories (Ireland) Ltd 7 Harbour Row, Port Avelin, Ireland"],
   ["Barcode", 60.8, 69.5, 23.5, 20.2, "Packaging", "Critical", "9521234500278"],
   ["Lot and expiry", 86.8, 69.5, 7.8, 19.6, "Packaging", "Standard", "LOT EXP"],
  ],
 },
 bar: {
  file: "brindle-oat-bar",
  spec: "Label spec: Brindle honey oat bar",
  summary: "Brindle honey oat bar: new recipe with sesame seeds",
  intro: "The new recipe has sesame seeds in place of sunflower seeds, and it is made on a line that also packs nuts. Both must be on the wrapper.",
  owned: ["Allergy advice"],
  declared: [
   ["Ingredients", "new recipe with “sesame seeds (3%)”"],
   ["Allergy advice", "add “May also contain nuts.”"],
  ],
  zones: [
   ["Allergy advice", 47.6, 34.4, 38.9, 8.2, "Food Safety", "Critical", "Allergy advice For allergens, see ingredients in bold. May also contain nuts."],
   ["Ingredients", 47.6, 10.6, 34.3, 12, "Food Safety", "Critical", "Ingredients Wholegrain oats (51%), honey (18%), butter (milk), sunflower oil, brown sugar, sesame seeds (3%), salt."],
   ["Net weight", 32.9, 78.3, 7.5, 7.4, "Packaging", "Critical", "40 g"],
   ["Name, front", 5.3, 7.6, 23.1, 27.7, "Brand", "Standard", "Brindle Honey oat bar Baked with wholegrain oats"],
   ["Nutrition", 47.6, 46.4, 30.7, 25.9, "Food Safety", "Standard", "Nutrition per 100 g Energy 1,820 kJ / 435 kcal Fat 17 g of which saturates 6.2 g Carbohydrate 58 g of which sugars 21 g Protein 8.4 g Salt 0.31 g"],
   ["Storage", 79.4, 50.6, 9.6, 6.7, "Quality", "Standard", "Store in a cool, dry place."],
   ["Barcode", 48, 74.3, 23.6, 17.1, "Packaging", "Critical", "9521234501114"],
   ["Best before", 73.3, 74.3, 21.2, 16.1, "Packaging", "Standard", "Best before"],
  ],
 },
};
