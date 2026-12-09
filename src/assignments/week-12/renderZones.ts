import type { GeoPath } from 'd3-geo';
import type { Selection } from 'd3-selection';
import { GRIDLINE, SURFACE } from '../week-04/palette';
import type { ZoneFeatures } from '../week-08/useHandoffMapData';

type ZoneFeature = ZoneFeatures['features'][number];

export interface RenderZonesOptions {
  features: ZoneFeature[];
  path: GeoPath;
  /** A zone's fill, or null when it has no reading (too quiet, or parkland). */
  fillOf: (zoneId: number) => string | null;
  /** Zones that pass the other views' filters; null when nothing is filtered. */
  kept: Set<number> | null;
  hatchId: string;
}

const zoneId = (feature: ZoneFeature) => feature.properties.zone_id;

/**
 * The zones, drawn by D3 into a group React owns - the course style guide's division
 * of labour, and a change from Weeks 8 to 11, which mapped zones to JSX paths. The
 * join is keyed by zone id, so a change of colour mode or filter updates fills and
 * opacities on the paths already there rather than rebuilding them.
 */
export function renderZones(
  selection: Selection<SVGGElement, unknown, null, undefined>,
  { features, path, fillOf, kept, hatchId }: RenderZonesOptions,
) {
  selection
    .selectAll<SVGPathElement, ZoneFeature>('path')
    .data(features, zoneId)
    .join('path')
    .attr('d', (feature) => path(feature) ?? '')
    .attr('fill', (feature) => fillOf(zoneId(feature)) ?? `url(#${hatchId})`)
    // Zones drawn without a colour - hatched, or white for "no shift" - need a visible
    // border; coloured zones take a surface-coloured one, which reads as a gap.
    .attr('stroke', (feature) => {
      const fill = fillOf(zoneId(feature));
      return fill === null || fill === SURFACE ? GRIDLINE : SURFACE;
    })
    .attr('stroke-width', 0.6)
    .attr('opacity', (feature) => (kept && !kept.has(zoneId(feature)) ? 0.15 : 1))
    .style('transition', 'fill 250ms, opacity 200ms');
}
