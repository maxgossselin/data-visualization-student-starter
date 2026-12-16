import { useMemo, useRef, useState, type ReactNode } from 'react';
import { geoPath } from 'd3-geo';
import { prefersReducedMotion } from '../week-05/prefersReducedMotion';
import { findCrossovers, formatHour } from '../week-06/cube';
import { HandoffChart } from '../week-06/HandoffChart';
import { MODE_SERIES } from '../week-06/modes';
import { MAP_CLASS_BY_KEY, MAP_CLASSES, readZone } from '../week-08/assumptions';
import { useHandoffMapData } from '../week-08/useHandoffMapData';
import { sumHours } from '../week-10/aggregate';
import type { FeetRect } from '../week-10/renderBrushOverlay';
import { QUIET_FILL, SHARE_BINS, SHARE_TICKS, shareFill } from './shareScale';
import { StoryMap } from './StoryMap';
import {
  boroughMedians,
  buildStoryZones,
  clockToOffset,
  countAt,
  formatClock,
  handbackOffset,
  midtownComparison,
  shareAt,
  STORY_DAY,
  storyAssumptions,
} from './story';
import { useElementSize } from './useElementSize';
import { useActiveStep, useMediaQuery, useScrollProgress } from './useScroll';

const EAST_VILLAGE = 79;
const MIDTOWN_CENTER = 161;
// Week 10's opening brush: Midtown and the zones around it.
const MIDTOWN_AREA = [161, 162, 163, 164, 230, 100, 186, 170, 233, 229, 48, 234, 90, 137];
const REGION_PADDING_FT = 400;
// How much of the city around Midtown stays in frame when the map zooms to it.
const FOCUS_PADDING_FT = 9000;

// The night section's clock: scrolling through it runs the map from 18:00 to 03:00.
const NIGHT_START = 18;
const NIGHT_END = 27;
// Where each night card sits in the section, as a fraction of its height. A card is
// read when it crosses the middle of the screen, which is when the clock reads
// NIGHT_START + fraction * 9 - so each card's numbers are the clock's at that moment.
const NIGHT_CARDS = [1 / 3, 2 / 3, 0.94];
const MORNING = 8;

const NO_LABELS: { zoneId: number; text: string }[] = [];

type Step = 'day' | 'morning' | 'night' | 'handoff' | 'midtown' | 'explore';

const offsetToClock = (offset: number) => offset + 4;
const clockText = (offset: number | null) =>
  offset === null ? '-' : formatHour(offsetToClock(offset) % 24);

const SOURCES = [
  { label: 'MTA Subway Hourly Ridership', href: 'https://data.ny.gov/d/5wq4-mkjj' },
  {
    label: 'NYC TLC Trip Record Data',
    href: 'https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page',
  },
  { label: 'TLC taxi zones', href: 'https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip' },
];

function StepCard({ step, children }: { step?: Step; children: ReactNode }) {
  return (
    <div
      data-step={step}
      className="relative z-10 rounded-lg border border-gray-200 bg-white/95 p-5 text-[15px] leading-relaxed text-gray-700 shadow-sm backdrop-blur-sm lg:bg-white lg:shadow-none"
    >
      {children}
    </div>
  );
}

function Num({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-gray-900 tabular-nums">{children}</strong>;
}

export function HandoffStory() {
  const { data, error } = useHandoffMapData();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const nightRef = useRef<HTMLDivElement>(null);
  const { ref: graphicRef, size: graphic } = useElementSize<HTMLDivElement>();

  const [exploreClock, setExploreClock] = useState(23);
  const [hover, setHover] = useState<{ zoneId: number; x: number; y: number } | null>(null);

  const ready = data !== null;
  // Wide screens read beside the graphic, so a step takes over at the middle of the
  // screen. Narrow ones read below it, so the line drops to where the card will be.
  const wide = useMediaQuery('(min-width: 1024px)');
  const trigger = wide ? 0.5 : 0.78;
  const activeStep = (useActiveStep(scrollerRef, ready, trigger) ?? 'day') as Step;
  const nightProgress = useScrollProgress(scrollerRef, nightRef, ready, trigger);
  const animate = !prefersReducedMotion();

  const zones = useMemo(() => (data ? buildStoryZones(data) : []), [data]);
  const byId = useMemo(() => new Map(zones.map((zone) => [zone.zone.zoneId, zone])), [zones]);

  // --- Every number the prose uses ------------------------------------------------
  const facts = useMemo(() => {
    if (!data) return null;
    const eastVillage = byId.get(EAST_VILLAGE);
    const night = NIGHT_CARDS.map((fraction) => {
      const clock = NIGHT_START + fraction * (NIGHT_END - NIGHT_START);
      const count = countAt(zones, clock);
      // Zones the subway carried in the morning that the cars carry by now: the ones
      // that have actually handed over, rather than the airports and car-only zones
      // that were orange all day.
      const morningSubway = new Set(countAt(zones, MORNING).holding.map((h) => h.zone.zoneId));
      const holdingNow = new Set(count.holding.map((h) => h.zone.zoneId));
      const handedOver = zones.filter(
        (z) => morningSubway.has(z.zone.zoneId) && !holdingNow.has(z.zone.zoneId),
      );
      return {
        clock,
        ...count,
        handedOver: handedOver.length,
        handedOverOutsideManhattan: handedOver.filter((z) => z.zone.borough !== 'Manhattan').length,
        manhattanHolding: count.holding.filter((h) => h.zone.borough === 'Manhattan').length,
      };
    });

    // The end of the night is two different things that look alike on the map: zones
    // the subway never gave up, and zones it is already taking back for the morning. They are counted apart so the last card doesn't read one as the other.
    const midnightHolding = new Set(countAt(zones, 24).holding.map((h) => h.zone.zoneId));
    const lateHolding = countAt(zones, night[night.length - 1].clock).holding;
    const takingBack = lateHolding.filter((h) => !midnightHolding.has(h.zone.zoneId)).length;
    const neverLetGo = zones
      .filter((z) => z.readable && z.reading.kind === 'subway-all-day')
      .sort((a, b) => b.zone.weekdayTrips - a.zone.weekdayTrips)
      .map((z) => z.zone.zone);
    const centroid = geoPath();
    const points = MIDTOWN_AREA.map((id) =>
      data.outlines.features.find((feature) => feature.properties.zone_id === id),
    )
      .filter((feature) => feature !== undefined)
      .map((feature) => centroid.centroid(feature));
    const region: FeetRect | null =
      points.length === 0
        ? null
        : {
            x: [
              Math.min(...points.map(([x]) => x)) - REGION_PADDING_FT,
              Math.max(...points.map(([x]) => x)) + REGION_PADDING_FT,
            ],
            y: [
              Math.min(...points.map(([, y]) => y)) - REGION_PADDING_FT,
              Math.max(...points.map(([, y]) => y)) + REGION_PADDING_FT,
            ],
          };
    const midtown = midtownComparison(data, MIDTOWN_CENTER, MIDTOWN_AREA);
    const midtownArea = midtown
      ? readZone(sumHours(midtown.areaZones, STORY_DAY), storyAssumptions(data), true)
      : null;
    const handsOver = zones.filter((z) => z.readable && z.reading.kind === 'hands-over').length;
    const readable = zones.filter((z) => z.readable).length;

    return {
      takingBack,
      neverLetGo,
      eastVillage,
      eastVillageHandback: eastVillage ? handbackOffset(eastVillage) : null,
      morning: countAt(zones, MORNING),
      night,
      boroughs: boroughMedians(zones),
      handsOver,
      readable,
      midtown,
      midtownArea,
      region,
      focus: region
        ? ({
            x: [region.x[0] - FOCUS_PADDING_FT, region.x[1] + FOCUS_PADDING_FT],
            y: [region.y[0] - FOCUS_PADDING_FT, region.y[1] + FOCUS_PADDING_FT],
          } satisfies FeetRect)
        : null,
      occupancy: data.measuredOccupancy,
    };
  }, [data, zones, byId]);

  // --- What the graphic shows for the active step ---------------------------------
  const clock =
    activeStep === 'morning' || activeStep === 'day'
      ? MORNING
      : activeStep === 'night'
        ? NIGHT_START + nightProgress * (NIGHT_END - NIGHT_START)
        : exploreClock;
  const showsShare = activeStep === 'morning' || activeStep === 'night' || activeStep === 'explore';
  const showsClasses = activeStep === 'handoff' || activeStep === 'midtown';

  const fillOf = (zoneId: number) => {
    const zone = byId.get(zoneId);
    if (!zone || !zone.readable) return QUIET_FILL;
    if (showsClasses) return MAP_CLASS_BY_KEY.get(zone.reading.mapClass)?.fill ?? QUIET_FILL;
    const share = shareAt(zone, clockToOffset(clock));
    return share === null ? QUIET_FILL : shareFill(share);
  };

  const live = showsShare ? countAt(zones, clock) : null;
  const emphasis = activeStep === 'midtown' ? new Set(MIDTOWN_AREA) : null;

  const panelWidth = graphic.width;
  const panelHeight = graphic.height;
  // Room for the clock above and the legend below - and the slider, in the explore step.
  const chrome = activeStep === 'explore' ? 210 : 160;
  const mapHeight = Math.max(Math.min(panelHeight - chrome, panelWidth * 1.05), 220);
  const hoverZone = hover ? byId.get(hover.zoneId) : undefined;
  const hoverShare = hoverZone ? shareAt(hoverZone, clockToOffset(clock)) : null;

  const eastVillageHours = facts?.eastVillage?.reading.hours ?? [];
  const eastVillageCrossovers = findCrossovers(eastVillageHours);

  return (
    <div ref={scrollerRef} className="h-full w-full overflow-y-auto bg-[#fbfaf7] text-gray-900">
      {/* ---- Hero ---------------------------------------------------------------- */}
      <header className="mx-auto max-w-3xl px-6 pt-16 pb-10 sm:pt-24">
        <p className="text-[11px] font-semibold tracking-[0.35em] text-gray-500 uppercase">
          Week 11 · A data story
        </p>
        <h1 className="mt-4 font-serif text-4xl leading-tight font-semibold sm:text-6xl">
          The Handoff
        </h1>
        <p className="mt-5 font-serif text-xl leading-snug text-gray-700 sm:text-2xl">
          Every night, New York’s subway hands its neighbourhoods to taxis and Ubers - not all at
          once, but one after another, in an order that says what each place is for.
        </p>
        <p className="mt-6 text-sm text-gray-500">
          By Max Gosselin · June 2025 data from the MTA and the NYC Taxi &amp; Limousine Commission
        </p>
        <a
          href="?example=13"
          className="mt-3 inline-block text-sm text-gray-500 underline underline-offset-4 hover:text-gray-900"
        >
          Skip the story and open the lab
        </a>
        {error && (
          <p className="mt-6 rounded-md border border-red-200 bg-white p-4 text-sm text-red-700">
            Could not load the data: {error}
          </p>
        )}
      </header>

      {/* ---- The scrolling story -------------------------------------------------- */}
      {facts && data && (
        <section className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:grid lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-x-12">
          {/*
           * The graphic. Sticky beside the text on wide screens; on narrow ones it pins
           * to the top half of the screen and the text cards scroll over its lower edge.
           */}
          <div className="sticky top-0 z-0 h-[58vh] bg-[#fbfaf7] lg:order-2 lg:h-screen lg:self-start lg:py-6">
            <div ref={graphicRef} className="relative h-full w-full">
              {panelWidth > 0 && (
                <div className="flex h-full flex-col">
                  {activeStep === 'day' ? (
                    <div className="flex flex-1 flex-col justify-center">
                      <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
                        East Village · a typical weekday
                      </p>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-600">
                        {MODE_SERIES.map((series) => (
                          <span key={series.key} className="flex items-center gap-1.5">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: series.fill }}
                            />
                            {series.label}
                          </span>
                        ))}
                        <span className="text-gray-400">share of people each hour</span>
                      </div>
                      <HandoffChart
                        hours={eastVillageHours}
                        crossovers={eastVillageCrossovers}
                        width={panelWidth}
                        height={Math.max(Math.min(panelHeight - 80, 360), 200)}
                        highlighted={null}
                        hoveredOffset={null}
                        onHoverOffset={() => {}}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="flex min-h-[64px] items-end justify-between gap-4">
                        {showsShare && live ? (
                          <div aria-live="polite">
                            <div className="font-serif text-4xl font-semibold tabular-nums sm:text-5xl">
                              {formatClock(clock)}
                            </div>
                            <div className="text-xs text-gray-600">
                              Cars carry <Num>{live.cars}</Num> of {live.readable} busy zones
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="font-serif text-2xl font-semibold">
                              When each zone hands over
                            </div>
                            <div className="text-xs text-gray-600">
                              The last time each night the subway falls below half
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="relative mt-2">
                        <StoryMap
                          outlines={data.outlines}
                          width={panelWidth}
                          height={mapHeight}
                          fillOf={fillOf}
                          emphasis={emphasis}
                          region={activeStep === 'midtown' ? facts.region : null}
                          focus={activeStep === 'midtown' ? facts.focus : null}
                          labelled={
                            activeStep === 'midtown'
                              ? [{ zoneId: MIDTOWN_CENTER, text: 'Midtown Center' }]
                              : NO_LABELS
                          }
                          hoveredId={activeStep === 'explore' ? (hover?.zoneId ?? null) : null}
                          interactive={activeStep === 'explore'}
                          onHover={(zoneId, at) =>
                            setHover(zoneId === null || !at ? null : { zoneId, ...at })
                          }
                          label={
                            showsShare
                              ? `Map of New York taxi zones at ${formatClock(clock)}, coloured by whether the subway or cars carry more people.`
                              : 'Map of New York taxi zones coloured by the hour the subway hands each one over to cars.'
                          }
                          animate={animate && activeStep !== 'night'}
                        />
                        {activeStep === 'explore' && hover && hoverZone && (
                          <div
                            className="pointer-events-none absolute z-20 w-52 rounded-md border border-gray-200 bg-white/95 px-3 py-2 text-[11px] shadow-sm"
                            style={{
                              left: Math.min(hover.x + 12, Math.max(panelWidth - 214, 0)),
                              top: Math.max(hover.y - 10, 0),
                            }}
                          >
                            <div className="font-semibold text-gray-900">{hoverZone.zone.zone}</div>
                            <div className="text-gray-500">{hoverZone.zone.borough}</div>
                            {hoverZone.readable && hoverShare !== null ? (
                              <>
                                <div className="mt-1 text-gray-700">
                                  At {formatClock(clock)}: subway{' '}
                                  <Num>{Math.round(hoverShare * 100)}%</Num>, cars{' '}
                                  <Num>{Math.round((1 - hoverShare) * 100)}%</Num>
                                </div>
                                <div className="text-gray-500">
                                  Hands over: {clockText(hoverZone.reading.handoffOffset)}
                                </div>
                              </>
                            ) : (
                              <div className="mt-1 text-gray-500">Too few trips to read</div>
                            )}
                          </div>
                        )}
                      </div>

                      {showsShare ? <ShareLegend /> : <ClassLegend />}

                      {activeStep === 'explore' && (
                        <label className="mt-3 block text-xs text-gray-600">
                          <span className="sr-only">Time of day</span>
                          <input
                            type="range"
                            min={4}
                            max={27.99}
                            step={0.05}
                            value={exploreClock}
                            onChange={(event) => setExploreClock(Number(event.target.value))}
                            className="w-full accent-gray-900"
                            aria-valuetext={formatClock(exploreClock)}
                          />
                          <span className="flex justify-between text-[10px] text-gray-500">
                            <span>04:00</span>
                            <span>noon</span>
                            <span>20:00</span>
                            <span>04:00</span>
                          </span>
                        </label>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* The text column. Each card is a step; the night is one tall step. */}
          <div className="relative z-10 flex flex-col gap-[70vh] pt-[10vh] pb-[40vh] lg:order-1">
            <StepCard step="day">
              <p>
                Start with one neighbourhood. This is the East Village on a typical June weekday:
                every person entering one of its subway stations in blue, every taxi and Uber pickup
                in orange and green.
              </p>
              <p className="mt-3">
                From the morning rush to late evening the subway carries most of it. At{' '}
                <Num>{clockText(facts.eastVillage?.reading.handoffOffset ?? null)}</Num> the blue
                band drops below half, and the cars take the neighbourhood over. At{' '}
                <Num>{clockText(facts.eastVillageHandback)}</Num> the subway takes it back.
              </p>
              <p className="mt-3 text-sm text-gray-500">
                That crossing is the handoff. Every neighbourhood has one - or doesn’t.
              </p>
            </StepCard>

            <StepCard step="morning">
              <p>
                Now every busy neighbourhood at once. Each of New York’s taxi zones is coloured by
                who carries it at this moment:{' '}
                <span className="font-medium text-[#184f95]">blue</span> where the subway carries
                more people, <span className="font-medium text-[#c94908]">orange</span> where taxis
                and for-hire cars do.
              </p>
              <p className="mt-3">
                At 08:00 the subway carries <Num>{facts.morning.subway}</Num> of the{' '}
                {facts.morning.readable} busy zones. Scroll, and the clock runs.
              </p>
            </StepCard>

            {/* The night: a tall step whose scroll position is the map's clock. */}
            <div
              ref={nightRef}
              data-step="night"
              className="relative h-[320vh]"
              aria-label="The night, from 18:00 to 03:00"
            >
              {facts.night.map((moment, index) => (
                <div
                  key={moment.clock}
                  className="absolute right-0 left-0 -translate-y-1/2"
                  style={{ top: `${NIGHT_CARDS[index] * 100}%` }}
                >
                  <StepCard>
                    {index === 0 && (
                      <p>
                        By <Num>{formatClock(moment.clock)}</Num> the cars carry{' '}
                        <Num>{moment.cars}</Num> of {moment.readable} busy zones.{' '}
                        <Num>{moment.handedOver}</Num> of those were the subway’s at 08:00, and{' '}
                        <Num>{moment.handedOverOutsideManhattan}</Num> of them are outside
                        Manhattan: the outer boroughs go first.
                      </p>
                    )}
                    {index === 1 && (
                      <p>
                        At <Num>midnight</Num> it is <Num>{moment.cars}</Num>. The subway still
                        carries {moment.subway} - and <Num>{moment.manhattanHolding}</Num> of those
                        are in Manhattan.
                      </p>
                    )}
                    {index === 2 && (
                      <>
                        <p>
                          By <Num>{formatClock(moment.clock)}</Num> the map is already turning back:{' '}
                          <Num>{facts.takingBack}</Num> zones the cars carried at midnight are the
                          subway’s again. The morning handback has begun.
                        </p>
                        <p className="mt-3">
                          Only <Num>{facts.neverLetGo.length}</Num> never let go at all - the subway
                          carries more people than taxis and Ubers combined, every hour:{' '}
                          {facts.neverLetGo.slice(0, 5).join(', ')}
                          {facts.neverLetGo.length > 5 ? ', and more' : ''}.
                        </p>
                      </>
                    )}
                  </StepCard>
                </div>
              ))}
            </div>

            <StepCard step="handoff">
              <p>
                Put each zone’s handoff on one map - the last time each night the subway falls below
                half - and the order is plain. Of {facts.readable} busy zones,{' '}
                <Num>{facts.handsOver}</Num> hand over.
              </p>
              <ul className="mt-3 space-y-1 text-sm">
                {facts.boroughs.map((borough) => (
                  <li key={borough.borough} className="flex justify-between gap-4">
                    <span>{borough.borough}</span>
                    <span className="text-gray-500">
                      median <Num>{clockText(borough.medianOffset)}</Num>{' '}
                      <span className="text-xs">({borough.zones} zones)</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-gray-500">
                The darkest zones never hand over at all; the subway outcarries cars every hour of
                the day.
              </p>
            </StepCard>

            <StepCard step="midtown">
              {facts.midtown && facts.midtownArea && (
                <>
                  <p>
                    One part of this map is less certain than it looks. Midtown Center is the city’s
                    busiest taxi zone, and its biggest stations sit just over its borders. Depending
                    on how subway riders are credited to zones, it hands over anywhere from{' '}
                    <Num>{spreadText(facts.midtown.zoneSpread)}</Num>.
                  </p>
                  <p className="mt-3">
                    Read the {facts.midtown.areaZones.length} zones around it as one place and that
                    choice moves the answer by only{' '}
                    <Num>{spanText(facts.midtown.areaCatchmentWidth)}</Num>. Midtown as a whole
                    hands over at <Num>{clockText(facts.midtownArea.handoffOffset)}</Num>.
                  </p>
                  <p className="mt-3 text-sm text-gray-500">
                    The lesson for the whole map: trust neighbourhoods more than single zones.
                  </p>
                </>
              )}
            </StepCard>

            <StepCard step="explore">
              <p>Now it’s yours. Drag the clock under the map, or point at any zone to read it.</p>
              <p className="mt-3 text-sm">
                To ask your own question - any place, any hour, any setting, with the numbers to
                take away - open the{' '}
                <a href="?example=13" className="underline underline-offset-4">
                  Handoff Lab
                </a>
                . To see what the weekend does to the handoff, open the{' '}
                <a href="?example=12" className="underline underline-offset-4">
                  weekday-vs-weekend crossfilter
                </a>
                .
              </p>
            </StepCard>
          </div>
        </section>
      )}

      {/* ---- Method and limits ------------------------------------------------------ */}
      {facts && (
        <footer className="mx-auto max-w-3xl px-6 pt-8 pb-24 text-sm leading-relaxed text-gray-600">
          <h2 className="font-serif text-2xl font-semibold text-gray-900">How this was made</h2>
          <p className="mt-3">
            Every subway entry and every yellow-cab, green-cab, Uber and Lyft pickup in June 2025
            was counted by taxi zone and hour, on Monday–Thursday, and averaged to a typical
            weekday. Subway riders are spread over a quarter-mile walk around each station rather
            than credited to the one zone it sits in, and car trips are counted as{' '}
            {facts.occupancy.toFixed(2)} people each, the mean recorded on yellow-cab trips. A zone
            is drawn only if it averages 2,000 trips a weekday.
          </p>
          <h3 className="mt-6 font-semibold text-gray-900">What it cannot tell you</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              Nobody walked, cycled, drove their own car or rode a bus in this data. “Carries” means
              carries <em>among these modes</em>.
            </li>
            <li>
              The subway counts people entering, not leaving. A neighbourhood people take the train
              home <em>to</em> looks quieter than it is.
            </li>
            <li>
              Uber and Lyft don’t publish passenger counts, so they borrow the yellow cab’s.
              Counting cars as vehicles instead of people moves the median handoff about 40 minutes
              later, but barely changes which zones go first.
            </li>
            <li>
              Times between the hours are interpolated, so read them to the quarter hour, not the
              minute.
            </li>
          </ul>
          <h3 className="mt-6 font-semibold text-gray-900">How it was built</h3>
          <p className="mt-2">
            A DuckDB pipeline reads about 25 million trip records and a month of hourly subway
            ridership straight from the public sources and reduces them to under a megabyte. The
            page is React and D3. It grew out of three prototypes: the{' '}
            <a href="?example=6" className="underline underline-offset-4">
              single-zone chart
            </a>
            , the{' '}
            <a href="?example=8" className="underline underline-offset-4">
              handoff map
            </a>{' '}
            and the{' '}
            <a href="?example=10" className="underline underline-offset-4">
              brushable explorer
            </a>
            . A fourth, the{' '}
            <a href="?example=12" className="underline underline-offset-4">
              weekday-vs-weekend crossfilter
            </a>
            , takes the question on to weekends, and the{' '}
            <a href="?example=13" className="underline underline-offset-4">
              Handoff Lab
            </a>{' '}
            hands every control to the reader.
          </p>
          <p className="mt-4 text-xs text-gray-500">
            Data:{' '}
            {SOURCES.map((source, index) => (
              <span key={source.href}>
                {index > 0 && ' · '}
                <a href={source.href} target="_blank" rel="noreferrer" className="underline">
                  {source.label}
                </a>
              </span>
            ))}
          </p>
        </footer>
      )}
    </div>
  );
}

/** The diverging legend: one bar, read along the subway's share. */
function ShareLegend() {
  return (
    <div className="mt-3 max-w-sm text-[11px] text-gray-600">
      <div className="flex justify-between">
        <span>← cars carry more</span>
        <span>subway carries more →</span>
      </div>
      <div className="mt-1 flex h-3 overflow-hidden rounded-sm">
        {SHARE_BINS.map((bin) => (
          <span key={bin.from} className="flex-1" style={{ backgroundColor: bin.fill }} />
        ))}
      </div>
      <div className="relative mt-0.5 h-3 text-[10px] text-gray-500 tabular-nums">
        {SHARE_TICKS.map((tick, index) => (
          <span
            key={tick}
            className="absolute -translate-x-1/2"
            style={{ left: `${((index + 1) / SHARE_BINS.length) * 100}%` }}
          >
            {Math.round(tick * 100)}%
          </span>
        ))}
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-gray-500">
        <svg width={12} height={12} aria-hidden="true">
          <rect width={12} height={12} fill={QUIET_FILL} stroke="#e1e0d9" />
        </svg>
        too few trips to read · subway share of people
      </div>
    </div>
  );
}

function ClassLegend() {
  return (
    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-600">
      {MAP_CLASSES.filter((spec) => spec.key !== 'too-quiet').map((spec) => (
        <span key={spec.key} className="flex items-center gap-1.5">
          <span
            className="inline-block h-3 w-3 rounded-sm"
            style={{ backgroundColor: spec.fill }}
          />
          {spec.label}
        </span>
      ))}
    </div>
  );
}

function spanText(hours: number) {
  if (hours === Infinity) return 'a change of answer';
  return hours < 1 ? `${Math.round(hours * 60)} minutes` : `${hours.toFixed(1)} hours`;
}

function spreadText(spread: {
  kinds: Set<string>;
  earliest: number | null;
  latest: number | null;
}) {
  const times =
    spread.earliest === null || spread.latest === null
      ? null
      : `${clockText(spread.earliest)} to ${clockText(spread.latest)}`;
  const never = spread.kinds.has('subway-all-day') ? 'not at all' : null;
  return [times, never].filter(Boolean).join(' - or ');
}
