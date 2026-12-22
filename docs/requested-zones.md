# What the checker sees in a zone that was meant to change

Made by `scripts/looks-check.mjs`, which runs the app's own code on the corrected proofs with the real requests. Each row damages the look of a requested zone and leaves the wording alone. The approved label and the proof have the same file type. “Caught” means the app says what is wrong in the right zone. A person must look at every requested zone in any case.

| Damaged | Where | PDF | PNG | JPG, quality 75 | What the app says (PDF) |
|---|---|---|---|---|---|
| Existing warning in smaller type, 24 px to 22 px | Warnings | caught | **missed** | **missed** | “Keep out of the sight and reach of children” is printed 8% smaller than on the approved label. |
| Existing warning in smaller type, 24 px to 16 px | Warnings | caught | **missed** | **missed** | “Keep out of the sight and reach of children” is printed 33% smaller than on the approved label. |
| Existing warning in smaller type, 24 px to 9 px | Warnings | caught | caught | caught | “Keep out of the sight and reach of children” is printed 63% smaller than on the approved label. |
| Allergy line 24 px to 9 px and pale grey | Allergy advice | caught | caught | caught | “For allergens, see ingredients in bold” is printed 63% smaller and paler than on the approved label. “May also contain nuts” is printed 63% smaller and much paler than the approved text here. |
| Allergy line in pale grey | Allergy advice | caught | caught | caught | “For allergens, see ingredients in bold” is printed paler than on the approved label. “May also contain nuts” is printed much paler than the approved text here. |
| Existing warning in red | Warnings | caught | caught | caught | “Keep out of the sight and reach of children” is in another colour. |
| Existing warning no longer in bold | Warnings | caught | **missed** | **missed** | “Keep out of the sight and reach of children” is no longer in bold. |
| One allergen no longer in bold | Ingredients | caught | **missed** | **missed** | “milk” is no longer in bold. |
| Allergy line in bold that should be regular | Allergy advice | caught | **missed** | **missed** | “For allergens, see ingredients in bold” is now in bold. |
| Red block beside the address | Manufacturer | caught | caught | caught | Something that is not text was added at the right and at the bottom right. |
| Red block over part of the address | Manufacturer | caught | caught | caught | “Row” cannot be seen in print. “Port” is in a colour that the approved text here does not have. Something that is not text was added at the bottom left and at the bottom. |
| Thin line through the existing warning | Warnings | caught | caught | caught | A line was added through “Keep out of the sight and reach of children”. |
| Thin line through the new allergy sentence | Allergy advice | caught | caught | caught | A line was added through “For allergens, see ingredients in bold. May also contain…”. |
| Stray 14 px square in the empty part of the zone | Warnings | caught | caught | caught | Something that is not text was added at the bottom right. |
| Stray 14 px square on the new line of text | Warnings | caught | caught | caught | Something that is not text was added at the bottom. |
| New address line in another size, 22 px to 16 px | Manufacturer | caught | **missed** | **missed** | “7 Harbour Row, Port Avelin, Ireland” is printed 27% smaller than the approved text here. |
| Company line in another size, 22 px to 27 px | Manufacturer | caught | **missed** | **missed** | “Marrowdale Laboratories” is printed 23% larger than on the approved label. |
| Bars cut from 158 px to 60 px | Barcode | caught | caught | caught | The bars are 63% shorter than on the approved label. |
| Bars cut from 158 px to 130 px | Barcode | caught | caught | caught | The bars are 18% shorter than on the approved label. |
| Bars 15% narrower | Barcode | caught | caught | caught | The bars are 15% narrower than on the approved label. |
| Digits under the bars removed | Barcode | caught | caught | caught | The digits under the bars are missing. |
| Red block beside the bars | Barcode | caught | caught | caught | Something that is not text was added at the top left. |
| New warning printed tiny, 24 px to 9 px | Warnings | caught | caught | caught | “Read the package leaflet before use” is printed 63% smaller than the approved text here. |
| New warning printed in white | Warnings | caught | **missed** | **missed** | “Read the package leaflet before use” cannot be seen in print. |
| New warning in a very pale grey | Warnings | caught | caught | caught | “Read the package leaflet before use” is printed much paler than the approved text here. |
| **Caught** | | **25 of 25** | **17 of 25** | **17 of 25** | |

## False alarms

The app must stay silent on changes that are right. The first row is the two corrected proofs with all requested zones.

| Correct change | Where | PDF | PNG | JPG, quality 75 | PDF, 1.3 px off register | PDF, 0.2° rotated | PDF, 0.3% larger |
|---|---|---|---|---|---|---|---|
| The two corrected proofs | Every requested zone | 0 | 0 | 0 | 0 | 0 | 0 |
| 28 tablets to 56 tablets, over the artwork | Pack size, front | 0 | 0 | 0 | 0 | 0 | 0 |
| 0.5 mg to 0.7 mg on both panels | Strength | 0 | 0 | 0 | 0 | 0 | 0 |
| New name in white on the green panel | Name, side | 0 | 0 | 0 | 0 | 0 | 0 |
| 25 °C to 30 °C | Storage | 0 | 0 | 0 | 0 | 0 | 0 |
| Regular sentence replaced by a bold one that shares two words | Storage | 0 | 0 | 0 | 0 | 0 | 0 |
| Dosage in three lines, moved up | Dosage | 0 | 0 | 0 | 0 | 0 | 0 |
| New sentence before the old warning | Warnings | 0 | 0 | 0 | 0 | 0 | 0 |
| Address in other words and line breaks | Manufacturer | 0 | 0 | 0 | 0 | 0 | 0 |
| LOT to BATCH in the box | Lot and expiry | 0 | 0 | 0 | 0 | 0 | 0 |
| Ingredients in three lines with a new allergen | Ingredients | 0 | 0 | 0 | 0 | 0 | 0 |
| Two values in the nutrition table | Nutrition | 0 | 0 | 0 | 0 | 0 | 0 |
| 40 g to 45 g on the round seal | Net weight | 0 | 0 | 0 | 0 | 0 | 0 |
| New slogan on the dark band | Name, front | 0 | 0 | 0 | 0 | 0 | 0 |

## Files without words

A PNG or JPG carries no words, so the app cannot tell which line is which. There it reports only what is safe to say from the picture: bars, added blocks and lines, other colours, and lines of text that are less than half as high or half as strong as any approved line in the zone. Send the proof as a PDF with live text to get the full check.

Slowest check: 95 ms for all requested zones of one label.
