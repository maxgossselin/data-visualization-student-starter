import { median } from 'd3-array';
import { DAY_START_HOUR, findCrossovers, primaryReturn, type DayType } from '../week-06/cube';
import { readZone, type Assumptions, type ZoneReading } from '../week-08/assumptions';
import type { HandoffMapData, MapZone } from '../week-08/useHandoffMapData';
import { spreadOf, spreadWidth, sumHours } from '../week-10/aggregate';

/**
 * Everything the story says, derived from the cube rather than typed into the prose.
 *
 * The text is written as templates over these numbers, so a rebuild of the data - a
 * different month, a fixed catchment - cannot leave a sentence asserting something
 * the map underneath it no longer shows.
 */

/** The story reads one setting throughout: Week 8's corrected reading. */
export function storyAssumptions(data: HandoffMapData): Assumptions {
  return { catchment: 'quarter', occupancy: data.measuredOccupancy };
}

export const STORY_DAY: DayType = 'weekday';
export const MIN_WEEKDAY_TRIPS = 2000;

/** The story's clock runs on the 04:00 day: 18 is 18:00, 27 is 03:00 the next morning. */
export const clockToOffset = (clock: number) => clock - DAY_START_HOUR;

export function formatClock(clock: number) {
  // Rounded to the minute first: a scroll position that is a float's width short of
  // 24.0 should read 00:00, not 23:59.
  const total = Math.round(clock * 60);
  const hour = Math.floor(total / 60) % 24;
  const minutes = total % 60;
  return `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Parkland, left out of the story. The walk-circle catchment credits these zones with
 * riders from the stations along their edges - Central Park contains four complexes by
 * the zone file's boundaries - but nobody's trip starts in the middle of Central Park,
 * and taxis rarely pick up there at 3am. They read as the subway's last strongholds for
 * reasons that are about the catchment, not the city, so the story does not count them.
 * (Weeks 8 and 10 still do; see this week's README.)
 */
export const PARK_ZONES = new Set([
  43, // Central Park
  93, // Flushing Meadows-Corona Park
  190, // Prospect Park
]);

export interface StoryZone {
  zone: MapZone;
  readable: boolean;
  /** Subway share of people, by position on the 04:00 day; null where nobody moved. */
  shares: (number | null)[];
  reading: ZoneReading;
}

export function buildStoryZones(data: HandoffMapData): StoryZone[] {
  const assumptions = storyAssumptions(data);
  return data.zones.map((zone) => {
    const readable = zone.weekdayTrips >= MIN_WEEKDAY_TRIPS && !PARK_ZONES.has(zone.zoneId);
    const reading = readZone(zone.hours[STORY_DAY], assumptions, readable);
    return {
      zone,
      readable,
      shares: reading.hours.map((hour) => (hour.total > 0 ? hour.shares.subway : null)),
      reading,
    };
  });
}

/**
 * A zone's subway share at any moment of the drawn day, interpolated between the two
 * hours either side. The data is hourly; the scroll is continuous, and a map that
 * jumped once an hour while the reader scrolled smoothly would feel broken. The
 * interpolation is a reading of the line between two measurements, as Week 6's
 * crossover minutes are, and the method notes say so.
 */
export function shareAt(zone: StoryZone, offset: number) {
  const clamped = Math.min(Math.max(offset, 0), zone.shares.length - 1);
  const lower = Math.floor(clamped);
  const upper = Math.min(lower + 1, zone.shares.length - 1);
  const a = zone.shares[lower];
  const b = zone.shares[upper];
  if (a === null || b === null) return a ?? b;
  return a + (b - a) * (clamped - lower);
}

/** How many busy zones the cars carry at a moment, and which ones still hold. */
export function countAt(zones: StoryZone[], clock: number) {
  const offset = clockToOffset(clock);
  let cars = 0;
  let readable = 0;
  const holding: { zone: MapZone; share: number }[] = [];
  for (const zone of zones) {
    if (!zone.readable) continue;
    const share = shareAt(zone, offset);
    if (share === null) continue;
    readable += 1;
    if (share <= 0.5) cars += 1;
    else holding.push({ zone: zone.zone, share });
  }
  holding.sort((a, b) => b.share - a.share);
  return { cars, subway: readable - cars, readable, holding };
}

export interface BoroughMedian {
  borough: string;
  zones: number;
  /** Median handoff on the 04:00 day, among this borough's zones that hand over. */
  medianOffset: number;
}

export function boroughMedians(zones: StoryZone[]): BoroughMedian[] {
  const groups = new Map<string, number[]>();
  for (const { zone, readable, reading } of zones) {
    if (!readable || reading.handoffOffset === null) continue;
    const list = groups.get(zone.borough) ?? [];
    list.push(reading.handoffOffset);
    groups.set(zone.borough, list);
  }
  return (
    [...groups]
      // A borough with a couple of busy zones has a median of a couple of zones; it is
      // left out of the comparison rather than ranked on that.
      .filter(([, offsets]) => offsets.length >= 5)
      .map(([borough, offsets]) => ({
        borough,
        zones: offsets.length,
        medianOffset: median(offsets) ?? 0,
      }))
      .sort((a, b) => a.medianOffset - b.medianOffset)
  );
}

/** One zone's handback: when the subway takes it back in the morning. */
export function handbackOffset(zone: StoryZone) {
  return primaryReturn(findCrossovers(zone.reading.hours))?.offset ?? null;
}

/**
 * Week 10's finding, as numbers: one zone's answer across all six settings, against
 * the same answer for a whole area summed. Holding occupancy at the story's value
 * isolates the catchment, which is the part summing can cancel.
 */
export function midtownComparison(data: HandoffMapData, zoneId: number, areaIds: number[]) {
  const occupancy = data.measuredOccupancy;
  const zone = data.byId.get(zoneId);
  const areaZones = areaIds
    .map((id) => data.byId.get(id))
    .filter((z): z is MapZone => z !== undefined);
  if (!zone || areaZones.length === 0) return null;
  const areaHours = sumHours(areaZones, STORY_DAY);
  return {
    zone,
    areaZones,
    zoneSpread: spreadOf(zone.hours[STORY_DAY], [1, occupancy]),
    zoneCatchmentWidth: spreadWidth(spreadOf(zone.hours[STORY_DAY], [occupancy])),
    areaCatchmentSpread: spreadOf(areaHours, [occupancy]),
    areaCatchmentWidth: spreadWidth(spreadOf(areaHours, [occupancy])),
  };
}
