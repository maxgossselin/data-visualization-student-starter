# The Handoff

**When New York's subway hands the city to taxis and Ubers, one neighbourhood at a time.**

![New York at midnight. Each taxi zone is coloured by who carries more people: blue for the subway, orange for taxis and for-hire cars. Most of the Bronx, Brooklyn and Queens are orange; the Manhattan core is still blue.](docs/images/the-handoff-primary.jpg)

_At midnight on a typical weekday, cars carry 111 of New York's 170 busy taxi zones. Of the 59
the subway still holds, 39 are in Manhattan._

|                           |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Read the story**        | [The Handoff, a scroll-driven data story](https://maxgossselin.github.io/data-visualization-student-starter/?example=11&hideSidebar)                                                                                                                                                                                                                                                                                                                                                                                               |
| **Ask your own question** | [The Handoff Lab, an open explorer](https://maxgossselin.github.io/data-visualization-student-starter/?example=13&hideSidebar)                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Explore the weekend**   | [Weekday vs weekend, crossfiltered](https://maxgossselin.github.io/data-visualization-student-starter/?example=12)                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Every prototype**       | [Week 6](https://maxgossselin.github.io/data-visualization-student-starter/?example=6) → [8](https://maxgossselin.github.io/data-visualization-student-starter/?example=8) → [10](https://maxgossselin.github.io/data-visualization-student-starter/?example=10) → [11](https://maxgossselin.github.io/data-visualization-student-starter/?example=11) → [12](https://maxgossselin.github.io/data-visualization-student-starter/?example=12) → [13](https://maxgossselin.github.io/data-visualization-student-starter/?example=13) |
| **Code**                  | [github.com/maxgossselin/data-visualization-student-starter](https://github.com/maxgossselin/data-visualization-student-starter)                                                                                                                                                                                                                                                                                                                                                                                                   |

Max Gosselin · final project for
[Constructing Visualizations](https://github.com/curran/constructing-visualizations), fall 2026

---

## In short

- **Every night, the subway hands New York's neighbourhoods to cars. It doesn't do it all at
  once: it goes one neighbourhood after another, in an order you can map.** On a typical weekday, 142
  of 170 busy taxi zones hand over at some point. The Bronx goes first (median 22:05), then
  Brooklyn (22:40) and Queens (22:56). Manhattan holds out until after midnight (00:35).
- **At weekends the cars take over earlier.** 113 of the 133 zones that hand over on both kinds of
  day do it sooner at weekends, by a median of 48 minutes. The Bronx moves most and Manhattan least,
  and the borough order doesn't change.
- **It landed as three pieces:** a scroll story that makes the argument, a crossfilter for the
  weekend, and a lab where readers ask their own questions and take the numbers away.
- **The hard part was being honest about the method.** Two hidden assumptions decided most of the
  answer: which zone a subway rider "belongs" to, and how many people a car trip carries. The
  project became as much about exposing those assumptions as about the map.

## 1. The question

New York publishes hourly, open data for nearly every way of getting around the city: the subway,
yellow and green cabs, and the Uber and Lyft fleet. Each one usually gets visualized on its own. The subway gets a ridership-recovery
chart, the taxis get a pickup heatmap. I wanted to put them on **one 24-hour clock, in one
geographic unit,** and ask a question you can only ask once they're together:

> When one system stops carrying the city, which one picks it up, and when?

My guess was that there's a crossover hour in every neighbourhood when the dominant mode changes
hands. I expected that hour to be different in Bushwick than in Midtown, and that the difference
would say something about what each place is _for_.

I knew going in that NYC taxi data is probably the most-visualized open dataset there is. Todd
Schneider's
[analysis of 1.1 billion trips](https://toddwschneider.com/posts/analyzing-1-1-billion-nyc-taxi-and-uber-trips-with-a-vengeance/)
is the standard. So the rule I set myself was: no pickup heatmaps. The multi-modal handoff is the
reason this project exists. The form I had in mind came from Nathan Yau's
[A Day in the Life of Americans](https://flowingdata.com/2015/12/15/a-day-in-the-life-of-americans/):
a daily cycle you _watch_ rather than read.

My first two sketches were on paper. One is a street grid with stations as circles sized by how
many people they carry. The other gives the Bronx, Manhattan and Queens a column each, with
one box per hour up a time axis, marked by which mode (bike, car or subway) carries that
hour. That second sketch is the borough-by-hour comparison the project ended up making. The full
exploration, including questions I later dropped (rain, congestion pricing, the post-2020
commute), is in [`docs/FINAL_PROJECT_EXPLORATION_1.md`](docs/FINAL_PROJECT_EXPLORATION_1.md).

<p>
  <img src="docs/images/rhythm-sketch-1.jpg" alt="Paper sketch: a street grid with stations drawn as circles" width="49%" />
  <img src="docs/images/rhythm-sketch-2.jpg" alt="Paper sketch: Bronx, Manhattan and Queens columns of boxes up a time axis, each marked bike, car or subway" width="49%" />
</p>

## 2. The data

| Source                                                                               | What it contributes                                      |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| [MTA hourly subway ridership](https://data.ny.gov/d/5wq4-mkjj)                       | Turnstile entries per station complex per hour           |
| [NYC TLC trip records](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page) | Yellow-cab, green-cab and Uber/Lyft pickups by taxi zone |
| [TLC taxi zones](https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip)          | The 263 polygons everything is joined onto               |

All of it is for **June 2025**. A DuckDB pipeline,
[`scripts/build-rhythm-cube.sh`](scripts/build-rhythm-cube.sh), reads the sources directly from
the web. That's about 25 million trip records and a month of hourly ridership. It joins every
subway station to the taxi zones spatially and writes a small cube: one row per
`(zone, weekday or weekend, hour)` with a count for each mode. The browser never loads more than
about 700 KB, so every interaction is a filter over data already in memory.

**The handoff, defined.** For each zone and hour I compute the subway's share of the people
moving. Because the three shares add up to one, "the subway carries more than all the cars
together" is the same as "the subway's share is above a half". The **handoff** is the last time
in the day that share drops to half or below. The day runs from 04:00 to 04:00, so the seam falls
in the quiet pre-dawn trough and not across the night, which is where the story is. Zones count
as "busy" if they average at least 2,000 trips on a weekday. Fridays are left out, because a
Friday is a weekday morning followed by a weekend night.

## 3. The journey

### V1 (Week 6): one neighbourhood's day

![Week 6 prototype: a 100% stacked area chart of East Village's day, with subway, taxi and for-hire bands, and small multiples of other zones below](docs/images/project-w06.jpg)

The first prototype drew a single zone's 24 hours as a 100% stacked area. The subway sits on the
baseline, so the point where its band crosses the dashed half line _is_ the handoff, labelled
on the chart. Below it, small multiples show the busiest zones that hand over, ordered by when
they do. They also work as the zone picker.

Two choices from this version lasted to the end:

- **Stacked bands, not lines.** The subway carries 85–95% of a residential zone's morning, which
  pins two separate lines to the floor. Stacked, every mode keeps a visible band.
- **The day starts at 04:00.** If the day starts at midnight, the handoff is split in half.

V1 confirmed the basic idea: Times Square holds the subway until 02:24, while outer-borough zones
hand over between 21:00 and midnight. It also turned up two flaws that the rest of the project had
to deal with:

1. **People were being compared with vehicles.** Subway counts are people through a turnstile.
   Taxi counts are trips, and a trip can carry more than one person.
2. **The zone boundaries were doing the work.** Midtown Center is the busiest taxi zone in the
   city, but its big stations sit just over its borders, so it seemed to hand over at 18:55. That
   was a mapping artifact, not anything people did.

### V2 (Week 8): the map, and the two assumptions

![Week 8 prototype: a choropleth of handoff hour for every taxi zone, with controls for day type, subway catchment and people per car trip, linked to Midtown Center's day chart](docs/images/project-w08.jpg)

Before drawing a map I had to deal with both flaws, because a choropleth would have shown the
Midtown artifact as if it were real geography. I turned both into **settings the reader can
change**:

- **Catchment.** Each station's riders are spread over a quarter- or half-mile walk circle,
  in proportion to how much of the circle each zone covers. Every rider is still counted exactly
  once. Week 6's "the zone the station is in" rule stays as the third option.
- **Occupancy.** Car trips are converted to people. The default is **1.31**, the measured average
  number of passengers on a June 2025 yellow-cab trip.

This moved Midtown Center's handoff from 18:55 to 00:39. It also showed that the catchment was the
bigger flaw. Occupancy shifted every handoff about 40 minutes earlier but hardly changed their
order (rank correlation 0.97). The catchment reordered them substantially (0.62).

The most useful lesson came from the "what moved" list and the stability toggle. **Whether a zone
hands over is robust, but the exact minute is not.** Across the six combinations of settings, a
zone's handoff time varies by a median of 1.7 hours. From here on, the project reports kinds of
zone, medians and ranges, and not single minutes.

### Brushing (Week 10): read neighbourhoods, not zones

![Week 10 prototype: the same map with a rectangle brushed over Midtown; the linked chart shows the 14 zones summed into one day](docs/images/project-w10.jpg)

The Manhattan core still couldn't be read zone by zone. So I added a **brush**. Drag a rectangle
and every zone inside it is summed into one day. Because each catchment counts every rider exactly
once, summing a whole neighbourhood mostly cancels out the catchment choice. Read alone, 10 of
Midtown's 14 zones flip between "hands over" and "never" depending on the catchment. Summed, the
area's handoff moves by only **39 minutes**, at about 02:02.

### V3 (Week 11): The Handoff, as a story

![Week 11: the title of the scroll story, "The Handoff", with its opening card and East Village's day chart](docs/images/project-w11-hero.jpg)

Every prototype so far opened on a control panel. They were tools for _me_. For Week 11 I
treated the project as a portfolio piece and turned the prototypes into a **scroll-driven story**
that makes one argument in six steps:

1. **Day.** One neighbourhood, the East Village, handing over at 23:16 and taking it back at
   05:23.
2. **Morning.** The whole city at 08:00: the subway carries 153 of 170 busy zones.
3. **Night.** The same map, but now **the scroll position is the clock**, from 18:00 to 03:00.
   You can watch the orange spread, then stop or scroll back. This is the "cycle you watch" from
   my original sketch, with the reader in control.
4. **Handoff.** The handoff-hour map, with borough medians.
5. **Midtown.** The map zooms in to Midtown and draws Week 10's brush on it. The step explains
   why that part of the map is less certain than it looks.
6. **Explore.** The map is handed to the reader, with an hour slider and tooltips.

<p>
  <img src="docs/images/project-w11-morning.jpg" alt="Story step: New York at 08:00, almost every zone blue" width="49%" />
  <img src="docs/images/project-w11-night.jpg" alt="Story step: New York at midnight, the outer boroughs orange and Manhattan blue" width="49%" />
</p>
<p>
  <img src="docs/images/project-w11-handoff.jpg" alt="Story step: the handoff-hour map with borough medians" width="49%" />
  <img src="docs/images/project-w11-midtown.jpg" alt="Story step: the map zoomed to Midtown with the brushed area outlined" width="49%" />
</p>

What I learned building it:

- **The prose has to be generated, not written.** Every number in the story is a template filled
  from the data when the page loads, so rebuilding the data can't leave a sentence that no longer
  matches its map. Two sentences I'd drafted explained _why_ things happen. The data doesn't
  support that, so I cut them.
- **Polishing finds bugs in the method.** Writing the 03:00 card showed that the subway's "last
  strongholds" were Central Park, Prospect Park and Flushing Meadows. The walk circles credit
  parks with riders from the stations around their edges. The story leaves those three out and
  says so.
- **A diverging scale for a question that turns on a half.** Blue for the subway, orange for cars
  (orange has meant "the cars" since Week 6), and grey for "about even". Zones too quiet to read
  get a hatch pattern, because grey was already taken. Both colour ramps were checked with a
  palette validator.
- **It has to work on a phone.** On narrow screens the map pins to the top of the screen and the
  step that's showing switches lower down, so the text card you're reading never covers the map.

### V4 (Week 12): what does the weekend do?

![Week 12: the map coloured by weekend shift, mostly orange (earlier), next to weekday and weekend histograms of handoff times](docs/images/project-w12.jpg)

The story covers weekdays. The obvious next question was the weekend. I built it as a
**crossfilter** with three linked views:

- Two histograms of handoff times, one for weekdays and one for weekends. Drag across either to
  pick a time window.
- The map. Drag across it to pick an area, and colour it by weekday handoff, weekend handoff, or
  the shift between them.
- A sortable table of the zones that pass every filter. Pointing at a row outlines its zone on
  the map.

Each view is filtered by the others but never by itself, so you always see what you're choosing
from. Brush weekday handoffs to 21:00–23:00 and the weekend histogram slides left: those 51 zones
hand over a median of 55 minutes earlier at weekends.

**The finding:** at weekends the cars take New York _earlier_. 113 of 133 zones hand over sooner,
by a median of 48 minutes. The Bronx shifts most (about 1.2 hours) and Manhattan least (about
0.6 hours).

Building it also showed a weakness in my own definition. A few zones lose the subway at dawn on
weekends and never get it back, so their "last handoff of the day" is a morning time and their
shift is many hours long. The page shows them rather than hiding them. The fix, counting only
handoffs inside a night window, is the second item under [What's next](#7-whats-next).

### V5 (Week 13): the Handoff Lab

![Week 13: the Handoff Lab, comparing four zones side by side at midnight](docs/images/project-w13.jpg)

Every version so far answered a question I had picked. The last one hands the controls to the
reader. The lab opens with a sentence to complete: "Colour each zone by _[who carries it]_ on
a typical _[weekday]_ at _[00:00]_". There are five questions to choose from, including two new
ones: how many people are moving, and Uber and Lyft's share of the cars. From there the reader
can:

- **scrub or play the clock**, which is itself a bar chart of how many zones the cars carry
  each hour;
- **build any place** by clicking zones, dragging an area, searching, or starting from a
  borough or the airports, and read it as one place or zone by zone;
- **change the method** (catchment and people per car) and see how sure the answer is across
  all six settings;
- **take the answer away**: every choice lives in the URL, so "Copy a link" reproduces the view
  exactly, and the table, the place's hourly counts and the map download as CSV or SVG.

The panel answers in words before it shows a chart: "Taken together on a typical weekday, these
4 zones hand over to the cars at 23:33, and the subway takes them back at 04:09."

## 4. Where it landed

Five versions in, the project is three pieces that share one dataset, one definition and one
colour language. Each answers a different kind of reader:

| If you want to…                                  | Open                                                                                                         |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| be walked through what happens, step by step     | [The story](https://maxgossselin.github.io/data-visualization-student-starter/?example=11&hideSidebar)       |
| see what the weekend changes                     | [The crossfilter](https://maxgossselin.github.io/data-visualization-student-starter/?example=12&hideSidebar) |
| check your own neighbourhood, or test my numbers | [The lab](https://maxgossselin.github.io/data-visualization-student-starter/?example=13&hideSidebar)         |

The story ends by handing the reader over to the lab, and the lab links back to the story. The
biggest change between V1 and V5 isn't visual. V1 gave one answer per zone, to the minute. V5
gives a range, says which method settings produced it, and lets the reader change them.

## 5. What I'd defend

- **Show the assumptions, not just the answer.** The two settings that decide most of the result
  are on the page, and the page reports what holds up under all of them.
- **Ranges and orderings, not minutes.** "The Bronx before Manhattan" holds under every setting.
  "Midtown Center at 00:39" doesn't.
- **The limits go on the chart.** "What this does not say" sits under the chart and not in a
  footnote, from V1 onwards.
- **Accessibility is part of polish.** Histogram bars and legend chips are keyboard buttons with
  labels, the lab's clock is a real range input, and its zone search is a proper combobox. Every
  page has a table version of its values, and every colour ramp was checked with a palette
  validator.

## 6. What it can't tell you

- **Only fares are counted.** Walking, cycling, private cars and buses aren't in the data, so
  "carries" means carries _among these modes_.
- **The subway counts people entering, not leaving.** A neighbourhood people ride the train home
  _to_ looks quieter than it is.
- **Uber and Lyft don't publish passenger counts**, so they borrow the yellow cab's 1.31.
- **One month.** Everything is June 2025.

## 7. What's next

1. **A better catchment.** Walk along the street network, weight by where people live, and leave
   out parkland. This would replace the even walk circles and the hand-picked park exclusion.
2. **A night-window handoff definition**, compared against the current one.
3. **Bus and Citi Bike.** The story format makes room for them: each mode can get its own step
   instead of competing for a fourth colour on one chart.
4. **One page.** Merge the story, the crossfilter and the lab into a single piece, so the story
   ends with its place already loaded in the lab.

---

## Running it

```bash
npm install
npm run dev          # http://localhost:5173
scripts/build-rhythm-cube.sh 2025-06   # optional: rebuild the data (needs duckdb)
```

Built with React, TypeScript, Vite, Tailwind and modular D3 (`d3-array`, `d3-scale`, `d3-shape`,
`d3-geo`, `d3-brush` and others). React owns the page structure and D3 draws the marks, following
the course's coding-style guide. Every push to `main` deploys to GitHub Pages.

| Project entry                                                           | What it is                                                                          | Writeup                                     |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------- |
| [`week-06`](src/assignments/week-06)                                    | V1: one zone's day                                                                  | [README](src/assignments/week-06/README.md) |
| [`week-08`](src/assignments/week-08)                                    | V2: the handoff map and its two assumptions                                         | [README](src/assignments/week-08/README.md) |
| [`week-10`](src/assignments/week-10)                                    | Brushing: sum any area of zones                                                     | [README](src/assignments/week-10/README.md) |
| [`week-11`](src/assignments/week-11)                                    | V3: the scroll story                                                                | [README](src/assignments/week-11/README.md) |
| [`week-12`](src/assignments/week-12)                                    | V4: weekday vs weekend, crossfiltered                                               | [README](src/assignments/week-12/README.md) |
| [`week-13`](src/assignments/week-13)                                    | V5: the Handoff Lab, an open explorer                                               | [README](src/assignments/week-13/README.md) |
| [`FINAL_PROJECT_EXPLORATION_1.md`](docs/FINAL_PROJECT_EXPLORATION_1.md) | The design log: questions, task analysis, validation, and what each version settled |                                             |

## Other course work in this repo

| Entry                             | What it is                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| [Week 1](src/assignments/week-01) | Six points redrawn as a constellation                                                               |
| [Week 2](src/assignments/week-02) | Loading and summarising a real dataset in the browser ([README](src/assignments/week-02/README.md)) |
| [Week 3](src/assignments/week-03) | Bubble scatter of age against family size                                                           |
| [Week 4](src/assignments/week-04) | The Week 3 chart rebuilt for legibility ([README](src/assignments/week-04/README.md))               |
| [Week 5](src/assignments/week-05) | An interactive colour legend ([README](src/assignments/week-05/README.md))                          |
| [Week 7](src/assignments/week-07) | A recreation of Ferdio's sorted stream graph ([README](src/assignments/week-07/README.md))          |
| [VizHub](src/assignments/vizhub)  | A strip plot ported from VizHub ([README](src/assignments/vizhub/README.md))                        |

## Credits

- Data: [MTA](https://data.ny.gov/d/5wq4-mkjj) and the
  [NYC Taxi & Limousine Commission](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page).
- Course examples and coding-style guide:
  [curran/constructing-visualizations](https://github.com/curran/constructing-visualizations).
- Inspiration: Todd Schneider, Nathan Yau / FlowingData, The Pudding.
