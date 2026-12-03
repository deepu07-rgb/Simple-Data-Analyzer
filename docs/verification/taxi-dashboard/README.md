# Dashboard built only by chatting — 3,475,226-row English file

Real data: NYC Yellow Taxi trip records, January 2025 (3,475,226 rows × 20 columns), opened in **Large File mode**.
Everything below was typed into the chat in plain English; no menu or button was used to build the dashboard.

| Screenshot | What was typed | Result |
|---|---|---|
| `01-make-a-dashboard.jpg` | `make a dashboard` | 4 headline numbers, 8 charts (trend per day, busiest hour, weekday, payment type, rows by payment type, rate code, cross chart, spread), a written line under each chart and a “What the data says” panel with data-quality warnings |
| `02-dashboard-for-tips.jpg` | `build me a dashboard for tips` | Same planner, main number switched to `tip_amount` |
| `03-click-filters-everything.jpg` | click the “Flex fare” bar | Every chart and headline number re-calculated for that payment type (540,149 rows) |
| `04-explain-the-dashboard.jpg` | `explain the dashboard` | Chat reads the findings back |

Other commands tried in the same session: `add the share of Cash as a headline number`, `add average tip amount as a headline number`,
`remove the headline number share of Cash`, `make chart 4 a pie`, `rename chart 1 to Daily fare revenue`, `make the last chart wider`,
`filter the dashboard to Cash`, `clear the dashboard filters`, `remove the last chart`, `call the dashboard NYC Yellow Taxi - January 2025`, `download the dashboard as PDF`.

## Checked against pandas (same CSV)

| On the dashboard | pandas |
|---|---|
| Rows 34,75,226 | 3,475,226 |
| Fare total peak hour 17:00 = 41.5 L, quietest 04:00 = 4 L | 4,146,185 / 398,378 |
| Fare by weekday: Thu 1 Cr, Sun 69.1 L | 10,481,525 / 6,914,611 |
| Credit card share of fare 74.2 %, Flex fare 13.3 % | 0.742 / 0.133 |
| Total tip 1 Cr, average tip 2.96 | 10,286,018 / 2.96 |
| Tip by weekday: Thu 18.6 L, Sun 11.4 L | 1,857,971 / 1,142,743 |
| Warning “fare_amount has negative values (lowest −900)” | min −900.0 |

## Limits

- The planner reads a 4,000-row sample to choose columns and charts; every number shown is calculated by the engine from all rows.
- Ingesting the 3.4M-row CSV takes about 2 minutes; each chart or dashboard command then takes 5–15 seconds.
- A chart type can only be changed within compatible kinds (bar / column / pie / donut / treemap / line); the app says so otherwise.
