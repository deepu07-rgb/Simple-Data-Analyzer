# Different kinds of dashboards, all by chat — NYC Yellow Taxi, 3,475,226 rows (Large File mode)

| Kind | What was typed | Result |
|---|---|---|
| Your own list | `make a dashboard with total fare by payment type, average tip by weekday, number of trips per day, trips by hour and average trip distance by vendor` | 5 charts, titled as asked |
| Mixed chart types | `make a dashboard with top 10 pickup locations by number of trips, a scatter plot of trip distance and fare amount, a heatmap of number of trips by weekday for each payment type and average fare by hour for each payment type` | top-10 bar, scatter with trend line, heat map, grouped hour chart |
| Focus on one segment | `build me a dashboard for cash trips` | analyst plan filtered to payment_type = Cash |
| Focus on one measure | `build me a dashboard for tips` | analyst plan with tip_amount as the main number |
| Edit by talking | `make chart 2 a pie`, `explain the dashboard` | chart type changed, findings read back |

Things found by this test and fixed: "total fare" picked `total_amount`; "trips" chose `trip_distance` as the main number;
"… by payment type and weekday" was split into two charts; "pickup / dropoff location" did not find `PULocationID` / `DOLocationID`
(numeric `…ID` columns with repeating values are now groups, not amounts); "scatter plot" was not recognised; "add this to the dashboard"
after a forecast or key-driver answer pinned an older chart (it now says that answer is not a chart); a "make a dashboard with …" sentence
containing "heatmap" or "pie chart" was mistaken for a chart edit. "make a dashboard with …" now starts a new dashboard; "add … to the dashboard" adds.

Limits: forecasts, key-driver lists and unusual-value lists open their own tools and cannot be pinned as charts. A scatter of trip distance
against fare shows r ≈ 0 on this file because a few trips carry absurd distances; the app says so instead of hiding it.
