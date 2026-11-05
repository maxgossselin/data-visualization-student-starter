import { useCallback, useMemo, useState } from 'react';
import { median } from 'd3-array';
import { geoPath } from 'd3-geo';
import { useDimensions } from '../week-03/useDimensions';
import {
  DAY_TYPE_LABEL,
  DAY_TYPES,
  findCrossovers,
  formatHour,
  type DayType,
} from '../week-06/cube';
import { HandoffChart } from '../week-06/HandoffChart';
import { MODE_SERIES } from '../week-06/modes';
import {
  CATCHMENT_LABEL,
  CATCHMENT_NOTE,
  CATCHMENTS,
  MAP_CLASS_BY_KEY,
  MAP_CLASSES,
  MIN_WEEKDAY_TRIPS,
  OCCUPANCY_RANGE,
  readZone,
  zoneSpreads,
  WEEK_6_ASSUMPTIONS,
  type Assumptions,
  type Catchment,
  type MapClass,
  type ZoneReading,
  type ZoneSpread,
} from '../week-08/assumptions';
import { useHandoffMapData, type MapZone } from '../week-08/useHandoffMapData';
import { spreadOf, spreadWidth, sumHours } from './aggregate';
import { HandoffMap } from './HandoffMap';
import type { FeetRect } from './renderBrushOverlay';
import { useThrottledCallback } from './useThrottledCallback';

// Midtown Center is the zone Week 6 named as the catchment artifact: the city's
// busiest taxi zone, read as handing over at 18:55 because its stations sit just over
// its borders. Clicking a zone (or clearing the brush) returns to it.
const DEFAULT_ZONE_ID = 161;

// The page opens with a brush already drawn around Midtown - the part of the map Week 8
// could not settle zone by zone - so the first thing on screen is what brushing is for.
// It is derived from these zones' centres rather than typed in as coordinates, so it
// stays correct if the outlines are ever rebuilt.
const OPENING_AREA = [161, 162, 163, 164, 230, 100, 186, 170, 233, 229, 48, 234, 90, 137];
const OPENING_PADDING_FT = 400;

// The course example's interval: the panel re-aggregates at most ten times a second
// while the brush moves, and the trailing call makes the final rectangle exact.
const BRUSH_THROTTLE_MS = 100;

type PointerMode = 'brush' | 'inspect';
const DETAIL_HEIGHT = 220;
const MOVES_SHOWN = 8;

const SOURCES = [
  { label: 'MTA hourly subway ridership', href: 'https://data.ny.gov/d/5wq4-mkjj' },
  {
    label: 'NYC TLC trip records',
    href: 'https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page',
  },
  {
    label: 'TLC taxi zones',
    href: 'https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip',
  },
];

/** A reading as words: a time, or which way the zone never hands over. */
function describe(reading: ZoneReading | undefined) {
  if (!reading || reading.mapClass === 'too-quiet') return 'too few trips';
  if (reading.kind === 'subway-all-day') return 'never - subway all day';
  if (reading.kind === 'cars-all-day') return 'never - cars all day';
  if (reading.handoffAtSeam) return 'after 03:00';
  return reading.handoff === null ? '-' : formatHour(reading.handoff);
}

/** "40 min" or "1.7 h". */
function formatSpan(hours: number) {
  return hours < 1 ? `${Math.round(hours * 60)} min` : `${hours.toFixed(1)} h`;
}

const offsetToClock = (offset: number) =>
  offset >= 24 ? 'after 03:00' : formatHour((offset + 4) % 24);

/**
 * The range of answers a zone gives across every setting. A zone that hands over
 * under some settings and not others is reported as exactly that, rather than as a
 * range of times with the "never" readings quietly left out.
 */
function describeSpread(spread: ZoneSpread | undefined) {
  if (!spread) return 'too few trips';
  const never = [...spread.kinds].filter((kind) => kind !== 'hands-over');
  const times =
    spread.earliest === null || spread.latest === null
      ? null
      : spread.latest - spread.earliest < 0.1
        ? offsetToClock(spread.earliest)
        : `${offsetToClock(spread.earliest)}–${offsetToClock(spread.latest)}`;
  const neverWords = never.map((kind) =>
    kind === 'subway-all-day'
      ? 'never (subway)'
      : kind === 'cars-all-day'
        ? 'never (cars)'
        : 'no trips',
  );
  return [times, ...neverWords].filter(Boolean).join(' or ');
}

/** Where a reading sits on the night, for ranking how far it moved. */
function nightPosition(reading: ZoneReading) {
  if (reading.kind === 'subway-all-day') return 26;
  if (reading.kind === 'cars-all-day') return -2;
  return reading.handoffOffset ?? 0;
}

function readAll(zones: MapZone[], dayType: DayType, settings: Assumptions, readable: Set<number>) {
  const readings = new Map<number, ZoneReading>();
  for (const zone of zones) {
    readings.set(zone.zoneId, readZone(zone.hours[dayType], settings, readable.has(zone.zoneId)));
  }
  return readings;
}

function sameAssumptions(a: Assumptions, b: Assumptions) {
  return a.catchment === b.catchment && Math.abs(a.occupancy - b.occupancy) < 0.005;
}

export function HandoffBrushPlot() {
  const { data, error } = useHandoffMapData();
  const { ref: mapRef, dimensions: mapSize } = useDimensions();
  const { ref: detailRef, dimensions: detailSize } = useDimensions();

  const [dayType, setDayType] = useState<DayType>('weekday');
  const [catchment, setCatchment] = useState<Catchment>('quarter');
  const [occupancyChoice, setOccupancy] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number>(DEFAULT_ZONE_ID);
  const [hover, setHover] = useState<{ zoneId: number; x: number; y: number } | null>(null);
  const [focusClass, setFocusClass] = useState<MapClass | null>(null);
  const [hoveredOffset, setHoveredOffset] = useState<number | null>(null);
  const [onlySettled, setOnlySettled] = useState(false);
  const [pointerMode, setPointerMode] = useState<PointerMode>('brush');
  // `undefined` means "never touched": the opening Midtown brush. `null` is a brush the
  // reader cleared.
  const [brushChoice, setBrushChoice] = useState<FeetRect | null | undefined>(undefined);
  const [brushEpoch, setBrushEpoch] = useState(0);

  // Occupancy opens at the measured taxi figure rather than at Week 6's 1.0: the point
  // of the setting is to compare people with people, and the measured number is the
  // only one the data supports.
  const occupancy = occupancyChoice ?? data?.measuredOccupancy ?? 1;
  const assumptions = useMemo<Assumptions>(
    () => ({ catchment, occupancy }),
    [catchment, occupancy],
  );
  const isWeek6 = sameAssumptions(assumptions, WEEK_6_ASSUMPTIONS);

  const readable = useMemo(
    () =>
      new Set(data?.zones.filter((z) => z.weekdayTrips >= MIN_WEEKDAY_TRIPS).map((z) => z.zoneId)),
    [data],
  );

  // Every zone is re-read on every change of a setting - 262 zones of 24 hours, which
  // is a few thousand multiplications and well inside a frame while the slider drags.
  const readings = useMemo(
    () => readAll(data?.zones ?? [], dayType, assumptions, readable),
    [data, dayType, assumptions, readable],
  );
  const week6 = useMemo(
    () => readAll(data?.zones ?? [], dayType, WEEK_6_ASSUMPTIONS, readable),
    [data, dayType, readable],
  );

  const spreads = useMemo(
    () => zoneSpreads(data?.zones ?? [], dayType, readable, data?.measuredOccupancy ?? 1),
    [data, dayType, readable],
  );
  const settled = useMemo(
    () => new Set([...spreads].filter(([, spread]) => spread.kinds.size === 1).map(([id]) => id)),
    [spreads],
  );

  const summary = useMemo(() => {
    const counts = new Map<MapClass, number>(MAP_CLASSES.map((spec) => [spec.key, 0]));
    const handoffs: number[] = [];
    for (const [zoneId, reading] of readings) {
      if (!readable.has(zoneId)) continue;
      counts.set(reading.mapClass, (counts.get(reading.mapClass) ?? 0) + 1);
      if (reading.kind === 'hands-over' && reading.handoffOffset !== null) {
        handoffs.push(reading.handoffOffset);
      }
    }
    const middle = median(handoffs);
    return {
      counts,
      handsOver: handoffs.length,
      medianHandoff: middle === undefined ? null : (middle + 4) % 24,
    };
  }, [readings, readable]);

  // Each zone's centre, in the same State Plane feet the brush is stored in. A null
  // projection makes geoPath planar, so these are plain area-weighted centroids.
  const centroids = useMemo(() => {
    const path = geoPath();
    return new Map(
      (data?.outlines.features ?? []).map((feature) => [
        feature.properties.zone_id,
        path.centroid(feature),
      ]),
    );
  }, [data]);

  const openingBrush = useMemo<FeetRect | null>(() => {
    const points = OPENING_AREA.map((id) => centroids.get(id)).filter(
      (point): point is [number, number] => point !== undefined,
    );
    if (points.length === 0) return null;
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    return {
      x: [Math.min(...xs) - OPENING_PADDING_FT, Math.max(...xs) + OPENING_PADDING_FT],
      y: [Math.min(...ys) - OPENING_PADDING_FT, Math.max(...ys) + OPENING_PADDING_FT],
    };
  }, [centroids]);

  const brushRange = brushChoice === undefined ? openingBrush : brushChoice;

  // The brush's predicate, as in the course example: a zone is in the selection when
  // its centre is inside the rectangle. Centres rather than any overlap, so a brush
  // that clips the corner of a large zone does not pull all of its trips in.
  const brushed = useMemo(() => {
    if (!brushRange) return null;
    const [x0, x1] = brushRange.x;
    const [y0, y1] = brushRange.y;
    const inside = new Set<number>();
    for (const [zoneId, [x, y]] of centroids) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) inside.add(zoneId);
    }
    return inside;
  }, [brushRange, centroids]);

  const handleBrush = useThrottledCallback(
    useCallback((range: FeetRect | null) => setBrushChoice(range), []),
    BRUSH_THROTTLE_MS,
  );

  const clearBrush = () => {
    setBrushChoice(null);
    setBrushEpoch((epoch) => epoch + 1);
  };

  const selectZone = (zoneId: number) => {
    setSelectedId(zoneId);
    clearBrush();
  };

  // The brushed zones summed into one day, read exactly as a single zone is. Every
  // zone counts here, quiet ones included: the floor exists because one quiet zone's
  // shares swing on single trips, and in a sum that stops being true.
  const area = useMemo(() => {
    if (!data || !brushed || brushed.size === 0) return null;
    const zones = data.zones.filter((zone) => brushed.has(zone.zoneId));
    const hours = sumHours(zones, dayType);

    // The comparison the brush exists to make, with occupancy held at the slider's
    // value so only the catchment varies: how far the catchment choice moves each busy
    // zone inside, read alone, against how far it moves all of them summed.
    const busy = zones.filter((zone) => readable.has(zone.zoneId));
    const zoneWidths = busy.map((zone) => spreadWidth(spreadOf(zone.hours[dayType], [occupancy])));
    const settledWidths = zoneWidths.filter((width) => width !== Infinity);

    return {
      zones,
      reading: readZone(hours, assumptions, true),
      week6: readZone(hours, WEEK_6_ASSUMPTIONS, true),
      spread: spreadOf(hours, [1, data.measuredOccupancy]),
      busyCount: busy.length,
      zonesThatFlip: zoneWidths.length - settledWidths.length,
      medianZoneWidth: median(settledWidths) ?? null,
      areaWidth: spreadWidth(spreadOf(hours, [occupancy])),
    };
  }, [data, brushed, dayType, assumptions, occupancy, readable]);

  // The zones whose answer the two assumptions changed most, against Week 6. A zone
  // that moved between "hands over" and "never" is ranked by where "never" sits on the
  // night (just past either end), so a change of kind always outranks a shift of an
  // hour or two. With a brush, the list is the brushed zones' moves.
  const moves = useMemo(() => {
    if (!data || isWeek6) return [];
    return data.zones
      .filter((zone) => readable.has(zone.zoneId) && (!area || brushed?.has(zone.zoneId)))
      .map((zone) => {
        const before = week6.get(zone.zoneId)!;
        const after = readings.get(zone.zoneId)!;
        return { zone, before, after, shift: nightPosition(after) - nightPosition(before) };
      })
      .filter(
        (move) => Math.abs(move.shift) >= 0.25 || move.before.mapClass !== move.after.mapClass,
      )
      .sort((a, b) => Math.abs(b.shift) - Math.abs(a.shift));
  }, [data, readings, week6, readable, isWeek6, area, brushed]);

  const selectedZone = data?.byId.get(selectedId) ?? null;
  const selected = area ? area.reading : readings.get(selectedId);
  const selectedWeek6 = area ? area.week6 : week6.get(selectedId);
  const selectedSpread = area ? area.spread : spreads.get(selectedId);
  const crossovers = useMemo(() => findCrossovers(selected?.hours ?? []), [selected]);
  const hoveredHour =
    hoveredOffset === null || !selected ? null : selected.hours[Math.round(hoveredOffset)];

  const lookupZones = useMemo(
    () =>
      (data?.zones ?? [])
        .filter((zone) => readable.has(zone.zoneId))
        .sort((a, b) => a.zone.localeCompare(b.zone)),
    [data, readable],
  );

  const mapWidth = mapSize.width;
  const mapHeight = Math.min(Math.max(mapWidth * 0.98, 360), 680);
  const hoverZone = hover ? data?.byId.get(hover.zoneId) : null;
  const hoverReading = hover ? readings.get(hover.zoneId) : undefined;
  const hoverWeek6 = hover ? week6.get(hover.zoneId) : undefined;
  const measured = data?.measuredOccupancy ?? 1;
  const dayWord = dayType === 'weekday' ? 'weeknight' : 'weekend night';

  return (
    <div className="h-full w-full overflow-y-auto bg-gray-50">
      <div className="mx-auto max-w-7xl px-8 py-8">
        <p className="text-[11px] font-semibold tracking-[0.35em] text-gray-500 uppercase">
          Week 10 · Brushing
        </p>

        {error && (
          <section className="mt-3 rounded-lg border border-red-200 bg-white p-5 text-sm text-red-700">
            <p className="font-medium">Could not load the rhythm cube.</p>
            <p className="mt-1 text-red-600">{error}</p>
            <p className="mt-2 text-gray-600">
              Run <code className="rounded bg-gray-100 px-1">scripts/build-rhythm-cube.sh</code> to
              rebuild <code className="rounded bg-gray-100 px-1">public/data/nyc-rhythm/</code>.
            </p>
          </section>
        )}

        {!error && (
          <section className="mt-3 rounded-lg border border-gray-200 bg-white p-6">
            <h1 className="max-w-4xl text-lg leading-snug font-semibold text-gray-900">
              {data
                ? `The subway hands ${summary.handsOver} of ${readable.size} busy zones to cars on a typical ${dayWord}${
                    summary.medianHandoff === null
                      ? ''
                      : `, at a median of ${formatHour(summary.medianHandoff)}`
                  }`
                : 'Loading the handoff map...'}
            </h1>
            <p className="mt-2 max-w-4xl text-xs leading-relaxed text-gray-600">
              Week 8’s map, with a brush. Each taxi zone is coloured by the hour the subway stops
              carrying more of it than the taxi and for-hire fleets combined. Week 8 found that the
              Manhattan core cannot be read zone by zone: whether a zone hands over depends on which
              zone its stations are credited to. Drag a rectangle over the map and the zones inside
              it are summed into one day, so the question becomes the neighbourhood’s rather than
              the zone boundary’s. The page opens with Midtown brushed.
            </p>

            {/* Controls in one row above everything they scope. */}
            <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
              <fieldset>
                <legend className="mb-1 text-[11px] font-medium text-gray-500">Day</legend>
                <div className="inline-flex rounded-md border border-gray-300 p-0.5">
                  {DAY_TYPES.map((candidate) => (
                    <button
                      key={candidate}
                      type="button"
                      onClick={() => setDayType(candidate)}
                      aria-pressed={dayType === candidate}
                      className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                        dayType === candidate
                          ? 'bg-gray-900 text-white'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {DAY_TYPE_LABEL[candidate]}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-1 text-[11px] font-medium text-gray-500">
                  Subway riders come from
                </legend>
                <div className="inline-flex rounded-md border border-gray-300 p-0.5">
                  {CATCHMENTS.map((candidate) => (
                    <button
                      key={candidate}
                      type="button"
                      onClick={() => setCatchment(candidate)}
                      aria-pressed={catchment === candidate}
                      title={CATCHMENT_NOTE[candidate]}
                      className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                        catchment === candidate
                          ? 'bg-gray-900 text-white'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {CATCHMENT_LABEL[candidate]}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="w-[340px] max-w-full">
                <label
                  htmlFor="occupancy"
                  className="mb-1 flex items-baseline justify-between text-[11px] font-medium text-gray-500"
                >
                  <span>People per taxi or for-hire trip</span>
                  <span className="text-sm font-semibold text-gray-900 tabular-nums">
                    {occupancy.toFixed(2)}
                  </span>
                </label>
                <input
                  id="occupancy"
                  type="range"
                  min={OCCUPANCY_RANGE.min}
                  max={OCCUPANCY_RANGE.max}
                  step={OCCUPANCY_RANGE.step}
                  value={occupancy}
                  onChange={(event) => setOccupancy(Number(event.target.value))}
                  className="w-full accent-gray-900"
                />
                {/* The two values the slider is for comparing, marked where they sit. */}
                <div className="relative h-4 text-[10px] text-gray-500">
                  {[
                    { value: 1, label: '1.00 · Week 6' },
                    { value: measured, label: `${measured.toFixed(2)} · measured` },
                  ].map((mark) => (
                    <button
                      key={mark.label}
                      type="button"
                      onClick={() => setOccupancy(mark.value)}
                      className="absolute -translate-x-[6px] whitespace-nowrap hover:text-gray-900"
                      style={{
                        left: `${((mark.value - OCCUPANCY_RANGE.min) / (OCCUPANCY_RANGE.max - OCCUPANCY_RANGE.min)) * 100}%`,
                      }}
                    >
                      ▲ {mark.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={isWeek6}
                onClick={() => {
                  setCatchment(WEEK_6_ASSUMPTIONS.catchment);
                  setOccupancy(WEEK_6_ASSUMPTIONS.occupancy);
                }}
                className="rounded-md border border-gray-300 px-3 py-1 text-xs font-medium text-gray-600 hover:text-gray-900 disabled:opacity-40"
              >
                Show Week 6’s reading
              </button>
            </div>

            <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <div>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <div
                    className="inline-flex rounded-md border border-gray-300 p-0.5"
                    role="group"
                    aria-label="Pointer"
                  >
                    {(
                      [
                        { mode: 'brush', label: 'Brush an area' },
                        { mode: 'inspect', label: 'Point at zones' },
                      ] as const
                    ).map(({ mode, label }) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setPointerMode(mode);
                          setHover(null);
                        }}
                        aria-pressed={pointerMode === mode}
                        className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                          pointerMode === mode
                            ? 'bg-gray-900 text-white'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={!brushRange}
                    onClick={clearBrush}
                    className="rounded-md border border-gray-300 px-3 py-1 text-xs font-medium text-gray-600 hover:text-gray-900 disabled:opacity-40"
                  >
                    Clear brush
                  </button>
                  <span className="text-[11px] text-gray-500">
                    {pointerMode === 'brush'
                      ? 'Drag to select; drag the box to move it; click outside it to clear.'
                      : 'Hover for a zone’s reading; click to read it alone.'}
                  </span>
                </div>

                {/*
                 * The legend doubles as a filter preview, as in Weeks 5 and 6: pointing at
                 * a class recedes the rest of the map, so "where are the zones that never
                 * hand over?" is one gesture rather than a hunt for a dark blue.
                 */}
                <div
                  className="flex flex-wrap gap-x-4 gap-y-1.5"
                  role="group"
                  aria-label="Handoff hour"
                >
                  {MAP_CLASSES.map((spec) => (
                    <button
                      key={spec.key}
                      type="button"
                      onMouseEnter={() => setFocusClass(spec.key)}
                      onMouseLeave={() => setFocusClass(null)}
                      onFocus={() => setFocusClass(spec.key)}
                      onBlur={() => setFocusClass(null)}
                      className="flex items-center gap-1.5 text-[11px] text-gray-600 transition-opacity hover:text-gray-900"
                      style={{ opacity: focusClass && focusClass !== spec.key ? 0.4 : 1 }}
                    >
                      <span
                        className="inline-block h-3 w-3 rounded-sm border border-gray-200"
                        style={{ backgroundColor: spec.fill }}
                      />
                      {spec.label}
                      <span className="text-gray-400 tabular-nums">
                        {spec.key === 'too-quiet'
                          ? ''
                          : (summary.counts.get(spec.key) ?? 0).toLocaleString()}
                      </span>
                    </button>
                  ))}
                </div>

                <label className="mt-2 flex items-center gap-2 text-[11px] text-gray-600">
                  <input
                    type="checkbox"
                    checked={onlySettled}
                    onChange={(event) => setOnlySettled(event.target.checked)}
                    className="accent-gray-900"
                  />
                  Fade zones whose answer depends on the settings
                  <span className="text-gray-400">
                    {settled.size} of {readable.size} hand over, or don’t, under all six
                  </span>
                </label>

                <div ref={mapRef} className="relative mt-2 w-full" style={{ height: mapHeight }}>
                  {(!data || mapWidth === 0) && (
                    <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-500">
                      Loading the map...
                    </div>
                  )}
                  {data && mapWidth > 0 && (
                    <HandoffMap
                      outlines={data.outlines}
                      readings={readings}
                      width={mapWidth}
                      height={mapHeight}
                      selectedId={area ? null : selectedId}
                      hoveredId={hover?.zoneId ?? null}
                      focusClass={focusClass}
                      settled={onlySettled ? settled : null}
                      brushing={pointerMode === 'brush'}
                      brushRange={brushRange}
                      brushEpoch={brushEpoch}
                      brushed={area ? brushed : null}
                      onBrush={handleBrush}
                      onHover={(zoneId, at) =>
                        setHover(zoneId === null || !at ? null : { zoneId, ...at })
                      }
                      onSelect={selectZone}
                    />
                  )}

                  {hover && hoverZone && (
                    <div
                      className="pointer-events-none absolute z-10 w-56 rounded-md border border-gray-200 bg-white/95 px-3 py-2 text-[11px] shadow-sm"
                      style={{
                        left: Math.min(hover.x + 14, Math.max(mapWidth - 230, 0)),
                        top: Math.max(hover.y - 12, 0),
                      }}
                    >
                      <div className="font-semibold text-gray-900">{hoverZone.zone}</div>
                      <div className="text-gray-500">{hoverZone.borough}</div>
                      <div className="mt-1 flex items-center gap-1.5 text-gray-700">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-sm"
                          style={{
                            backgroundColor: MAP_CLASS_BY_KEY.get(
                              hoverReading?.mapClass ?? 'too-quiet',
                            )?.fill,
                          }}
                        />
                        Hands over: <span className="font-semibold">{describe(hoverReading)}</span>
                      </div>
                      {!isWeek6 && describe(hoverWeek6) !== describe(hoverReading) && (
                        <div className="text-gray-500">Week 6 read: {describe(hoverWeek6)}</div>
                      )}
                      {spreads.has(hover.zoneId) && (
                        <div className="mt-1 text-gray-500">
                          Across all six settings: {describeSpread(spreads.get(hover.zoneId))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-gray-500">
                  A zone is in the brush when its centre is. Newark Airport is left off the map.
                </p>
              </div>

              <div className="flex flex-col gap-5">
                <div>
                  {area ? (
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h2 className="text-sm font-semibold text-gray-900">
                          Brushed area · {area.zones.length} zone
                          {area.zones.length === 1 ? '' : 's'}, summed
                        </h2>
                        <button
                          type="button"
                          onClick={clearBrush}
                          className="text-xs text-gray-500 underline underline-offset-2 hover:text-gray-900"
                        >
                          Clear brush
                        </button>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-gray-500">
                        {area.zones.map((zone) => zone.zone).join(', ')}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <label htmlFor="zone-lookup" className="sr-only">
                        Find a zone
                      </label>
                      <select
                        id="zone-lookup"
                        value={readable.has(selectedId) ? selectedId : ''}
                        onChange={(event) => selectZone(Number(event.target.value))}
                        className="max-w-full rounded-md border border-gray-300 bg-white px-2 py-1 text-sm font-semibold text-gray-900"
                      >
                        {!readable.has(selectedId) && (
                          <option value="">{selectedZone?.zone ?? 'Find a zone'}</option>
                        )}
                        {lookupZones.map((zone) => (
                          <option key={zone.zoneId} value={zone.zoneId}>
                            {zone.zone}
                          </option>
                        ))}
                      </select>
                      <span className="text-xs text-gray-500">{selectedZone?.borough}</span>
                    </div>
                  )}

                  <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-md bg-gray-50 px-3 py-2">
                      <dt className="text-gray-500">Hands over, now</dt>
                      <dd className="mt-0.5 text-base font-semibold text-gray-900 tabular-nums">
                        {describe(selected)}
                      </dd>
                    </div>
                    <div className="rounded-md bg-gray-50 px-3 py-2">
                      <dt className="text-gray-500">Week 6 read</dt>
                      <dd className="mt-0.5 text-base font-semibold text-gray-500 tabular-nums">
                        {describe(selectedWeek6)}
                      </dd>
                    </div>
                    <div className="rounded-md bg-gray-50 px-3 py-2">
                      <dt className="text-gray-500">Across all six settings</dt>
                      <dd className="mt-0.5 text-sm leading-snug font-semibold text-gray-700 tabular-nums">
                        {describeSpread(selectedSpread)}
                      </dd>
                    </div>
                  </dl>

                  {/*
                   * The brush's whole argument in one sentence: the same zones, read one at a
                   * time and then together, against the same six settings.
                   */}
                  {area && area.busyCount > 0 && (
                    <p className="mt-2 text-[11px] leading-relaxed text-gray-600">
                      <span className="font-medium text-gray-800">The catchment, alone.</span> At{' '}
                      {occupancy.toFixed(2)} people per car trip, choosing between the three
                      catchments flips {area.zonesThatFlip} of the {area.busyCount} busy zones
                      inside between handing over and never
                      {area.medianZoneWidth !== null
                        ? `, and moves the rest by a median of ${formatSpan(area.medianZoneWidth)}`
                        : ''}
                      . Summed, it{' '}
                      {area.areaWidth === Infinity
                        ? 'still flips the area - brush a larger one.'
                        : `moves the area by ${formatSpan(area.areaWidth)}.`}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-gray-600">
                    {MODE_SERIES.map((series) => (
                      <span key={series.key} className="flex items-center gap-1.5">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: series.fill }}
                        />
                        {series.label}
                      </span>
                    ))}
                    <span className="text-gray-400">
                      share of people, at {occupancy.toFixed(2)} per car trip
                    </span>
                  </div>

                  <div ref={detailRef} className="mt-1 w-full" style={{ height: DETAIL_HEIGHT }}>
                    {selected && detailSize.width > 0 && (
                      <HandoffChart
                        hours={selected.hours}
                        crossovers={crossovers}
                        width={detailSize.width}
                        height={DETAIL_HEIGHT}
                        highlighted={null}
                        hoveredOffset={hoveredOffset}
                        onHoverOffset={setHoveredOffset}
                      />
                    )}
                  </div>
                  <p className="h-4 text-[11px] text-gray-600 tabular-nums">
                    {hoveredHour
                      ? `${String(hoveredHour.hour).padStart(2, '0')}:00 · ` +
                        MODE_SERIES.map(
                          (series) =>
                            `${series.label} ${Math.round(hoveredHour.shares[series.key] * 100)}% (~${Math.round(
                              hoveredHour.counts[series.key],
                            ).toLocaleString()})`,
                        ).join(' · ')
                      : 'Point at the chart for each hour’s shares and estimated people.'}
                  </p>
                </div>

                <div>
                  <h2 className="text-sm font-semibold text-gray-900">
                    What moved since Week 6{area ? ', inside the brush' : ''}
                  </h2>
                  {isWeek6 ? (
                    <p className="mt-1 text-xs text-gray-500">
                      These are Week 6’s assumptions. Change either one to see which zones move.
                    </p>
                  ) : (
                    <>
                      <p className="mt-1 text-xs text-gray-500">
                        {moves.length} of {area ? area.busyCount : readable.size} busy zones read
                        differently, by a quarter hour or more. The largest moves:
                      </p>
                      <ol className="mt-2 divide-y divide-gray-100 text-xs">
                        {moves.slice(0, MOVES_SHOWN).map(({ zone, before, after }) => (
                          <li key={zone.zoneId}>
                            <button
                              type="button"
                              onClick={() => selectZone(zone.zoneId)}
                              onMouseEnter={() => setHover(null)}
                              className={`flex w-full items-baseline justify-between gap-3 py-1.5 text-left hover:bg-gray-50 ${
                                !area && zone.zoneId === selectedId ? 'font-semibold' : ''
                              }`}
                            >
                              <span className="truncate text-gray-800">{zone.zone}</span>
                              <span className="shrink-0 text-gray-500 tabular-nums">
                                {describe(before)} →{' '}
                                <span className="text-gray-900">{describe(after)}</span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                </div>
              </div>
            </div>

            <p className="mt-5 max-w-4xl text-[11px] leading-relaxed text-gray-500">
              <span className="font-medium text-gray-700">What this does not say.</span> Both
              settings are assumptions, not measurements. A walk circle assumes riders come evenly
              from every direction, which a river or a highway makes untrue. The occupancy figure is
              measured only for yellow cabs, and only on the{' '}
              {Math.round((data?.occupancyCoverage ?? 0) * 100)}% of trips that record a passenger
              count; Uber and Lyft publish none, so they borrow it. Summing a brushed area cancels
              the catchment choice only inside it: riders a walk circle moves across the brush’s
              edge still leave or arrive, so a small brush settles less than a large one. And the
              zones in the brush are chosen by their centres, so the area is a set of whole zones,
              not the exact rectangle drawn.
            </p>
          </section>
        )}

        <p className="mt-3 text-xs text-gray-500">
          June 2025, Monday–Thursday and Saturday–Sunday. Built from{' '}
          {SOURCES.map((source, index) => (
            <span key={source.href}>
              {index > 0 && (index === SOURCES.length - 1 ? ' and ' : ', ')}
              <a
                href={source.href}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-gray-700"
              >
                {source.label}
              </a>
            </span>
          ))}{' '}
          by <code className="rounded bg-gray-100 px-1">scripts/build-rhythm-cube.sh</code>.
        </p>
      </div>
    </div>
  );
}
