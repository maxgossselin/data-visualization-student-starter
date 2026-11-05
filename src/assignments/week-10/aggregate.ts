import { DAY_HOURS, type DayType } from '../week-06/cube';
import { CATCHMENTS, readZone, type ZoneSpread } from '../week-08/assumptions';
import type { MapZone, RawHour } from '../week-08/useHandoffMapData';

/**
 * Many zones' days summed into one, hour by hour and mode by mode.
 *
 * This is what the brush buys. Every catchment conserves riders - each station
 * complex's weights sum to one - so moving the subway's riders between zones changes
 * nothing about their total over a region that contains all the zones they moved
 * between. Sum enough neighbouring zones and the catchment choice stops mattering,
 * which is the part of Week 8's sensitivity that was about geography rather than about
 * the neighbourhood. What is left is the occupancy question, which no amount of
 * aggregation can answer.
 */
export function sumHours(zones: MapZone[], dayType: DayType): RawHour[] {
  return DAY_HOURS.map((hour, index) => {
    const total: RawHour = { hour, subway: { station: 0, quarter: 0, half: 0 }, taxi: 0, fhv: 0 };
    for (const zone of zones) {
      const raw = zone.hours[dayType][index];
      for (const catchment of CATCHMENTS) total.subway[catchment] += raw.subway[catchment];
      total.taxi += raw.taxi;
      total.fhv += raw.fhv;
    }
    return total;
  });
}

/**
 * One set of hours read under all three catchments at each of the given occupancies -
 * Week 8's `zoneSpreads` for a single day rather than a map of zones, so it applies to
 * a brushed area as readily as to one zone. With both occupancies it is Week 8's six
 * settings; with one, it isolates what the catchment alone does.
 */
export function spreadOf(hours: RawHour[], occupancies: number[]): ZoneSpread {
  const readings = CATCHMENTS.flatMap((catchment) =>
    occupancies.map((occupancy) => readZone(hours, { catchment, occupancy }, true)),
  );
  const offsets = readings
    .map((reading) => reading.handoffOffset)
    .filter((offset): offset is number => offset !== null);
  return {
    kinds: new Set(readings.map((reading) => reading.kind)),
    earliest: offsets.length > 0 ? Math.min(...offsets) : null,
    latest: offsets.length > 0 ? Math.max(...offsets) : null,
  };
}

/** How many hours of the night a spread covers, counting a "never" as unbounded. */
export function spreadWidth(spread: ZoneSpread) {
  if (spread.kinds.size > 1) return Infinity;
  if (spread.earliest === null || spread.latest === null) return 0;
  return spread.latest - spread.earliest;
}
