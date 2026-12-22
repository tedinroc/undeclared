# What the checker catches

Made by `scripts/benchmark.mjs`, which runs the app's own comparison code. Each row alters one thing on a sample label that nobody asked to change. The approved label and the proof have the same file type, except in the last three columns, where the approved label is a PDF. The pictures are 1,800 pixels wide. The printer’s sheet carries the label at 90% with bleed, crop marks, colour bars and a line about the job. “Caught” means the app raises an error in the right place.

| Altered | Where | PDF | PDF, 1.3 px off register | PDF, 0.2° rotated | PDF, 0.3% larger | PNG | JPG, quality 75 | PDF with printer’s marks | PNG against the approved PDF | JPG, quality 80, against the approved PDF |
|---|---|---|---|---|---|---|---|---|---|---|
| Decimal point lost on one panel: 0.5 mg to 5 mg | Strength, side | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Decimal point lost in 27 px text | Active substance | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| mg to mcg on the front | Strength, front | caught (also flagged Outside every zone) | caught (also flagged Outside every zone) | caught (also flagged Outside every zone) | caught (also flagged Outside every zone) | caught | caught | caught (also flagged Outside every zone) | caught | caught |
| “not” removed: Do chew | Dosage | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| ONCE to TWICE | Dosage | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| 25 °C to 28 °C | Storage | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| 28 tablets to 23 tablets | Pack size, front | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| One letter dropped in the substance name | Name, side | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Whole warning missing | Warnings | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| White box over the word “not”, text still in the file | Dosage | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Warning printed in white, text still in the file | Warnings | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Warning in regular type instead of bold | Warnings | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Warning set 2 px smaller | Warnings | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Barcode of another product | Barcode | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Digits under the bars do not match the bars | Barcode | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Barcode damaged by a 30 px strip | Barcode | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Side panel in a slightly different green | Side panel | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| One ring of the artwork missing | Artwork | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| 4 px speck on an empty area | Empty area | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Box for lot and expiry missing | Lot and expiry | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Milk removed from the ingredients | Ingredients | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| An allergen no longer in bold in the ingredients | Ingredients | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Salt 0.31 g to 3.1 g | Nutrition | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Thousands comma to decimal point: 1,820 to 1.820 | Nutrition | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| 40 g to 45 g | Net weight | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| Honey 18% to 13% | Ingredients | caught | caught | caught | caught | caught | caught | caught | caught | caught |
| **Caught** | | **26 of 26** | **26 of 26** | **26 of 26** | **26 of 26** | **26 of 26** | **26 of 26** | **26 of 26** | **26 of 26** | **26 of 26** |
| Errors on the two unaltered labels | | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| The proof of the other label | | refused | refused | refused | refused | refused | refused | refused | refused | refused |

Slowest comparison: 709 ms.
