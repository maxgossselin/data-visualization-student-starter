# Week 6: project V1, the handoff

The first rough version of the final project's core thread: **when does the subway stop
carrying a neighbourhood, and the taxi and for-hire fleets take over?**

`src/assignments/week-06` draws one taxi zone's 24-hour composition as a 100% stacked
area, with the subway against the baseline so the hour its band crosses the half line is
the handoff itself. The grid below orders the busiest zones that hand over by when they
do it, and doubles as the picker.

### The data

`scripts/build-rhythm-cube.sh` builds `public/data/nyc-rhythm/` from the live sources:

| Source                                                                               | What it contributes                                     |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| [MTA hourly subway ridership](https://data.ny.gov/d/5wq4-mkjj)                       | Turnstile entries per station complex per hour          |
| [NYC TLC trip records](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page) | Yellow, green, and high-volume for-hire pickups by zone |
| [TLC taxi zone shapefile](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip) | The 263 polygons everything is joined onto              |

It reads about 25 million trip records and a month of hourly ridership and writes
**365 KB** — 12,624 rows of `(zone, day type, hour)` with a count per mode. The browser
never sees anything bigger, which is the architecture the project document committed to.
Subway coordinates are put into zones with a real point-in-polygon join rather than a
hand-written crosswalk; all 428 complexes land in exactly one zone, and 153 of the 263
zones contain at least one.

Run it with `scripts/build-rhythm-cube.sh 2025-06` (requires `duckdb`). Raw downloads
are cached in a gitignored `.cache/`, so a second run only redoes the join.

### What the V1 found

- **The handoff is real, and it sorts neighbourhoods.** Of the 173 zones with at least
  2,000 trips on a typical weekday, 111 hand over at some point in the night. Residential
  outer-borough zones go first, mostly between 21:00 and midnight; the Manhattan core
  holds much later — Times Square until 02:24.
- **The busiest zones mostly never hand over at all.** 38 zones keep the subway above
  half in every hour of the day. They are the big interchanges, and they are exactly the
  zones a volume-ranked list puts first, which is why the grid shows the busiest zones
  _that hand over_ and reports the rest as a count.
- **Weekends loosen the subway's grip.** 127 zones hand over instead of 111, and only 16
  hold all day instead of 38. The morning handback slides later — East Village returns to
  the subway at 04:59 on a weekday and 05:55 on a weekend.

### What it does not yet say

- **People are being compared with vehicles.** The subway number is turnstile entries;
  the taxi and for-hire numbers are trips, each carrying one or more riders. The half
  line is therefore not a headcount, and the handoff times are sound relative to each
  other but not as absolutes. This is stated on the chart, not in a footnote.
- **Zone geometry is doing some of the work.** Midtown Center is the single
  highest-volume taxi zone in the city but holds only one small station complex, because
  the big ones sit over its borders in the Garment District and Midtown East — so it
  reads as handing over at 18:55 for reasons that are cartographic rather than
  behavioural. The project document predicted this failure; the V1 confirms it and shows
  each zone's complex count so a reader can spot it.
- **Two modes are missing.** Bus and Citi Bike are deferred, not forgotten: a line or
  band chart puts every series beside every other one, and the validated palette holds
  three slots to that standard. A fourth hue would put two confusable colours on the axes
  the chart exists to read a crossing off.
