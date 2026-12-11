import { useMemo, useState } from 'react';
import type { DayType } from '../week-06/cube';
import type { ZoneReading } from '../week-08/assumptions';
import { BOROUGHS, dailyPeople, type LabSettings, type LabZone } from './lab';
import { count, readingText, shiftText, type MetricSpec } from './metrics';

type SortKey = 'zone' | 'borough' | 'metric' | 'weekday' | 'weekend' | 'shift' | 'people';

export interface LabTableProps {
  zones: LabZone[];
  spec: MetricSpec;
  settings: LabSettings;
  selected: Set<number>;
  onToggle: (zoneId: number) => void;
  highlightedId: number | null;
  onHighlight: (zoneId: number | null) => void;
  onExport: (rows: LabZone[]) => void;
}

/** "Never" sorts just past either end of the night, as in Weeks 8 and 12. */
function readingSortValue(reading: ZoneReading) {
  if (reading.kind === 'subway-all-day') return 26;
  if (reading.kind === 'cars-all-day') return -2;
  return reading.handoffOffset ?? 25;
}

/**
 * Every number on the map, as text - the page's table view, and the place to look a
 * value up exactly. It is filtered by its own search box and borough menu rather than
 * by the map, so the reader can always get back to any zone; its first column is the
 * same selection the map and search build. "Download" exports exactly the rows shown.
 */
export function LabTable({
  zones,
  spec,
  settings,
  selected,
  onToggle,
  highlightedId,
  onHighlight,
  onExport,
}: LabTableProps) {
  const [filter, setFilter] = useState('');
  const [borough, setBorough] = useState<string>('all');
  const [onlySelected, setOnlySelected] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('metric');
  const [ascending, setAscending] = useState(false);

  const day: DayType = settings.day;
  const columns: { key: SortKey; label: string; numeric: boolean }[] = [
    { key: 'zone', label: 'Zone', numeric: false },
    { key: 'borough', label: 'Borough', numeric: false },
    { key: 'metric', label: spec.column, numeric: true },
    { key: 'weekday', label: 'Weekday handoff', numeric: true },
    { key: 'weekend', label: 'Weekend handoff', numeric: true },
    { key: 'shift', label: 'Weekend shift', numeric: true },
    {
      key: 'people',
      label: `People per ${day === 'weekday' ? 'weekday' : 'weekend day'}`,
      numeric: true,
    },
  ];

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const kept = zones.filter(
      (z) =>
        (!q || z.zone.zone.toLowerCase().includes(q)) &&
        (borough === 'all' || z.zone.borough === borough) &&
        (!onlySelected || selected.has(z.zone.zoneId)),
    );
    const value = (z: LabZone): string | number | null => {
      switch (sortKey) {
        case 'zone':
          return z.zone.zone;
        case 'borough':
          return z.zone.borough;
        case 'metric':
          return spec.value(z, settings);
        case 'weekday':
          return readingSortValue(z.readings.weekday);
        case 'weekend':
          return readingSortValue(z.readings.weekend);
        case 'shift':
          return z.shift;
        case 'people':
          return dailyPeople(z.readings[day]).total;
      }
    };
    return kept.sort((a, b) => {
      const x = value(a);
      const y = value(b);
      // Missing values sort last whichever way the column runs.
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      const order = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number);
      return ascending ? order : -order;
    });
  }, [zones, filter, borough, onlySelected, selected, sortKey, ascending, spec, settings, day]);

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setAscending((v) => !v);
    else {
      setSortKey(key);
      setAscending(key === 'zone' || key === 'borough');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="lab-table-filter">
          Filter the table by zone name
        </label>
        <input
          id="lab-table-filter"
          type="search"
          placeholder="Filter by name"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          onKeyDown={(event) => event.stopPropagation()}
          className="w-44 rounded-md border border-gray-300 px-2.5 py-1 text-sm focus:border-gray-900 focus:outline-none"
        />
        <label className="sr-only" htmlFor="lab-table-borough">
          Borough
        </label>
        <select
          id="lab-table-borough"
          value={borough}
          onChange={(event) => setBorough(event.target.value)}
          className="rounded-md border border-gray-300 px-2 py-1 text-sm focus:border-gray-900 focus:outline-none"
        >
          <option value="all">All boroughs</option>
          {BOROUGHS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={onlySelected}
            onChange={(event) => setOnlySelected(event.target.checked)}
          />
          Only my place
        </label>
        <span className="text-xs text-gray-500">
          {rows.length} of {zones.length} busy zones
        </span>
        <button
          type="button"
          onClick={() => onExport(rows)}
          className="ml-auto rounded-md border border-gray-300 px-2.5 py-1 text-sm text-gray-700 hover:border-gray-900 hover:text-gray-900"
        >
          Download these rows (CSV)
        </button>
      </div>
      <div className="mt-2 max-h-96 overflow-auto rounded-md border border-gray-200">
        <table className="w-full min-w-[720px] text-left text-xs">
          <caption className="sr-only">
            Busy taxi zones with the map’s current value, their weekday and weekend handoff times,
            and the weekend shift. Check a row to add the zone to your place.
          </caption>
          <thead className="sticky top-0 z-10 bg-gray-50 text-gray-600">
            <tr>
              <th scope="col" className="w-8 px-3 py-2">
                <span className="sr-only">In my place</span>
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    sortKey === column.key ? (ascending ? 'ascending' : 'descending') : 'none'
                  }
                  className={`px-3 py-2 font-medium ${column.numeric ? 'text-right' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => sortBy(column.key)}
                    className="hover:text-gray-900"
                  >
                    {column.label}
                    <span aria-hidden="true" className="ml-1 text-gray-400">
                      {sortKey === column.key ? (ascending ? '▲' : '▼') : ''}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((z) => {
              const id = z.zone.zoneId;
              const fill = spec.fill(z, settings);
              return (
                <tr
                  key={id}
                  onMouseEnter={() => onHighlight(id)}
                  onMouseLeave={() => onHighlight(null)}
                  className={`border-t border-gray-100 ${
                    highlightedId === id ? 'bg-gray-100' : selected.has(id) ? 'bg-gray-50' : ''
                  }`}
                >
                  <td className="px-3 py-1.5">
                    <input
                      type="checkbox"
                      checked={selected.has(id)}
                      onChange={() => onToggle(id)}
                      onFocus={() => onHighlight(id)}
                      onBlur={() => onHighlight(null)}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Add ${z.zone.zone} to my place`}
                    />
                  </td>
                  <th scope="row" className="px-3 py-1.5 font-medium text-gray-900">
                    {z.zone.zone}
                  </th>
                  <td className="px-3 py-1.5 text-gray-600">{z.zone.borough}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {fill && (
                      <span
                        aria-hidden="true"
                        className="mr-1.5 inline-block h-2 w-2 rounded-sm align-middle ring-1 ring-gray-300"
                        style={{ backgroundColor: fill }}
                      />
                    )}
                    {spec.text(z, settings)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {readingText(z.readings.weekday)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {readingText(z.readings.weekend)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{shiftText(z.shift)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {count(dailyPeople(z.readings[day]).total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
