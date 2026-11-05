# Week 10: brushing the handoff map

**Technique: brushing.** This copies Week 8's handoff map and adds a rectangular brush. Drag over the
map and every zone whose centre is inside the rectangle is summed into one day. That combined day is
read the same way a single zone was, and drawn in the linked chart beside the map.

## Why brushing, for this project

Week 8 ended with the Manhattan core unsettled. Whether a Midtown zone hands over at all depended on
which zone its subway stations were credited to: Midtown Center alone reads anywhere from 18:34 to
"never" across the six settings. That's a statement about the zone boundaries, not about Midtown.

Brushing is the right technique for that problem. Every catchment in the pipeline counts each rider
exactly once: a station's weights across zones sum to one. So moving riders between zones can't
change their total over a region that contains all of those zones. If you brush a whole
neighbourhood instead of reading one zone, the catchment choice largely stops mattering.

The panel measures this directly, holding occupancy at the slider's value so only the catchment
varies:

| Brush (weekday, 1.31 people per car trip)        | Busy zones inside, read alone                          | The same zones summed      |
| ------------------------------------------------ | ------------------------------------------------------ | -------------------------- |
| Midtown, 14 zones (the opening brush)            | 10 flip between hands over and never; rest span ~1.0 h | moves 39 min (01:48–02:27) |
| North Queens, 25 zones (Astoria–Jackson Heights) | 4 of 16 flip; the rest span a median of 39 min         | moves 2 min (23:00)        |

What's left after aggregating is the occupancy question. Midtown summed still changes from "subway
all day" at one person per car to 02:02 at 1.31. That is a units problem, and no amount of
aggregating can answer it.

## How it maps onto the course example

The brush follows [`018-brush-scatter-to-bars`](https://github.com/curran/constructing-visualizations/tree/main/src/examples/018-brush-scatter-to-bars)
closely. That example is "brush a region of one view, and re-aggregate the rows that feed another".
Here the scatter plot is the map and the species bars are the stacked 24-hour chart.

| Course example                                                       | Here                                                                                           |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Brush stored as a `DomainRect` in data space                         | `FeetRect` in NY State Plane feet, the coordinates the zone outlines are stored in             |
| Pixels inverted through `xScale` / `yScale`                          | Pixels inverted through the map projection (`geoIdentity().invert`)                            |
| Rectangle re-projected when scales change, without re-reporting it   | The same, when the projection changes on resize (`reprojecting` flag)                          |
| `rangeRef` so a drag doesn't re-run the effect mid-gesture           | Same                                                                                           |
| `useThrottledCallback`, 100 ms, leading and trailing edges           | Copied unchanged, with attribution                                                             |
| `createBrushPredicate`: a row is in if its point is in the rectangle | A zone is in if its **centroid** is in the rectangle                                           |
| Unselected marks fade; background bars hold the full dataset         | Zones outside the brush fade; the "Week 6 read" and "across all six" stats give the comparison |

Two things changed because a map isn't a scatter plot:

- **Zones are areas, not points.** The predicate tests each zone's centroid, so a brush that clips
  the corner of a big zone doesn't pull in all of its trips. The selection is therefore a set of
  whole zones, and the panel lists them by name.
- **The brush and the zones compete for the pointer.** In the example the overlay covers the plot
  and nothing underneath needs the mouse. Here the zones still have Week 8's hover tooltip and
  click-to-select. A **Brush an area / Point at zones** toggle decides which one gets the pointer.
  Outside brush mode, the rectangle is drawn as an inert outline so the selection stays visible.

There is one selection: either a clicked zone or a brushed set. Brushing replaces the clicked zone,
and clicking a zone (or choosing one from the menu, or from the "what moved" list) clears the brush.
When the brush is cleared programmatically, the d3-brush group is remounted with a new key so the
drawn rectangle disappears too. The example never needed this, because it only clears the brush
when the axes change, and that re-runs the overlay anyway.

## Files

| File                      | Status                       | What it does                                                                       |
| ------------------------- | ---------------------------- | ---------------------------------------------------------------------------------- |
| `HandoffBrushPlot.tsx`    | copied from Week 8, extended | Selection model, centroid predicate, area aggregation, pointer-mode controls       |
| `HandoffMap.tsx`          | copied from Week 8, extended | Projection lifted into its own memo so the brush can invert it; brushed zones fade |
| `BrushOverlay.tsx`        | new, after the example       | React-owned group that d3-brush draws into                                         |
| `renderBrushOverlay.ts`   | new, after the example       | `FeetRect`, projection-based invert and re-project, brush styling                  |
| `aggregate.ts`            | new                          | `sumHours` across zones; `spreadOf` for any set of hours under chosen settings     |
| `useThrottledCallback.ts` | copied from the example      | Unchanged                                                                          |

The data loader and the assumptions module are imported from Week 8 rather than copied, because
nothing in them changed.

One shared fix went into Week 6's `HandoffChart`, which Weeks 8 and 10 also use. When a handoff and
a handback fall within minutes of each other, their time labels used to print on top of each other.
The later label is now lifted a line. This first showed up on brushed areas, where the summed
subway share can sit right at a half.

## Known gaps

- **The brush settles only what is inside it.** A small brush settles less than a large one,
  because riders a walk circle moves across the brush's edge still leave or arrive.
- **The rectangle is axis-aligned in State Plane coordinates.** Manhattan's street grid is tilted
  about 29°, so a brush can't follow an avenue exactly. A lasso would fix that, but d3-brush
  doesn't have one.
- **No keyboard brushing.** The brush is pointer-only. The zone menu covers single-zone lookup by
  keyboard, but there's no keyboard way to select an area yet.
- **No hover tooltips in brush mode.** The overlay takes the pointer, as in the course example.

## Sources

- Course example: [curran/constructing-visualizations, `018-brush-scatter-to-bars`](https://github.com/curran/constructing-visualizations/tree/main/src/examples/018-brush-scatter-to-bars)
- [d3-brush](https://d3js.org/d3-brush) and [d3-geo](https://d3js.org/d3-geo)
- Data as in Week 8: [MTA hourly subway ridership](https://data.ny.gov/d/5wq4-mkjj),
  [NYC TLC trip records](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page), and the
  [TLC taxi zones](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip)
