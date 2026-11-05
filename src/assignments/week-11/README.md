# Week 11: The Handoff, as a story

Weeks 6, 8 and 10 built three prototypes of the final project: a chart of one zone's day, a map
of every zone's handoff, and a brushable explorer. Each one is a tool, and each one opens on a
control panel. This week turns them into a piece someone can **read**: a scroll-driven story
that makes one argument in six steps, then hands the reader the map.

It's the first entry built as a portfolio piece rather than an assignment page. It has an
editorial hero, a single typographic voice, a methods section, and it works on a phone.

## What the reader sees

| Step    | Graphic                                                   | The claim                                                                                                                                                                       |
| ------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Day     | Week 6's stacked chart for the East Village               | One neighbourhood has a handoff: 23:16, taken back at 05:23                                                                                                                     |
| Morning | The city at 08:00, coloured by who carries it             | The subway carries 153 of 170 busy zones                                                                                                                                        |
| Night   | **The same map, its clock driven by the scroll**          | 21:00 → 35 zones handed over (14 of the 18 new ones outside Manhattan); midnight → 111, with 39 of the 59 holdouts in Manhattan; 02:28 → 24 already taken back, 15 never let go |
| Handoff | Week 8's handoff-hour map                                 | Borough medians: Bronx 22:05, Brooklyn 22:40, Queens 22:56, Manhattan 00:35                                                                                                     |
| Midtown | **The map zooms to Midtown**, Week 10's brush drawn on it | Midtown Center alone: 18:34 to 01:14, or never. The 14 zones together: within 39 minutes, at 02:02                                                                              |
| Explore | The map with an hour slider and tooltips                  | Yours to read, with a link to the full explorer                                                                                                                                 |

Every number above is computed from the data when the page loads. The prose is a set of templates
over `story.ts`, so a rebuild of the cube can't leave a sentence describing a map that no longer
matches it.

## New techniques

- **Scrollytelling.** An IntersectionObserver with its root margin collapsed to a single trigger
  line (the Scrollama convention) picks the active step. The graphic is a sticky panel that
  restyles in place, so moving between steps recolours the same map rather than swapping
  pictures.
- **Scroll-driven animation.** The night is one tall step, and how far through it the reader has
  scrolled _is_ the map's clock, from 18:00 to 03:00. This is §4's "cycle you watch rather than
  read", but the reader drives it and can stop or reverse it. Shares are interpolated between
  hours so the map changes smoothly as you scroll.
- **Animated zoom on a planar map.** The zones are in State Plane feet and drawn with
  `geoIdentity`, so zooming is one CSS-tweenable `translate` and `scale` on the group.
  `vector-effect: non-scaling-stroke` keeps borders as hairlines, and labels counter-scale their
  type.
- **A diverging scale.** "Who carries this zone right now" turns on a half, so it diverges: blue
  for the subway, orange for cars, the palette's neutral grey for "about even" (45–55%). Orange
  rather than the reference pair's red, because orange has meant "the cars" since Week 6. The
  orange steps were generated at the taxi hue to the blue steps' OKLCH lightness (0.764 / 0.575
  / 0.433), and both arms pass `validate_palette.js --ordinal`.
- **Texture for "no reading".** The grey is spent on "about even", so zones too quiet to read
  get a hatch instead.
- **Responsive trigger line.** On wide screens the text sits beside the graphic and a step takes
  over at the middle of the screen. On phones the graphic pins to the top 58% and the trigger
  drops to 78%, so the card you are reading sits below the map rather than over it.

## A finding that came out of polishing: the parks

Writing the 03:00 card turned up a problem the prototypes had hidden. The last zones the subway
"held" were Central Park, Prospect Park, and Flushing Meadows–Corona Park. The quarter-mile walk
circle credits those zones with riders from the stations on their edges: Central Park contains
four station complexes by the zone file's boundaries. But almost nobody starts a trip inside a
park at 3am, so the parks read as the subway's last strongholds because of how the catchment
works, not because of anything about the city.

The story leaves those three zones out and says so. **Weeks 8 and 10 still count them.** The
proper fix belongs in the pipeline: apportion each walk circle over where people actually are
(land use, or population) instead of over area. That's the next piece of catchment work, after
the street-network walkshed §9 already called for.

Two other things the polishing pass changed:

- **The end of the night is two things, not one.** At 02:30 the zones the subway carries
  include some that never let go (Garment District, Penn Station, Times Square, TriBeCa,
  Jamaica) and some it is already taking back for the morning. The last card counts them
  separately.
- **Every causal sentence was cut.** Earlier drafts explained why the outer boroughs go first
  and why the subway returns before dawn. The data shows _that_ these things happen, not why,
  so the text now states only what's measured.

## Files

| File                | What it does                                                                      |
| ------------------- | --------------------------------------------------------------------------------- |
| `HandoffStory.tsx`  | The page: hero, steps, sticky graphic, explore controls, methods and limits       |
| `story.ts`          | Every number the prose uses; story settings; park exclusion; interpolated shares  |
| `StoryMap.tsx`      | One map for every step: fills, emphasis, marked region, zoom, labels, hover       |
| `shareScale.ts`     | The diverging bins and the hatch pattern                                          |
| `useScroll.ts`      | `useActiveStep`, `useScrollProgress`, `useMediaQuery`                             |
| `useElementSize.ts` | A callback-ref resize hook, for a panel that only exists once the data has loaded |

Reused unchanged: Week 6's `HandoffChart` and `cube.ts`, Week 8's data loader and assumptions,
and Week 10's `sumHours` / `spreadOf` and its `FeetRect` projection helpers.

## Known gaps

- **Weekdays only.** The story reads Monday–Thursday; the explorer has weekends.
- **The night's interpolation.** Between whole hours, the map shows a reading of the line between
  two measurements, not a measurement. The methods section says to read times to the quarter
  hour.
- **Keyboard.** The story reads by keyboard scrolling, and the hour slider is a native range
  input, but zone tooltips are pointer-only. A table view of every zone is still missing.
- **No dark mode.** The rest of the course site is light-only, and so is this.

## Sources

- [MTA Subway Hourly Ridership](https://data.ny.gov/d/5wq4-mkjj),
  [NYC TLC Trip Record Data](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page),
  [TLC taxi zones](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip)
- Scroll pattern after [Scrollama](https://github.com/russellsamora/scrollama) and
  [The Pudding](https://pudding.cool), as §4 of the project document planned
