# Real-data test: India crop production (246,091 rows)

**Data.** The India agriculture "crop production" table (State, District, Crop_Year, Season, Crop, Area, Production — 246,091 rows,
1997–2015, 124 crops, 33 states, 600+ districts, ragged names, blanks, mixed units). Kaggle itself was not reachable from the test
machine, so the same real table was taken from a public mirror.

**Three writings of the same table**, so the test covers every way a government office types Hindi:
English (original), Unicode Hindi, and Kruti Dev / DevLys (same character map). The Hindi and old-font versions were derived from the real English
rows with a Hindi dictionary for states, seasons and crops and machine-transliterated district names — so the *numbers* are real, the Hindi *names* are ours.

Each file was opened in the app (246k rows opens in **Large File mode**, DuckDB) and asked the same questions; answers were compared with pandas.

| Question | App | pandas |
|---|---|---|
| rows in the file | 2,46,091 | 246,091 |
| Rajasthan + Rabi rows (English / Hindi / Kruti Dev) | 2,999 | 2,999 |
| total Area of wheat in Rajasthan (asked in Hinglish: *rajasthan me gehu ka kul kshetrafal*) | 3,36,13,521 (451 rows) | same |
| total Rice production in 2014 (Kruti Dev question) | 10,40,18,196 | 104,018,196 |
| crop with the largest total area | Rice 74,71,25,281 (all three writings) | same |

## What the test found, and fixed
* a **year column was treated as an amount** (the "largest total area" answer used Crop_Year) → years are now their own kind of column;
* "in 2010" now filters the year; a **range of years** is refused with guidance instead of answering a wrong number;
* values were capped at 40 per column in Large File mode, hiding most crops and districts → up to 1,500 exact values are read from the engine;
* "pie chart of area by season" was drawn as an area chart; "X by Y" was overridden by the AI model;
* Hinglish *gehu* did not find गेहूँ, and unmatched Hinglish words were dropped silently → matched by sound, and listed as "not found, so not used";
* **Kruti Dev / DevLys in Large File mode** was not read at all → column names, values, filters and chart labels are read as Hindi (the file is not changed);
* Kruti Dev punctuation (`( ) / - , ?`) did not round-trip to the old font ("कपास (रुई)", "अरहर/तुअर") → fixed.

## Writing and editing in the table (30,000-row copies of the same file)
Typing by sound (`ajmer` → अजमेर), the Kruti-keys mode, Enter-moves-down, search with a Unicode word inside Kruti Dev cells (1,516 rows in all three writings),
sorting in Hindi letter order, paste, Ctrl+D / Ctrl+R fill and undo are checked by `tests/e2e/hindi_cells.e2e.js`.

## Limits (stated plainly)
* Large File mode (≥ ~246k rows) is read-only: ask questions there; filter and "Open in table" to edit a part.
* Kruti Dev and DevLys share one character map in the app.
* "jaipur" typed by sound gives जैपुर first; जयपुर is offered as the next suggestion.

Screenshots: `english-*`, `hindi-*`, `krutidev-*` (chat on the full file), `edit-*` (table editing and chat instructions on the 30k copies).
