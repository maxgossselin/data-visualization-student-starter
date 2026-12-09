# Week 12: weekday vs weekend, crossfiltered

![Week 12: the map coloured by weekend shift, with weekday handoffs brushed to 21:00–23:00](../../../docs/images/week-12-crossfilter.jpg)

Week 11 told the weekday story. This week answers the next open question from the project
document (§10, item 3): **what does the weekend do to the handoff?**

## The finding

At weekends the cars take New York earlier, not later.

- Of the 133 busy zones that hand over on both kinds of day, **113 hand over earlier at
  weekends, 5 later, and 15 within a quarter hour**. The median shift is **48 minutes
  earlier**.
- **The Bronx shifts most** (median about 1.2 h earlier) and **Manhattan least** (about
  0.6 h). The borough order is the same on both kinds of day: the Bronx first, then Brooklyn, Queens and Manhattan (weekend medians 21:00, 22:01, 22:53 and 00:10).
- A handful of zones shift by many hours. At weekends the subway loses them at dawn and never
  gets them back, so their "last handoff of the day" is a morning time. That's what the
  definition says, so the page shows it rather than trimming it, and the table sorts them to
  the top.

Read under the Week 11 story's settings: the quarter-mile walk catchment, cars counted at the
measured 1.31 people per trip, and parkland left out.

## What's new: three linked views

| View                  | It filters                            | It shows                                                                                                   |
| --------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Weekday histogram** | Drag a time window, or Enter on a bar | Weekday handoff times of zones passing the _other_ filters                                                 |
| **Weekend histogram** | The same, for weekend handoffs        | Weekend handoff times of zones passing the other filters                                                   |
| **Map**               | Drag a rectangle (Week 10's brush)    | Every zone, coloured by weekday handoff, weekend handoff or the shift; zones failing the time windows fade |
| **Table**             | -                                     | The zones passing every filter, sortable; pointing at a row outlines its zone                              |

Each view is filtered by the others but never by itself, so you can always see what you're
choosing from. Brush weekdays to 21:00–23:00 and the weekend histogram slides left: those 51
zones hand over a median of 55 minutes earlier at weekends. Brush Manhattan on the map and the
weekday histogram jumps to after midnight.

## New learnings incorporated

From the course examples added since Week 10:

- **Crossfiltering (`023-crossfiltered-histograms`, `024-crossfiltering-records-table`).**
  One filter state for three filters. Each view reads `filterExcept(records, filters, itsOwnKey)`,
  and the table reads the records that pass everything.
- **Histogram brushing and background bars (`020`–`022`).** The histograms are binned with
  `d3-array`'s `bin` and drawn twice: every zone in grey behind, the filtered zones in blue in
  front. Both day types share one count scale, so their bars can be compared by height (small
  multiples, `021`).
- **Coordinated map and time histogram (`040`).** Choosing a time window recolours the map,
  and the histogram bars double as keyboard buttons, as in that example.
- **Accessibility (`051`).** Bars are focusable buttons with labels ("20 zones hand over
  between 22:00 and 22:30. Press Enter to filter to this half hour."). They get a CSS focus
  ring that survives D3 re-renders. Filter chips have their own remove buttons, and the table
  is the page's text view of every value, with `aria-sort` on its headers.
- **The course coding-style guide** (`docs/DATA_VISUALIZATION_CODING_STYLE.md`):
  - React owns structure and D3 renders marks. The map's zones and the histogram bars are now
    drawn by `renderZones` and `renderBars` with keyed `.join()`, where Weeks 8–11 mapped
    zones to JSX paths.
  - Loading data is `null`, not a `?? []` placeholder.
  - Named accessors (`handoffValue`, `shiftValue`), `filteredData` for subsets, and bin
    settings as constants.

Two things from Week 10 needed new answers here:

- **Hover with a live brush.** The map brush covers the map, so the zones never see the
  pointer. Instead, the pointer is inverted through the projection to State Plane feet and
  hit-tested against the zone polygons with planar ray casting. Hover now works without Week 10's
  "Brush / Point" mode toggle.
- **Clearing a brush from outside.** Each filter has an epoch that's bumped when a chip, a
  "Clear" link or "Clear all" removes it. The brush is keyed on it, so it remounts empty.

## Files

| File                     | What it does                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `HandoffCrossfilter.tsx` | The page: filter state, colour mode, chips, the three views and the tooltip        |
| `model.ts`               | Zone records (weekday and weekend readings, shift, centroid), filters, hit-testing |
| `HandoffHistogram.tsx`   | One day's histogram: background and filtered bars, axes, time brush, keyboard      |
| `renderBars.ts`          | D3 bars for a set of bins                                                          |
| `renderTimeBrush.ts`     | `brushX` in hours on the 04:00 day, snapped to the quarter hour                    |
| `bins.ts`                | Bin width, clock labels, the shared maximum count                                  |
| `ZoneMap.tsx`            | The map's structure, its region brush and pointer hit-testing                      |
| `renderZones.ts`         | D3 zones, keyed by zone id                                                         |
| `shiftScale.ts`          | Colour modes and the diverging weekend-shift scale (Week 11's validated steps)     |
| `ZoneTable.tsx`          | The sortable records table                                                         |

## Known gaps

- **Friday is excluded**, as it has been since Week 6: it has a weekday morning and a weekend
  night. Saturday and Sunday are averaged together.
- **The parks are excluded here and in Week 11, but not in Weeks 8 and 10.** The real fix is
  still the population-weighted catchment.
- **Brushing needs a pointer.** Keyboard users can choose any half-hour window with Enter, but
  not a wider one.

## Sources

- [MTA Subway Hourly Ridership](https://data.ny.gov/d/5wq4-mkjj),
  [NYC TLC Trip Record Data](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page),
  [TLC taxi zones](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip)
- Course examples `020`–`024`, `040` and `051`, and the coding-style guide, in
  [curran/constructing-visualizations](https://github.com/curran/constructing-visualizations/tree/main/src/examples)
