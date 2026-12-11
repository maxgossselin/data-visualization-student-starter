import { geoPath } from 'd3-geo';
import type { MultiPolygon, Polygon } from 'geojson';
import {
  findCrossovers,
  hourOffset,
  primaryHandoff,
  primaryReturn,
  type DayType,
  type HourCounts,
} from '../week-06/cube';
import {
  readZone,
  type Assumptions,
  type Catchment,
  type ZoneReading,
} from '../week-08/assumptions';
import type { HandoffMapData, MapZone } from '../week-08/useHandoffMapData';
import { spreadOf, sumHours } from '../week-10/aggregate';
import { MIN_WEEKDAY_TRIPS, PARK_ZONES } from '../week-11/story';

/**
 * The lab's model. Every earlier week fixed something the reader could not change:
 * Week 11 the settings, Week 12 the colour and the zones. Here all of it is the
 * reader's - which question the map answers, which day, which hour, which method,
 * and which place - so everything below is a pure function of those choices.
 */

export interface LabSettings {
  metric: Metric;
  day: DayType;
  /** Clock hour, 0-23. */
  hour: number;
  catchment: Catchment;
  /** People per car trip; null means "the measured figure", whatever the data says. */
  occupancy: number | null;
}

export type Metric = 'share' | 'volume' | 'forhire' | 'handoff' | 'shift';

export const DEFAULT_SETTINGS: LabSettings = {
  metric: 'share',
  day: 'weekday',
  hour: 0,
  catchment: 'quarter',
  occupancy: null,
};

export const assumptionsOf = (settings: LabSettings, data: HandoffMapData): Assumptions => ({
  catchment: settings.catchment,
  occupancy: settings.occupancy ?? data.measuredOccupancy,
});

/** One zone, read under the current settings. */
export interface LabZone {
  zone: MapZone;
  /** Busy enough to read, and not parkland. Quiet zones are drawn but not read. */
  readable: boolean;
  park: boolean;
  readings: Record<DayType, ZoneReading>;
  /** Weekend handoff minus weekday handoff, in hours; null unless both hand over. */
  shift: number | null;
  geometry: Polygon | MultiPolygon;
  centroid: [number, number];
}

export function buildLabZones(data: HandoffMapData, assumptions: Assumptions): LabZone[] {
  const centroid = geoPath();
  const features = new Map(data.outlines.features.map((f) => [f.properties.zone_id, f]));
  return data.zones.flatMap((zone) => {
    const feature = features.get(zone.zoneId);
    if (!feature) return [];
    const park = PARK_ZONES.has(zone.zoneId);
    const readable = zone.weekdayTrips >= MIN_WEEKDAY_TRIPS && !park;
    const weekday = readZone(zone.hours.weekday, assumptions, readable);
    const weekend = readZone(zone.hours.weekend, assumptions, readable);
    const shift =
      readable && weekday.handoffOffset !== null && weekend.handoffOffset !== null
        ? weekend.handoffOffset - weekday.handoffOffset
        : null;
    return [
      {
        zone,
        readable,
        park,
        readings: { weekday, weekend },
        shift,
        geometry: feature.geometry,
        centroid: centroid.centroid(feature) as [number, number],
      },
    ];
  });
}

/** The people moving in one zone at one clock hour, under the current settings. */
export const hourOf = (reading: ZoneReading, hour: number): HourCounts =>
  reading.hours[hourOffset(hour)];

/* Named accessors, one per quantity the map can show. Null means "no reading". */

export function subwayShareAt(zone: LabZone, day: DayType, hour: number) {
  if (!zone.readable) return null;
  const entry = hourOf(zone.readings[day], hour);
  return entry.total > 0 ? entry.shares.subway : null;
}

export function peopleAt(zone: LabZone, day: DayType, hour: number) {
  return zone.readable ? hourOf(zone.readings[day], hour).total : null;
}

/** Uber and Lyft's share of the car trips, which occupancy cancels out of. */
export function forHireShareAt(zone: LabZone, day: DayType, hour: number) {
  if (!zone.readable) return null;
  const { counts } = hourOf(zone.readings[day], hour);
  const cars = counts.taxi + counts.fhv;
  return cars > 0 ? counts.fhv / cars : null;
}

export const handoffAt = (zone: LabZone, day: DayType) =>
  zone.readable ? zone.readings[day].handoffOffset : null;

export function dailyPeople(reading: ZoneReading) {
  const totals = { subway: 0, taxi: 0, fhv: 0, total: 0 };
  for (const entry of reading.hours) {
    totals.subway += entry.counts.subway;
    totals.taxi += entry.counts.taxi;
    totals.fhv += entry.counts.fhv;
    totals.total += entry.total;
  }
  return totals;
}

/**
 * A place the reader has built: any set of zones, summed into one day. Week 10's
 * aggregation, so the catchment choice cancels inside a large enough place.
 */
export interface Place {
  zones: LabZone[];
  readings: Record<DayType, ZoneReading>;
  /** The handoff time under all six settings, on the 04:00 day. */
  spread: { earliest: number | null; latest: number | null; consistent: boolean };
}

export function buildPlace(
  zones: LabZone[],
  assumptions: Assumptions,
  measuredOccupancy: number,
  day: DayType,
): Place {
  const mapZones = zones.map((z) => z.zone);
  const hours = { weekday: sumHours(mapZones, 'weekday'), weekend: sumHours(mapZones, 'weekend') };
  const spread = spreadOf(hours[day], [1, measuredOccupancy]);
  return {
    zones,
    readings: {
      weekday: readZone(hours.weekday, assumptions, true),
      weekend: readZone(hours.weekend, assumptions, true),
    },
    spread: {
      earliest: spread.earliest,
      latest: spread.latest,
      consistent: spread.kinds.size === 1,
    },
  };
}

export function crossoversOf(reading: ZoneReading) {
  const all = findCrossovers(reading.hours);
  return { all, handoff: primaryHandoff(all), handback: primaryReturn(all) };
}

/** How many readable zones the cars carry, hour by hour: the city's night in one series. */
export function carsCarryByHour(zones: LabZone[], day: DayType) {
  const readable = zones.filter((z) => z.readable);
  return readable[0]
    ? readable[0].readings[day].hours.map((entry, index) => ({
        hour: entry.hour,
        count: readable.filter((z) => {
          const h = z.readings[day].hours[index];
          return h.total > 0 && h.shares.subway <= 0.5;
        }).length,
      }))
    : [];
}

/** Readable zones whose centre lies inside a rectangle in State Plane feet. */
export function zonesInRect(zones: LabZone[], rect: { x: [number, number]; y: [number, number] }) {
  return zones.filter(({ readable, centroid: [x, y] }) => {
    return readable && x >= rect.x[0] && x <= rect.x[1] && y >= rect.y[0] && y <= rect.y[1];
  });
}

export const BOROUGHS = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'] as const;

/** "22:00" for a whole clock hour. */
export const clockLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
