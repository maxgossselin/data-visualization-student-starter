import { useMemo, useState } from 'react';
import type { ZoneReading } from '../week-08/assumptions';
import type { ZoneRecord } from './model';
import { offsetLabel } from './bins';
import { shiftFill } from './shiftScale';

type SortKey = 'zone' | 'borough' | 'weekday' | 'weekend' | 'shift';

const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: 'zone', label: 'Zone', numeric: false },
  { key: 'borough', label: 'Borough', numeric: false },
  { key: 'weekday', label: 'Weekday', numeric: true },
  { key: 'weekend', label: 'Weekend', numeric: true },
  { key: 'shift', label: 'Weekend shift', numeric: true },
];

function readingText(reading: ZoneReading) {
  if (reading.kind === 'subway-all-day') return 'never (subway)';
  if (reading.kind === 'cars-all-day') return 'never (cars)';
  if (reading.handoffAtSeam) return 'after 03:00';
  return reading.handoffOffset === null ? '-' : offsetLabel(reading.handoffOffset);
}

/** Where a reading sorts on the night: "never" just past either end, as in Week 8. */
function readingSortValue(reading: ZoneReading) {
  if (reading.kind === 'subway-all-day') return 26;
  if (reading.kind === 'cars-all-day') return -2;
  return reading.handoffOffset ?? 25;
}

function shiftText(shift: number | null) {
  if (shift === null) return '-';
  const minutes = Math.round(shift * 60);
  if (Math.abs(minutes) < 15) return 'about the same';
  const size =
    Math.abs(minutes) >= 90
      ? `${(Math.abs(minutes) / 60).toFixed(1)} h`
      : `${Math.abs(minutes)} min`;
  return `${size} ${minutes < 0 ? 'earlier' : 'later'}`;
}

export interface ZoneTableProps {
  filteredData: ZoneRecord[];
  total: number;
  highlightedId: number | null;
  onHighlight: (zoneId: number | null) => void;
}

/**
 * The records behind every other view, after the course's crossfiltering-records-table
 * example: the zones that pass all three filters, one row each. It is also the page's
 * table view - every value on the map and in the histograms can be read here as text,
 * by keyboard and by screen reader - and the lookup task the project document asked
 * for. Pointing at a row outlines its zone on the map.
 */
export function ZoneTable({ filteredData, total, highlightedId, onHighlight }: ZoneTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('shift');
  const [ascending, setAscending] = useState(true);

  const sorted = useMemo(() => {
    const value = (record: ZoneRecord): string | number => {
      switch (sortKey) {
        case 'zone':
          return record.zone.zone;
        case 'borough':
          return record.zone.borough;
        case 'weekday':
          return readingSortValue(record.weekday);
        case 'weekend':
          return readingSortValue(record.weekend);
        case 'shift':
          // Zones with no shift sort last whichever way the column runs.
          return record.shift ?? (ascending ? Infinity : -Infinity);
      }
    };
    return [...filteredData].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      const order = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number);
      return ascending ? order : -order;
    });
  }, [filteredData, sortKey, ascending]);

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setAscending((value) => !value);
    else {
      setSortKey(key);
      setAscending(true);
    }
  };

  return (
    <div>
      <p className="text-xs text-gray-500">
        {filteredData.length === total
          ? `All ${total} busy zones.`
          : `${filteredData.length} of ${total} busy zones pass every filter.`}{' '}
        Point at a row to find its zone on the map.
      </p>
      <div className="mt-2 max-h-80 overflow-y-auto rounded-md border border-gray-200">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">
            Busy taxi zones passing the current filters, with their weekday and weekend handoff
            times.
          </caption>
          <thead className="sticky top-0 bg-gray-50 text-gray-600">
            <tr>
              {COLUMNS.map((column) => (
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
            {sorted.map((record) => {
              const id = record.zone.zoneId;
              return (
                <tr
                  key={id}
                  tabIndex={0}
                  onMouseEnter={() => onHighlight(id)}
                  onMouseLeave={() => onHighlight(null)}
                  onFocus={() => onHighlight(id)}
                  onBlur={() => onHighlight(null)}
                  className={`border-t border-gray-100 outline-none focus-visible:bg-gray-100 ${
                    highlightedId === id ? 'bg-gray-100' : 'hover:bg-gray-50'
                  }`}
                >
                  <th scope="row" className="px-3 py-1.5 font-medium text-gray-900">
                    {record.zone.zone}
                  </th>
                  <td className="px-3 py-1.5 text-gray-600">{record.zone.borough}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {readingText(record.weekday)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {readingText(record.weekend)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {record.shift !== null && (
                      <span
                        aria-hidden="true"
                        className="mr-1.5 inline-block h-2 w-2 rounded-sm align-middle"
                        style={{ backgroundColor: shiftFill(record.shift) }}
                      />
                    )}
                    {shiftText(record.shift)}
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
