# Week 13: The Handoff Lab

![Week 13: the lab comparing four zones side by side at midnight](../../../docs/images/project-w13.jpg)

Weeks 6 to 12 each answered a question I chose. Week 11 told a story with fixed settings, and
Week 12 fixed the colours and the zones. This week hands the controls to the reader. **The Handoff
Lab** is an open workbench: pick the question, the day, the hour, the method and the place, and
take the answer away as a link or a spreadsheet.

[Open it](https://maxgossselin.github.io/data-visualization-student-starter/?example=13)

## What the reader can do

| Freedom                     | How                                                                                                                                                                                                                                    |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Choose the question**     | A sentence to complete: "Colour each zone by _[who carries it / how many people are moving / Uber and Lyft's share of the cars / when the cars take over / what the weekend does]_ on a typical _[weekday / weekend day]_ at _[hour]_" |
| **Choose the moment**       | A clock that is also a chart: each bar is how many zones the cars carry that hour. Drag it, press play, or use ← and →                                                                                                                 |
| **Build any place**         | Click zones, drag an area, search by name, or start from a borough or the airports. The place is summed into one day (Week 10's aggregation)                                                                                           |
| **Read it two ways**        | "As one place": the summed day with the other kind of day overlaid as a dashed line. "Zone by zone": one line per zone, labelled at its end                                                                                            |
| **Get the answer in words** | A generated sentence ("Taken together on a typical weekday, these 4 zones hand over to the cars at 23:33...") and four tiles: the hour's share, how sure, weekends, the busiest hour                                                   |
| **Question the method**     | The catchment and the people-per-car setting from Week 8, behind "Method · change". The "How sure" tile shows the handoff's range across all six settings                                                                              |
| **Look anything up**        | A sortable, filterable table of every busy zone, with the map's current value and both handoffs                                                                                                                                        |
| **Take it away**            | Copy a link that restores the exact view. Download the table's rows, or the place's hourly counts, as CSV. Save the map as SVG                                                                                                         |

## UX decisions

- **The state lives in the URL.** Metric, day, hour, method, place and view are query parameters
  (`?example=13&m=share&h=0&z=79,161&v=compare`). A finding is shareable by copying the address,
  a reload loses nothing, and the README and Discord can link straight to a view.
- **Controls say what they don't do.** Each metric declares whether it uses the hour and the day.
  When it doesn't, the clock fades and says "this question covers the whole night", and the day
  toggle gives way to "(weekday against weekend)". Nothing silently does nothing.
- **Answer first, chart second.** The panel leads with a sentence and four numbers, then the
  chart that shows them. A reader who only wants "when does my neighbourhood hand over?" gets it
  without reading an axis.
- **Uncertainty sits next to the answer.** "How sure" is the handoff under all six method
  settings, so the reader sees whether the minute means anything before quoting it.
- **Two clocks, one hour.** Clicking the day chart sets the map's hour, and scrubbing the map's
  clock moves the chart's rule. Something spotted in one view can always be found in the other.
- **Exports name their method.** File names carry the catchment and occupancy
  (`nyc-handoff-zones_share_weekday_quarter-catchment_1.31-per-car.csv`), and so do the columns.
- **Keyboard and screen reader.** The clock is a real range input under the drawing. Search is
  an ARIA combobox. Table rows have labelled checkboxes and `aria-sort` headers. Keys: ← → step
  the hour, space plays, / jumps to search. Escape is left alone, because the app uses it for
  the sidebar.

## New colour scales

Two of the five questions needed new sequential ramps, and the obvious hues were taken: blue,
orange and green already mean the subway, taxis and for-hire cars.

- **People moving:** violet, `#aba6ff → #390194`, binned under 250 / 500 / 1,000 / 2,500+ an
  hour. The bins are fixed across hours, so scrubbing the clock shows the city's volume rising and
  falling rather than re-ranking every hour.
- **Uber and Lyft's share of the cars:** the for-hire green, `#44c690 → #02432c`.

Both were generated at the OKLCH lightness of the project's validated blue steps and pass
`validate_palette.js --ordinal` (light ends 2.18:1 and 2.16:1 on white). The other three questions
reuse Week 11's diverging scale, Week 8's handoff classes and Week 12's shift scale unchanged.

## Files

| File               | What it does                                                                    |
| ------------------ | ------------------------------------------------------------------------------- |
| `HandoffLab.tsx`   | The page: the question sentence, method, sharing, map, place panel and table    |
| `lab.ts`           | Zones read under the reader's settings, places, and the per-hour accessors      |
| `metrics.ts`       | The five questions: their legends, fills and text                               |
| `urlState.ts`      | Reads and writes every choice to the address bar                                |
| `LabMap.tsx`       | The map with its click and area tools, and the place outline                    |
| `TimeScrubber.tsx` | The clock as a bar chart, with play and keyboard control                        |
| `DayChart.tsx`     | The place's day as a stack, with the other day overlaid; clicking sets the hour |
| `CompareChart.tsx` | One line per zone, direct-labelled                                              |
| `ZoneSearch.tsx`   | The zone combobox                                                               |
| `LabTable.tsx`     | The sortable, filterable table and its export                                   |
| `csv.ts`           | CSV and file downloads                                                          |

It reuses the project's library: the data hook and assumptions (Week 8), aggregation and the area
brush (Week 10), the diverging scale (Week 11), and the zone renderer and hit test (Week 12).

## Known gaps

- **"Zone by zone" draws up to eight lines.** Past that it asks the reader to read the zones as
  one place.
- **The area brush replaces the place.** It doesn't add to it, so a place made of two separate
  areas has to be built with clicks or search.
- **Bus and Citi Bike are still missing**, as in every week before.

## Sources

- [MTA Subway Hourly Ridership](https://data.ny.gov/d/5wq4-mkjj),
  [NYC TLC Trip Record Data](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page),
  [TLC taxi zones](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip)
- Course examples and coding-style guide in
  [curran/constructing-visualizations](https://github.com/curran/constructing-visualizations/tree/main/src/examples)
