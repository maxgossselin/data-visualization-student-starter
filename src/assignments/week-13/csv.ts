import { csvFormat } from 'd3-dsv';
import { DAY_TYPES } from '../week-06/cube';
import type { LabZone, Place } from './lab';
import { clockLabel } from './lab';
import { readingText, shiftText, type MetricSpec } from './metrics';
import type { LabSettings } from './lab';

/**
 * Exports. The page is a way of asking questions of the data; these hand the answer
 * over as a file, so a reader can take it into a spreadsheet and keep going. Each file
 * states the settings it was read under in its name, because a handoff time without
 * its catchment and occupancy is a number with half its meaning missing.
 */

export function download(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function settingsTag(settings: LabSettings, occupancy: number) {
  return `${settings.catchment}-catchment_${occupancy.toFixed(2)}-per-car`;
}

/** The table as the reader has filtered it: one row per zone. */
export function zonesCsv(
  zones: LabZone[],
  spec: MetricSpec,
  settings: LabSettings,
  occupancy: number,
) {
  return csvFormat(
    zones.map((z) => ({
      zone_id: z.zone.zoneId,
      zone: z.zone.zone,
      borough: z.zone.borough,
      [`${spec.key}${spec.usesHour ? `_at_${clockLabel(settings.hour)}` : ''}${spec.usesDay ? `_${settings.day}` : ''}`]:
        (() => {
          const value = spec.value(z, settings);
          return value === null ? '' : Number(value.toFixed(4));
        })(),
      weekday_handoff: readingText(z.readings.weekday),
      weekend_handoff: readingText(z.readings.weekend),
      weekend_shift_hours: z.shift === null ? '' : z.shift.toFixed(2),
      weekend_shift: shiftText(z.shift),
      catchment: settings.catchment,
      people_per_car_trip: occupancy.toFixed(2),
    })),
  );
}

/**
 * The raw hourly counts behind the charts: every selected zone and the place they
 * make together, both kinds of day, 24 hours, in people under the current settings.
 */
export function hourlyCsv(place: Place, label: string, occupancy: number, settings: LabSettings) {
  const rows: Record<string, string | number>[] = [];
  const add = (id: string, name: string, readings: Place['readings']) => {
    for (const day of DAY_TYPES) {
      for (const entry of readings[day].hours) {
        rows.push({
          zone_id: id,
          zone: name,
          day,
          hour: entry.hour,
          subway_people: entry.counts.subway.toFixed(1),
          taxi_people: entry.counts.taxi.toFixed(1),
          for_hire_people: entry.counts.fhv.toFixed(1),
          subway_share: entry.shares.subway.toFixed(4),
          catchment: settings.catchment,
          people_per_car_trip: occupancy.toFixed(2),
        });
      }
    }
  };
  add('all', label, place.readings);
  if (place.zones.length > 1) {
    for (const z of place.zones) add(String(z.zone.zoneId), z.zone.zone, z.readings);
  }
  return csvFormat(rows);
}
