import { geoPath } from 'd3-geo';
import type { MultiPolygon, Polygon } from 'geojson';
import type { DayType } from '../week-06/cube';
import { readZone, type ZoneReading } from '../week-08/assumptions';
import type { HandoffMapData, MapZone } from '../week-08/useHandoffMapData';
import type { FeetRect } from '../week-10/renderBrushOverlay';
import { MIN_WEEKDAY_TRIPS, PARK_ZONES, storyAssumptions } from '../week-11/story';

/**
 * One record per busy zone: its weekday and weekend readings side by side.
 *
 * Read under the Week 11 story's settings - the quarter-mile walk, cars counted at
 * the measured occupancy, parkland left out - so the numbers here and in the story
 * agree. Records are built once from the loaded data and never mutated; every filter
 * below derives a subset rather than changing them.
 */
export interface ZoneRecord {
  zone: MapZone;
  weekday: ZoneReading;
  weekend: ZoneReading;
  /**
   * Weekend handoff minus weekday handoff, in hours. Negative means the cars take the
   * zone earlier at weekends. Null unless it hands over on both kinds of day: a zone
   * that never hands over on one of them has no shift to report.
   */
  shift: number | null;
  /** Centre in State Plane feet, for the map brush's predicate. */
  centroid: [number, number];
  geometry: Polygon | MultiPolygon;
}

export function buildRecords(data: HandoffMapData): ZoneRecord[] {
  const assumptions = storyAssumptions(data);
  const centroid = geoPath();
  const features = new Map(data.outlines.features.map((f) => [f.properties.zone_id, f]));

  return data.zones.flatMap((zone) => {
    const feature = features.get(zone.zoneId);
    if (!feature || zone.weekdayTrips < MIN_WEEKDAY_TRIPS || PARK_ZONES.has(zone.zoneId)) {
      return [];
    }
    const weekday = readZone(zone.hours.weekday, assumptions, true);
    const weekend = readZone(zone.hours.weekend, assumptions, true);
    const shift =
      weekday.handoffOffset !== null && weekend.handoffOffset !== null
        ? weekend.handoffOffset - weekday.handoffOffset
        : null;
    return [
      {
        zone,
        weekday,
        weekend,
        shift,
        centroid: centroid.centroid(feature) as [number, number],
        geometry: feature.geometry,
      },
    ];
  });
}

/** Named accessors, per the course style guide: one per field the views encode. */
export const handoffValue = (record: ZoneRecord, day: DayType) => record[day].handoffOffset;
export const shiftValue = (record: ZoneRecord) => record.shift;

/** A time window on the 04:00 day, as offsets: [18, 19] is 22:00 to 23:00. */
export type Window = [number, number];

export interface Filters {
  weekday: Window | null;
  weekend: Window | null;
  region: FeetRect | null;
}

export type FilterKey = keyof Filters;

export const NO_FILTERS: Filters = { weekday: null, weekend: null, region: null };

function passes(record: ZoneRecord, key: FilterKey, filters: Filters) {
  if (key === 'region') {
    const region = filters.region;
    if (!region) return true;
    const [x, y] = record.centroid;
    return x >= region.x[0] && x <= region.x[1] && y >= region.y[0] && y <= region.y[1];
  }
  const window = filters[key];
  if (!window) return true;
  // A zone that never hands over on this kind of day has no time to fall in a window.
  const offset = handoffValue(record, key);
  return offset !== null && offset >= window[0] && offset <= window[1];
}

/**
 * The crossfilter rule from the course's crossfiltered-histograms example: each view
 * shows the records that pass every filter *except its own*. A histogram that
 * filtered itself by its own brush would empty everything outside the brush, and the
 * reader could no longer see what they were choosing from.
 */
export function filterExcept(records: ZoneRecord[], filters: Filters, except: FilterKey | null) {
  const keys = (['weekday', 'weekend', 'region'] as const).filter((key) => key !== except);
  return records.filter((record) => keys.every((key) => passes(record, key, filters)));
}

export const isFiltered = (filters: Filters) =>
  filters.weekday !== null || filters.weekend !== null || filters.region !== null;

/**
 * The zone under a point, in State Plane feet. The map brush covers the map and takes
 * every pointer event, so hover is answered by hit-testing the pointer against the
 * zone polygons rather than by events on the paths. Planar even-odd ray casting is
 * exact here: the outlines are in a projected, planar coordinate system.
 */
export function zoneAt<T extends { geometry: Polygon | MultiPolygon }>(
  records: T[],
  [x, y]: [number, number],
): T | null {
  const inRing = (ring: number[][]) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  const inPolygon = (rings: number[][][]) =>
    inRing(rings[0]) && !rings.slice(1).some((hole) => inRing(hole));

  return (
    records.find(({ geometry }) =>
      geometry.type === 'Polygon'
        ? inPolygon(geometry.coordinates)
        : geometry.coordinates.some(inPolygon),
    ) ?? null
  );
}
