import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatHour, hourOffset, type DayType } from '../week-06/cube';
import { MODE_SERIES } from '../week-06/modes';
import {
  CATCHMENTS,
  CATCHMENT_LABEL,
  CATCHMENT_NOTE,
  OCCUPANCY_RANGE,
  type ZoneReading,
} from '../week-08/assumptions';
import { useHandoffMapData } from '../week-08/useHandoffMapData';
import type { FeetRect } from '../week-10/renderBrushOverlay';
import { useThrottledCallback } from '../week-10/useThrottledCallback';
import { useElementSize } from '../week-11/useElementSize';
import { offsetLabel } from '../week-12/bins';
import { CompareChart, MAX_COMPARED } from './CompareChart';
import { download, hourlyCsv, settingsTag, zonesCsv } from './csv';
import { DayChart } from './DayChart';
import {
  assumptionsOf,
  BOROUGHS,
  buildLabZones,
  buildPlace,
  carsCarryByHour,
  clockLabel,
  crossoversOf,
  dailyPeople,
  DEFAULT_SETTINGS,
  zonesInRect,
  type LabZone,
  type Metric,
} from './lab';
import { LAB_HATCH_ID, LabMap, type Tool } from './LabMap';
import { LabTable } from './LabTable';
import { count, METRICS, metricSpec, percent, readingText, shiftText } from './metrics';
import { TimeScrubber } from './TimeScrubber';
import { useLabState } from './urlState';
import { ZoneSearch } from './ZoneSearch';

const PLAY_INTERVAL_MS = 900;
const MAX_CHIPS = 10;
const OTHER_DAY: Record<DayType, DayType> = { weekday: 'weekend', weekend: 'weekday' };
const DAY_WORD: Record<DayType, string> = { weekday: 'weekday', weekend: 'weekend day' };

const SOURCES = [
  { label: 'MTA hourly subway ridership', href: 'https://data.ny.gov/d/5wq4-mkjj' },
  {
    label: 'NYC TLC trip records',
    href: 'https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page',
  },
  { label: 'TLC taxi zones', href: 'https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip' },
];

const QUICK_PICKS: { label: string; test: (z: LabZone) => boolean }[] = [
  ...BOROUGHS.filter((b) => b !== 'Staten Island').map((b) => ({
    label: b,
    test: (z: LabZone) => z.zone.borough === b,
  })),
  { label: 'Airports', test: (z: LabZone) => /airport/i.test(z.zone.zone) },
];

/** The place's day in one sentence - the answer before the chart that shows it. */
function describe(reading: ZoneReading, day: DayType, name: string, zoneCount: number) {
  const { handoff, handback } = crossoversOf(reading);
  const many = zoneCount > 1;
  const opener = `${many ? 'Taken together on' : 'On'} a typical ${DAY_WORD[day]}`;
  if (reading.kind === 'subway-all-day')
    return `${opener}, the subway carries more of ${name} than the cars every hour of the day: ${many ? 'they never hand' : 'it never hands'} over.`;
  if (reading.kind === 'cars-all-day')
    return `${opener}, taxis and Ubers carry more of ${name} than the subway every hour of the day.`;
  if (reading.kind === 'no-data') return `Nobody is recorded moving in ${name}.`;
  const takeover = handoff ? formatHour(handoff.at) : 'after 03:00';
  const back = handback
    ? `, and the subway takes ${many ? 'them' : 'it'} back at ${formatHour(handback.at)}`
    : '';
  return `${opener}, ${name} ${many ? 'hand' : 'hands'} over to the cars at ${takeover}${back}.`;
}

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName);
}

export function HandoffLab() {
  const { data, error } = useHandoffMapData();
  const [state, update] = useLabState();
  const { settings, view } = state;
  const spec = metricSpec(settings.metric);

  const { ref: mapBoxRef, size: mapSize } = useElementSize<HTMLDivElement>();
  const { ref: panelRef, size: panelSize } = useElementSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const [tool, setTool] = useState<Tool>('pick');
  const [brushEpoch, setBrushEpoch] = useState(0);
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showOtherDay, setShowOtherDay] = useState(true);
  const [copied, setCopied] = useState(false);

  // --- The data under the reader's method -----------------------------------------
  const assumptions = useMemo(
    () => (data ? assumptionsOf(settings, data) : null),
    [data, settings],
  );
  const zones = useMemo(
    () => (data && assumptions ? buildLabZones(data, assumptions) : null),
    [data, assumptions],
  );
  const readable = useMemo(() => zones?.filter((z) => z.readable) ?? [], [zones]);
  const byId = useMemo(() => new Map((zones ?? []).map((z) => [z.zone.zoneId, z])), [zones]);

  const selectedZones = useMemo(
    () =>
      state.selection.map((id) => byId.get(id)).filter((z): z is LabZone => Boolean(z?.readable)),
    [state.selection, byId],
  );
  const selected = useMemo(() => new Set(selectedZones.map((z) => z.zone.zoneId)), [selectedZones]);

  const place = useMemo(() => {
    if (!data || !assumptions || readable.length === 0) return null;
    return buildPlace(
      selectedZones.length > 0 ? selectedZones : readable,
      assumptions,
      data.measuredOccupancy,
      settings.day,
    );
  }, [data, assumptions, readable, selectedZones, settings.day]);

  const placeName = useMemo(() => {
    if (selectedZones.length === 0) return `all ${readable.length} busy zones`;
    if (selectedZones.length === 1) return selectedZones[0].zone.zone;
    const boroughs = new Set(selectedZones.map((z) => z.zone.borough));
    return boroughs.size === 1
      ? `these ${selectedZones.length} ${[...boroughs][0]} zones`
      : `these ${selectedZones.length} zones`;
  }, [selectedZones, readable.length]);

  const fillOf = useCallback(
    (zoneId: number) => {
      const zone = byId.get(zoneId);
      return zone ? spec.fill(zone, settings) : null;
    },
    [byId, spec, settings],
  );

  const carsSeries = useMemo(
    () => (zones ? carsCarryByHour(zones, settings.day) : []),
    [zones, settings.day],
  );

  // --- Changing things ----------------------------------------------------------
  const setSetting = useCallback(
    <K extends keyof typeof settings>(key: K, value: (typeof settings)[K]) =>
      update((s) => ({ ...s, settings: { ...s.settings, [key]: value } })),
    [update],
  );
  const setHour = useCallback((hour: number) => setSetting('hour', hour), [setSetting]);

  /** Any selection change not made by the area brush clears the brush rectangle. */
  const setSelection = useCallback(
    (change: (ids: number[]) => number[]) => {
      update((s) => ({ ...s, selection: change(s.selection) }));
      setBrushEpoch((e) => e + 1);
    },
    [update],
  );
  const toggleZone = useCallback(
    (id: number) =>
      setSelection((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])),
    [setSelection],
  );

  const onArea = useThrottledCallback((rect: FeetRect | null) => {
    if (!rect || !zones) return;
    const ids = zonesInRect(zones, rect).map((z) => z.zone.zoneId);
    update((s) => ({ ...s, selection: ids }));
  }, 80);

  // The clock plays an hour at a time, wrapping at the end of the day.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(
      () =>
        update((s) => ({
          ...s,
          settings: { ...s.settings, hour: (s.settings.hour + 1) % 24 },
        })),
      PLAY_INTERVAL_MS,
    );
    return () => window.clearInterval(timer);
  }, [playing, update]);

  // Keyboard: arrows step the clock, space plays, slash finds a zone.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        const step = event.key === 'ArrowRight' ? 1 : -1;
        update((s) => ({
          ...s,
          settings: { ...s.settings, hour: (s.settings.hour + step + 24) % 24 },
        }));
      } else if (event.key === ' ') {
        // Space on a focused button or link presses it; only play when nothing is.
        if (event.target instanceof HTMLElement && ['BUTTON', 'A'].includes(event.target.tagName))
          return;
        event.preventDefault();
        setPlaying((p) => !p);
      } else if (event.key === '/') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [update]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const occupancy = settings.occupancy ?? data?.measuredOccupancy ?? 1;
  const tag = settingsTag(settings, occupancy);

  const saveMap = () => {
    if (!svgRef.current) return;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.querySelector('.brush-overlay')?.remove();
    const source = new XMLSerializer().serializeToString(clone);
    download(
      `nyc-handoff-map_${settings.metric}_${settings.day}_${String(settings.hour).padStart(2, '0')}h_${tag}.svg`,
      source,
      'image/svg+xml',
    );
  };

  // --- What the panel reports -----------------------------------------------------
  const reading = place?.readings[settings.day] ?? null;
  const otherReading = place?.readings[OTHER_DAY[settings.day]] ?? null;
  const atHour = reading?.hours[hourOffset(settings.hour)] ?? null;
  const busiest = reading
    ? reading.hours.reduce((best, entry) => (entry.total > best.total ? entry : best))
    : null;
  const totals = reading ? dailyPeople(reading) : null;
  const weekendShift =
    place &&
    place.readings.weekday.handoffOffset !== null &&
    place.readings.weekend.handoffOffset !== null
      ? place.readings.weekend.handoffOffset - place.readings.weekday.handoffOffset
      : null;

  const compareView = view === 'compare' && selectedZones.length >= 2;
  const compared = selectedZones.slice(0, MAX_COMPARED).map((z) => ({
    id: z.zone.zoneId,
    name: z.zone.zone,
    reading: z.readings[settings.day],
  }));

  const mapWidth = mapSize.width;
  const mapHeight = Math.min(Math.max(mapWidth * 0.95, 340), 640);
  const highlightedId = highlight ?? hover?.id ?? null;
  const hoverZone = hover ? byId.get(hover.id) : undefined;

  return (
    <div className="h-full w-full overflow-y-auto bg-gray-50">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <p className="text-[11px] font-semibold tracking-[0.35em] text-gray-500 uppercase">
          Week 13 · The Handoff Lab
        </p>

        {/* ---- The question, as a sentence the reader completes ---------------------- */}
        <section className="mt-3 rounded-lg border border-gray-200 bg-white p-5 sm:p-6">
          <h1 className="text-xl font-semibold text-gray-900">Ask New York your own question</h1>
          <p className="mt-1 max-w-3xl text-sm text-gray-600">
            Every subway entry and every taxi, Uber and Lyft pickup in June 2025, by zone and hour.
            Choose what the map shows and when, build any place out of zones, change how the
            counting is done, and take the answer with you as a link or a spreadsheet.
          </p>
          {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 text-base text-gray-800">
            <span>Colour each zone by</span>
            <label className="sr-only" htmlFor="lab-metric">
              What the map shows
            </label>
            <select
              id="lab-metric"
              value={settings.metric}
              onChange={(event) => setSetting('metric', event.target.value as Metric)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1 font-semibold text-gray-900 focus:border-gray-900 focus:outline-none"
            >
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            {spec.usesDay ? (
              <>
                <span>on a typical</span>
                <div
                  className="inline-flex rounded-md border border-gray-300 p-0.5"
                  role="group"
                  aria-label="Kind of day"
                >
                  {(['weekday', 'weekend'] as const).map((day) => (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={settings.day === day}
                      onClick={() => setSetting('day', day)}
                      className={`rounded px-2.5 py-0.5 text-sm font-medium ${
                        settings.day === day
                          ? 'bg-gray-900 text-white'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {day === 'weekday' ? 'weekday' : 'weekend day'}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <span>(weekday against weekend)</span>
            )}
            {spec.usesHour && (
              <>
                <span>at</span>
                <span className="rounded-md bg-gray-900 px-2 py-0.5 font-semibold text-white tabular-nums">
                  {clockLabel(settings.hour)}
                </span>
              </>
            )}
          </div>

          <details className="group mt-3 text-sm text-gray-600">
            <summary className="cursor-pointer text-gray-500 select-none hover:text-gray-900">
              Method: subway riders from a {CATCHMENT_LABEL[settings.catchment].toLowerCase()}, cars
              at {occupancy.toFixed(2)} people per trip
              <span className="ml-1 text-gray-400 group-open:hidden">· change</span>
            </summary>
            <div className="mt-3 grid gap-4 rounded-md bg-gray-50 p-4 sm:grid-cols-2">
              <fieldset>
                <legend className="text-xs font-medium text-gray-700">
                  Which zone a subway rider belongs to
                </legend>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CATCHMENTS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={settings.catchment === c}
                      onClick={() => setSetting('catchment', c)}
                      className={`rounded-md border px-2.5 py-1 text-xs ${
                        settings.catchment === c
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : 'border-gray-300 bg-white text-gray-700 hover:border-gray-500'
                      }`}
                    >
                      {CATCHMENT_LABEL[c]}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-gray-500">{CATCHMENT_NOTE[settings.catchment]}</p>
              </fieldset>
              <div>
                <label htmlFor="lab-occupancy" className="text-xs font-medium text-gray-700">
                  People per taxi or Uber trip:{' '}
                  <span className="tabular-nums">{occupancy.toFixed(2)}</span>
                </label>
                <input
                  id="lab-occupancy"
                  type="range"
                  min={OCCUPANCY_RANGE.min}
                  max={OCCUPANCY_RANGE.max}
                  step={OCCUPANCY_RANGE.step}
                  value={occupancy}
                  onChange={(event) => setSetting('occupancy', Number(event.target.value))}
                  className="mt-1.5 w-full accent-gray-900"
                />
                <p className="mt-1 text-xs text-gray-500">
                  {settings.occupancy === null ? (
                    `The measured mean on yellow-cab trips that record a count. Uber and Lyft borrow it.`
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSetting('occupancy', null)}
                      className="underline underline-offset-2 hover:text-gray-900"
                    >
                      Back to the measured {data?.measuredOccupancy.toFixed(2)}
                    </button>
                  )}
                </p>
              </div>
            </div>
          </details>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={copyLink}
              className="rounded-md bg-gray-900 px-3 py-1.5 font-medium text-white hover:bg-gray-700"
            >
              {copied ? 'Link copied' : 'Copy a link to this view'}
            </button>
            <button
              type="button"
              onClick={saveMap}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-gray-700 hover:border-gray-900 hover:text-gray-900"
            >
              Save the map (SVG)
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                update(() => ({ settings: DEFAULT_SETTINGS, selection: [], view: 'combined' }));
                setBrushEpoch((e) => e + 1);
              }}
              className="px-2 py-1.5 text-gray-500 underline underline-offset-2 hover:text-gray-900"
            >
              Start over
            </button>
            <span className="ml-auto hidden text-xs text-gray-400 md:inline">
              Keys: ← → step the hour · space plays · / finds a zone
            </span>
          </div>
        </section>

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {/* ---- The map --------------------------------------------------------- */}
          <section className="rounded-lg border border-gray-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-md border border-gray-300 p-0.5"
                role="group"
                aria-label="Map tool"
              >
                {(
                  [
                    ['pick', 'Click zones'],
                    ['area', 'Drag an area'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={tool === key}
                    onClick={() => setTool(key)}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${
                      tool === key ? 'bg-gray-900 text-white' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="min-w-48 flex-1">
                {zones && (
                  <ZoneSearch
                    zones={zones}
                    selected={selected}
                    onToggle={toggleZone}
                    inputRef={searchRef}
                  />
                )}
              </div>
            </div>

            <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-600">
              {spec.legend.map((item) => (
                <li key={item.label} className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-gray-300"
                    style={{ backgroundColor: item.fill }}
                  />
                  {item.label}
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <svg width={10} height={10} aria-hidden="true">
                  <rect width={10} height={10} fill={`url(#${LAB_HATCH_ID})`} stroke="#e1e0d9" />
                </svg>
                Too few trips, or parkland
              </li>
            </ul>

            <div ref={mapBoxRef} className="relative mt-2 w-full" style={{ height: mapHeight }}>
              {data && zones && mapWidth > 0 && (
                <LabMap
                  outlines={data.outlines}
                  zones={zones}
                  width={mapWidth}
                  height={mapHeight}
                  fillOf={fillOf}
                  selected={selected}
                  highlightedId={highlightedId}
                  tool={tool}
                  brushEpoch={brushEpoch}
                  onArea={onArea}
                  onPick={toggleZone}
                  onHover={(id, at) => setHover(id === null || !at ? null : { id, ...at })}
                  svgRef={svgRef}
                />
              )}
              {!data && !error && (
                <p className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">
                  Loading 25 million trips’ worth of counts…
                </p>
              )}
              {hover && hoverZone && (
                <div
                  className="pointer-events-none absolute z-10 w-60 rounded-md border border-gray-200 bg-white/95 px-3 py-2 text-[11px] shadow-sm"
                  style={{
                    left: Math.min(hover.x + 14, Math.max(mapWidth - 250, 0)),
                    top: Math.max(hover.y - 12, 0),
                  }}
                >
                  <div className="font-semibold text-gray-900">{hoverZone.zone.zone}</div>
                  <div className="text-gray-500">{hoverZone.zone.borough}</div>
                  <div className="mt-1 font-medium text-gray-900">
                    {spec.text(hoverZone, settings)}
                  </div>
                  {hoverZone.readable && (
                    <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 text-gray-600">
                      <dt>Weekday handoff</dt>
                      <dd className="text-right tabular-nums">
                        {readingText(hoverZone.readings.weekday)}
                      </dd>
                      <dt>Weekend handoff</dt>
                      <dd className="text-right tabular-nums">
                        {readingText(hoverZone.readings.weekend)}
                      </dd>
                    </dl>
                  )}
                  <div className="mt-1 text-gray-400">
                    {!hoverZone.readable
                      ? hoverZone.park
                        ? 'Parkland: the walk circles credit it with nearby stations, so it isn’t read'
                        : 'Too few trips to read reliably'
                      : tool === 'pick'
                        ? selected.has(hoverZone.zone.zoneId)
                          ? 'Click to take it out of your place'
                          : 'Click to add it to your place'
                        : 'Drag a rectangle to make it your place'}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3">
              <TimeScrubber
                series={carsSeries}
                total={readable.length}
                hour={settings.hour}
                onHour={setHour}
                playing={playing}
                onTogglePlay={() => setPlaying((p) => !p)}
                inactive={!spec.usesHour}
                width={Math.max(mapWidth, 200)}
              />
              <p className="mt-1 text-[11px] text-gray-500">
                {spec.usesHour
                  ? `The clock. Each bar is how many of the ${readable.length} busy zones the cars carry that hour, on a typical ${DAY_WORD[settings.day]}. Drag across it, or press play.`
                  : 'This question covers the whole night, so the clock only moves the charts.'}
              </p>
            </div>
          </section>

          {/* ---- The reader's place ---------------------------------------------- */}
          <section className="rounded-lg border border-gray-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xs font-semibold tracking-wider text-gray-500 uppercase">
                Your place
              </h2>
              {selectedZones.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelection(() => [])}
                  className="text-xs text-gray-500 underline underline-offset-2 hover:text-gray-900"
                >
                  Clear, back to the whole city
                </button>
              )}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5" aria-live="polite">
              {selectedZones.length === 0 ? (
                <p className="text-sm text-gray-600">
                  The whole city for now. Click zones on the map, drag an area, search, or start
                  from:
                </p>
              ) : (
                <>
                  {selectedZones.slice(0, MAX_CHIPS).map((z) => (
                    <button
                      key={z.zone.zoneId}
                      type="button"
                      onClick={() => toggleZone(z.zone.zoneId)}
                      onMouseEnter={() => setHighlight(z.zone.zoneId)}
                      onMouseLeave={() => setHighlight(null)}
                      onFocus={() => setHighlight(z.zone.zoneId)}
                      onBlur={() => setHighlight(null)}
                      aria-label={`Remove ${z.zone.zone}`}
                      className="rounded-full border border-gray-300 bg-gray-50 px-2.5 py-0.5 text-xs text-gray-700 hover:border-gray-600"
                    >
                      {z.zone.zone} <span aria-hidden="true">×</span>
                    </button>
                  ))}
                  {selectedZones.length > MAX_CHIPS && (
                    <span className="px-1 py-0.5 text-xs text-gray-500">
                      +{selectedZones.length - MAX_CHIPS} more
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_PICKS.map((pick) => (
                <button
                  key={pick.label}
                  type="button"
                  onClick={() =>
                    setSelection(() => readable.filter(pick.test).map((z) => z.zone.zoneId))
                  }
                  className="rounded-md border border-dashed border-gray-300 px-2 py-0.5 text-xs text-gray-600 hover:border-gray-600 hover:text-gray-900"
                >
                  {pick.label}
                </button>
              ))}
            </div>

            {reading && place && (
              <>
                <p className="mt-4 text-base leading-snug text-gray-900">
                  {describe(reading, settings.day, placeName, place.zones.length)}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-md bg-gray-50 px-3 py-2">
                    <dt className="text-[11px] text-gray-500">At {clockLabel(settings.hour)}</dt>
                    <dd className="font-semibold text-gray-900 tabular-nums">
                      {atHour && atHour.total > 0 ? `${percent(atHour.shares.subway)} subway` : '-'}
                    </dd>
                    <dd className="text-[11px] text-gray-500 tabular-nums">
                      of {count(atHour?.total ?? 0)} people
                    </dd>
                  </div>
                  <div className="rounded-md bg-gray-50 px-3 py-2">
                    <dt className="text-[11px] text-gray-500">How sure</dt>
                    <dd className="font-semibold text-gray-900 tabular-nums">
                      {!place.spread.consistent
                        ? 'Depends on method'
                        : place.spread.earliest === null || place.spread.latest === null
                          ? 'Same answer every way'
                          : `${offsetLabel(place.spread.earliest)}–${offsetLabel(place.spread.latest)}`}
                    </dd>
                    <dd className="text-[11px] text-gray-500">across all six method settings</dd>
                  </div>
                  <div className="rounded-md bg-gray-50 px-3 py-2">
                    <dt className="text-[11px] text-gray-500">Weekends</dt>
                    <dd className="font-semibold text-gray-900">
                      {weekendShift === null ? 'No shift to read' : shiftText(weekendShift)}
                    </dd>
                    <dd className="text-[11px] text-gray-500">handoff vs weekdays</dd>
                  </div>
                  <div className="rounded-md bg-gray-50 px-3 py-2">
                    <dt className="text-[11px] text-gray-500">Busiest hour</dt>
                    <dd className="font-semibold text-gray-900 tabular-nums">
                      {busiest ? clockLabel(busiest.hour) : '-'}
                    </dd>
                    <dd className="text-[11px] text-gray-500 tabular-nums">
                      {count(busiest?.total ?? 0)} people
                    </dd>
                  </div>
                </dl>
                {totals && totals.total > 0 && (
                  <div className="mt-3">
                    <div className="flex h-2.5 overflow-hidden rounded-full" aria-hidden="true">
                      {MODE_SERIES.map((series) => (
                        <div
                          key={series.key}
                          style={{
                            width: `${(totals[series.key] / totals.total) * 100}%`,
                            backgroundColor: series.fill,
                          }}
                          className="border-r-2 border-white last:border-r-0"
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-gray-600 tabular-nums">
                      Over a {DAY_WORD[settings.day]}: {count(totals.total)} people.{' '}
                      {MODE_SERIES.map(
                        (series) => `${series.label} ${percent(totals[series.key] / totals.total)}`,
                      ).join(' · ')}
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <div
                    className="inline-flex rounded-md border border-gray-300 p-0.5"
                    role="group"
                    aria-label="Chart"
                  >
                    {(
                      [
                        ['combined', 'As one place'],
                        ['compare', 'Zone by zone'],
                      ] as const
                    ).map(([key, label]) => {
                      const disabled = key === 'compare' && selectedZones.length < 2;
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={disabled}
                          aria-pressed={(key === 'compare') === compareView}
                          onClick={() => update((s) => ({ ...s, view: key }))}
                          title={disabled ? 'Pick two or more zones to compare them' : undefined}
                          className={`rounded px-2.5 py-1 text-xs font-medium ${
                            (key === 'compare') === compareView
                              ? 'bg-gray-900 text-white'
                              : 'text-gray-600 hover:text-gray-900 disabled:text-gray-300'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  {!compareView && (
                    <label className="flex items-center gap-1.5 text-xs text-gray-700">
                      <input
                        type="checkbox"
                        checked={showOtherDay}
                        onChange={(event) => setShowOtherDay(event.target.checked)}
                      />
                      Overlay {OTHER_DAY[settings.day] === 'weekend' ? 'weekends' : 'weekdays'}{' '}
                      <svg width={22} height={6} aria-hidden="true">
                        <line
                          x1={0}
                          x2={22}
                          y1={3}
                          y2={3}
                          stroke="#0b0b0b"
                          strokeWidth={2}
                          strokeDasharray="5 3"
                        />
                      </svg>
                    </label>
                  )}
                </div>

                <div ref={panelRef} className="mt-2 w-full">
                  {panelSize.width > 0 &&
                    (compareView ? (
                      <>
                        <CompareChart
                          zones={compared}
                          hour={settings.hour}
                          onHour={setHour}
                          highlightedId={highlightedId}
                          onHighlight={setHighlight}
                          width={panelSize.width}
                          height={250}
                        />
                        {selectedZones.length > MAX_COMPARED && (
                          <p className="mt-1 text-[11px] text-gray-500">
                            Showing the first {MAX_COMPARED} of {selectedZones.length}. For more,
                            read them as one place.
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-x-3 text-[11px] text-gray-600">
                          {MODE_SERIES.map((series) => (
                            <span key={series.key} className="flex items-center gap-1">
                              <span
                                aria-hidden="true"
                                className="inline-block h-2 w-2 rounded-full"
                                style={{ backgroundColor: series.fill }}
                              />
                              {series.label}
                            </span>
                          ))}
                          <span className="text-gray-400">share of people each hour</span>
                        </div>
                        <DayChart
                          reading={reading}
                          compare={showOtherDay ? otherReading : null}
                          compareLabel={
                            OTHER_DAY[settings.day] === 'weekend' ? 'Weekends' : 'Weekdays'
                          }
                          hour={settings.hour}
                          onHour={setHour}
                          width={panelSize.width}
                          height={230}
                        />
                      </>
                    ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    download(
                      `nyc-handoff-hourly_${selectedZones.length === 0 ? 'all-busy-zones' : `${selectedZones.length}-zones`}_${tag}.csv`,
                      hourlyCsv(
                        place,
                        selectedZones.length === 0 ? 'All busy zones' : 'Your place',
                        occupancy,
                        settings,
                      ),
                    )
                  }
                  className="mt-3 rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-700 hover:border-gray-900 hover:text-gray-900"
                >
                  Download this place’s hourly counts (CSV)
                </button>
              </>
            )}
          </section>
        </div>

        {/* ---- Every number, as text ----------------------------------------------- */}
        <section className="mt-5 rounded-lg border border-gray-200 bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-gray-900">Every busy zone</h2>
          <p className="mt-0.5 mb-3 text-xs text-gray-500">
            The map’s current value and both handoffs for each zone. Sort by any column; check a row
            to add it to your place.
          </p>
          {zones && (
            <LabTable
              zones={readable}
              spec={spec}
              settings={settings}
              selected={selected}
              onToggle={toggleZone}
              highlightedId={highlightedId}
              onHighlight={setHighlight}
              onExport={(rows) =>
                download(
                  `nyc-handoff-zones_${settings.metric}_${settings.day}_${tag}.csv`,
                  zonesCsv(rows, spec, settings, occupancy),
                )
              }
            />
          )}
        </section>

        <footer className="mt-6 max-w-3xl text-xs leading-relaxed text-gray-500">
          <p>
            <span className="font-medium text-gray-700">How to read it.</span> “Carries” means
            carries more of the people moving among these three modes: walking, cycling, buses and
            private cars aren’t in the data. The subway counts people entering a station, so a place
            people ride home <em>to</em> looks quieter than it is. The handoff is the last time in
            the day (04:00 to 04:00) that the subway’s share falls to half or below. Times between
            hours are interpolated: read them to the quarter hour. Zones with fewer than 2,000
            weekday trips, and three large parks, are hatched rather than read. Fridays are left
            out.
          </p>
          <p className="mt-2">
            Data:{' '}
            {SOURCES.map((source, index) => (
              <span key={source.href}>
                {index > 0 && ' · '}
                <a href={source.href} target="_blank" rel="noreferrer" className="underline">
                  {source.label}
                </a>
              </span>
            ))}
            . The story behind this lab is{' '}
            <a href="?example=11" className="underline">
              Week 11
            </a>
            ; the weekend crossfilter is{' '}
            <a href="?example=12" className="underline">
              Week 12
            </a>
            .
          </p>
        </footer>
      </div>
    </div>
  );
}
