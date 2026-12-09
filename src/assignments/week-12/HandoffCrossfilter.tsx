import { useCallback, useMemo, useState } from 'react';
import { median } from 'd3-array';
import { MAP_CLASSES } from '../week-08/assumptions';
import { useHandoffMapData } from '../week-08/useHandoffMapData';
import type { FeetRect } from '../week-10/renderBrushOverlay';
import { useElementSize } from '../week-11/useElementSize';
import { maxBinCount, offsetLabel } from './bins';
import { HandoffHistogram } from './HandoffHistogram';
import {
  buildRecords,
  filterExcept,
  isFiltered,
  NO_FILTERS,
  type FilterKey,
  type Filters,
  type Window,
  type ZoneRecord,
} from './model';
import { COLOUR_MODES, NO_SHIFT_FILL, recordFill, SHIFT_BINS, type ColourMode } from './shiftScale';
import { ZoneMap } from './ZoneMap';
import { ZoneTable } from './ZoneTable';

const HISTOGRAM_HEIGHT = 168;
const NO_EPOCHS: Record<FilterKey, number> = { weekday: 0, weekend: 0, region: 0 };

const DAYS = [
  { day: 'weekday', label: 'Weekdays', note: 'Monday–Thursday' },
  { day: 'weekend', label: 'Weekends', note: 'Saturday–Sunday' },
] as const;

const SOURCES = [
  { label: 'MTA hourly subway ridership', href: 'https://data.ny.gov/d/5wq4-mkjj' },
  {
    label: 'NYC TLC trip records',
    href: 'https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page',
  },
  { label: 'TLC taxi zones', href: 'https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip' },
];

const windowText = ([from, to]: Window) => `${offsetLabel(from)}–${offsetLabel(to)}`;

function shiftSummary(minutes: number) {
  const rounded = Math.round(Math.abs(minutes));
  return `${rounded} minutes ${minutes < 0 ? 'earlier' : 'later'}`;
}

export function HandoffCrossfilter() {
  const { data, error } = useHandoffMapData();
  const { ref: mapRef, size: mapSize } = useElementSize<HTMLDivElement>();
  const { ref: histogramRef, size: histogramSize } = useElementSize<HTMLDivElement>();

  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  // Clearing a filter from a chip or button has to clear the brush that drew it too;
  // bumping that brush's epoch remounts it empty.
  const [epochs, setEpochs] = useState(NO_EPOCHS);
  const [mode, setMode] = useState<ColourMode>('shift');
  const [hover, setHover] = useState<{ zoneId: number; x: number; y: number } | null>(null);
  const [tableHighlight, setTableHighlight] = useState<number | null>(null);

  const records = useMemo(() => (data ? buildRecords(data) : null), [data]);
  const byId = useMemo(
    () => (records ? new Map(records.map((r) => [r.zone.zoneId, r])) : null),
    [records],
  );

  const setFilter = useCallback(
    <K extends FilterKey>(key: K, value: Filters[K]) =>
      setFilters((current) => ({ ...current, [key]: value })),
    [],
  );
  const onWeekday = useCallback((w: Window | null) => setFilter('weekday', w), [setFilter]);
  const onWeekend = useCallback((w: Window | null) => setFilter('weekend', w), [setFilter]);
  const onRegion = useCallback((r: FeetRect | null) => setFilter('region', r), [setFilter]);
  const windowHandlers = { weekday: onWeekday, weekend: onWeekend };

  const clear = (key: FilterKey) => {
    setFilter(key, null);
    setEpochs((current) => ({ ...current, [key]: current[key] + 1 }));
  };
  const clearAll = () => {
    setFilters(NO_FILTERS);
    setEpochs((current) => ({
      weekday: current.weekday + 1,
      weekend: current.weekend + 1,
      region: current.region + 1,
    }));
  };

  // The crossfilter: each view gets the records passing every filter but its own.
  const views = useMemo(() => {
    if (!records) return null;
    const mapKept = filterExcept(records, filters, 'region');
    return {
      weekday: filterExcept(records, filters, 'weekday'),
      weekend: filterExcept(records, filters, 'weekend'),
      table: filterExcept(records, filters, null),
      mapKept:
        filters.weekday || filters.weekend ? new Set(mapKept.map((r) => r.zone.zoneId)) : null,
    };
  }, [records, filters]);

  const maxCount = useMemo(
    () =>
      records ? Math.max(maxBinCount(records, 'weekday'), maxBinCount(records, 'weekend')) : 1,
    [records],
  );

  const fillOf = useCallback(
    (zoneId: number) => {
      const record = byId?.get(zoneId);
      return record ? recordFill(record, mode) : null;
    },
    [byId, mode],
  );

  // The headline, from the whole city regardless of filters.
  const headline = useMemo(() => {
    if (!records) return null;
    const shifts = records.map((r) => r.shift).filter((s): s is number => s !== null);
    return {
      both: shifts.length,
      earlier: shifts.filter((s) => s < -0.25).length,
      later: shifts.filter((s) => s > 0.25).length,
      medianMinutes: (median(shifts) ?? 0) * 60,
    };
  }, [records]);

  // Medians of whatever passes the filters, so a brush on the map reads as "here,
  // weekends come this much earlier".
  const selectionSummary = useMemo(() => {
    if (!views || !isFiltered(filters)) return null;
    const shifts = views.table.map((r) => r.shift).filter((s): s is number => s !== null);
    return {
      count: views.table.length,
      medianMinutes: shifts.length > 0 ? (median(shifts) ?? 0) * 60 : null,
    };
  }, [views, filters]);

  const highlightedId = tableHighlight ?? hover?.zoneId ?? null;
  const hoverRecord: ZoneRecord | undefined = hover ? byId?.get(hover.zoneId) : undefined;
  const mapWidth = mapSize.width;
  const mapHeight = Math.min(Math.max(mapWidth * 0.95, 360), 640);

  const chips: { key: FilterKey; text: string }[] = [
    ...(filters.weekday
      ? [{ key: 'weekday' as const, text: `Weekday ${windowText(filters.weekday)}` }]
      : []),
    ...(filters.weekend
      ? [{ key: 'weekend' as const, text: `Weekend ${windowText(filters.weekend)}` }]
      : []),
    ...(filters.region ? [{ key: 'region' as const, text: 'Map area' }] : []),
  ];

  return (
    <div className="h-full w-full overflow-y-auto bg-gray-50">
      <div className="mx-auto max-w-7xl px-6 py-8">
        <p className="text-[11px] font-semibold tracking-[0.35em] text-gray-500 uppercase">
          Week 12 · Project V4
        </p>

        <section className="mt-3 rounded-lg border border-gray-200 bg-white p-6">
          <h1 className="max-w-4xl text-lg leading-snug font-semibold text-gray-900">
            {headline
              ? `At weekends the cars take New York earlier: ${headline.earlier} of ${headline.both} zones hand over sooner, a median of ${shiftSummary(headline.medianMinutes)}`
              : error
                ? 'Could not load the rhythm cube'
                : 'Loading the handoff data...'}
          </h1>
          <p className="mt-2 max-w-4xl text-xs leading-relaxed text-gray-600">
            Every busy taxi zone’s weekday and weekend handoff - the last time each night the subway
            carries less than half of the people moving - in three linked views.{' '}
            <span className="font-medium text-gray-800">Drag across a histogram</span> to keep only
            the zones that hand over in that window;{' '}
            <span className="font-medium text-gray-800">drag a rectangle on the map</span> to keep
            only the zones inside it. Each view is filtered by the others but not by itself, so you
            always see what you are choosing from.
          </p>
          {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div
              className="inline-flex rounded-md border border-gray-300 p-0.5"
              role="group"
              aria-label="Colour the map by"
            >
              {COLOUR_MODES.map((option) => (
                <button
                  key={option.mode}
                  type="button"
                  onClick={() => setMode(option.mode)}
                  aria-pressed={mode === option.mode}
                  className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                    mode === option.mode
                      ? 'bg-gray-900 text-white'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2" aria-live="polite">
              {chips.length === 0 ? (
                <span className="text-xs text-gray-400">No filters</span>
              ) : (
                <>
                  {chips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => clear(chip.key)}
                      className="rounded-full border border-gray-300 bg-gray-50 px-2.5 py-0.5 text-xs text-gray-700 hover:border-gray-500"
                      aria-label={`Remove filter: ${chip.text}`}
                    >
                      {chip.text} <span aria-hidden="true">×</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-xs text-gray-500 underline underline-offset-2 hover:text-gray-900"
                  >
                    Clear all
                  </button>
                </>
              )}
              {selectionSummary && (
                <span className="text-xs text-gray-600">
                  {selectionSummary.count} zones
                  {selectionSummary.medianMinutes !== null &&
                    ` · weekends ${
                      Math.abs(selectionSummary.medianMinutes) < 15
                        ? 'about the same'
                        : shiftSummary(selectionSummary.medianMinutes)
                    } (median)`}
                </span>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div>
              <MapLegend mode={mode} />
              <div ref={mapRef} className="relative mt-2 w-full" style={{ height: mapHeight }}>
                {data && records && views && mapWidth > 0 && (
                  <ZoneMap
                    outlines={data.outlines}
                    records={records}
                    width={mapWidth}
                    height={mapHeight}
                    fillOf={fillOf}
                    kept={views.mapKept}
                    region={filters.region}
                    regionEpoch={epochs.region}
                    onRegion={onRegion}
                    highlightedId={highlightedId}
                    onHover={(zoneId, at) =>
                      setHover(zoneId === null || !at ? null : { zoneId, ...at })
                    }
                  />
                )}
                {hover && hoverRecord && (
                  <div
                    className="pointer-events-none absolute z-10 w-56 rounded-md border border-gray-200 bg-white/95 px-3 py-2 text-[11px] shadow-sm"
                    style={{
                      left: Math.min(hover.x + 14, Math.max(mapWidth - 230, 0)),
                      top: Math.max(hover.y - 12, 0),
                    }}
                  >
                    <div className="font-semibold text-gray-900">{hoverRecord.zone.zone}</div>
                    <div className="text-gray-500">{hoverRecord.zone.borough}</div>
                    <TooltipRows record={hoverRecord} />
                  </div>
                )}
              </div>
              <p className="mt-1 text-[11px] text-gray-500">
                A zone is in the map area when its centre is. Hatched zones are too quiet to read,
                or parkland.
              </p>
            </div>

            <div ref={histogramRef} className="flex flex-col gap-4">
              {views &&
                records &&
                histogramSize.width > 0 &&
                DAYS.map(({ day, label, note }) => {
                  const filteredData = views[day];
                  const never = filteredData.filter((r) => r[day].kind === 'subway-all-day').length;
                  const cars = filteredData.filter((r) => r[day].kind === 'cars-all-day').length;
                  return (
                    <div key={day}>
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="text-sm font-semibold text-gray-900">
                          {label} <span className="font-normal text-gray-500">{note}</span>
                        </h2>
                        {filters[day] && (
                          <button
                            type="button"
                            onClick={() => clear(day)}
                            className="text-xs text-gray-500 underline underline-offset-2 hover:text-gray-900"
                          >
                            Clear {windowText(filters[day]!)}
                          </button>
                        )}
                      </div>
                      <HandoffHistogram
                        day={day}
                        data={records}
                        filteredData={filteredData}
                        maxCount={maxCount}
                        window={filters[day]}
                        windowEpoch={epochs[day]}
                        onWindow={windowHandlers[day]}
                        width={histogramSize.width}
                        height={HISTOGRAM_HEIGHT}
                      />
                      <p className="text-[11px] text-gray-500">
                        Not on the axis: {never} never hand over (subway all day), {cars} are cars
                        all day.
                      </p>
                    </div>
                  );
                })}
              <p className="text-[11px] leading-relaxed text-gray-500">
                Grey bars are every busy zone; blue bars are the zones passing the other filters.
                Both histograms share one count scale. Keyboard: Tab to a bar and press Enter to
                filter to its half hour.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <h2 className="text-sm font-semibold text-gray-900">The zones</h2>
            {views && records && (
              <ZoneTable
                filteredData={views.table}
                total={records.length}
                highlightedId={highlightedId}
                onHighlight={setTableHighlight}
              />
            )}
          </div>

          <p className="mt-5 max-w-4xl text-[11px] leading-relaxed text-gray-500">
            <span className="font-medium text-gray-700">How to read the shift.</span> A zone’s
            handoff is the <em>last</em> time in its day that the subway falls below half. A few
            zones show shifts of many hours: at weekends the subway loses them at dawn and never
            gets them back, so their weekend handoff is a morning time. That is what the data says
            under this definition, not a glitch - the table sorts them to the top. Read under the
            Week 11 story’s settings: riders from a quarter-mile walk around each station, cars at
            the measured occupancy, parkland left out.
          </p>
        </section>

        <p className="mt-3 text-xs text-gray-500">
          June 2025. Built from{' '}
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

function TooltipRows({ record }: { record: ZoneRecord }) {
  const text = (day: 'weekday' | 'weekend') => {
    const reading = record[day];
    if (reading.kind === 'subway-all-day') return 'never (subway)';
    if (reading.kind === 'cars-all-day') return 'never (cars)';
    return reading.handoffOffset === null ? '-' : offsetLabel(reading.handoffOffset);
  };
  return (
    <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-gray-700">
      <dt>Weekday</dt>
      <dd className="text-right font-semibold tabular-nums">{text('weekday')}</dd>
      <dt>Weekend</dt>
      <dd className="text-right font-semibold tabular-nums">{text('weekend')}</dd>
      {record.shift !== null && (
        <>
          <dt>Shift</dt>
          <dd className="text-right tabular-nums">
            {Math.round(Math.abs(record.shift) * 60)} min {record.shift < 0 ? 'earlier' : 'later'}
          </dd>
        </>
      )}
    </dl>
  );
}

function MapLegend({ mode }: { mode: ColourMode }) {
  const items =
    mode === 'shift'
      ? [
          ...SHIFT_BINS.map((bin) => ({ key: bin.label, label: bin.label, fill: bin.fill })),
          { key: 'none', label: 'Hands over only one kind of day', fill: NO_SHIFT_FILL },
        ]
      : MAP_CLASSES.filter((spec) => spec.key !== 'too-quiet').map((spec) => ({
          key: spec.key,
          label: spec.label,
          fill: spec.fill,
        }));
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-600">
      {mode === 'shift' && <span className="text-gray-500">Weekend vs weekday:</span>}
      {items.map((item) => (
        <span key={item.key} className="flex items-center gap-1.5">
          <span
            className="inline-block h-3 w-3 rounded-sm border border-gray-300"
            style={{ backgroundColor: item.fill }}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}
