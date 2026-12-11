import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { CATCHMENTS, OCCUPANCY_RANGE, type Catchment } from '../week-08/assumptions';
import { DEFAULT_SETTINGS, type LabSettings, type Metric } from './lab';

/**
 * Everything the reader has chosen lives in the address bar, not in component state.
 * That is what makes a finding shareable: copy the link and whoever opens it sees the
 * same metric, day, hour, method and places, and a reload loses nothing.
 *
 * Short keys keep links readable: ?example=13&m=share&d=weekday&h=0&z=161,162.
 * Anything missing or malformed falls back to the default rather than failing.
 */

export type View = 'combined' | 'compare';

export interface LabState {
  settings: LabSettings;
  /** Zone ids, in the order they were added. */
  selection: number[];
  view: View;
}

const METRIC_KEYS: Metric[] = ['share', 'volume', 'forhire', 'handoff', 'shift'];

function parseState(params: URLSearchParams): LabState {
  const metric = params.get('m') as Metric | null;
  const day = params.get('d');
  const hour = Number(params.get('h'));
  const catchment = params.get('c') as Catchment | null;
  const occupancy = Number(params.get('o'));
  const selection = (params.get('z') ?? '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);

  return {
    settings: {
      metric: metric && METRIC_KEYS.includes(metric) ? metric : DEFAULT_SETTINGS.metric,
      day: day === 'weekend' ? 'weekend' : 'weekday',
      hour:
        params.has('h') && Number.isInteger(hour) && hour >= 0 && hour < 24
          ? hour
          : DEFAULT_SETTINGS.hour,
      catchment:
        catchment && CATCHMENTS.includes(catchment) ? catchment : DEFAULT_SETTINGS.catchment,
      occupancy:
        params.has('o') && occupancy >= OCCUPANCY_RANGE.min && occupancy <= OCCUPANCY_RANGE.max
          ? occupancy
          : null,
    },
    selection: [...new Set(selection)],
    view: params.get('v') === 'compare' ? 'compare' : 'combined',
  };
}

function writeState(previous: URLSearchParams, state: LabState) {
  // Keep the app's own keys (which assignment, whether the sidebar is hidden).
  const next = new URLSearchParams(previous);
  const { settings, selection, view } = state;
  const set = (key: string, value: string | null) =>
    value === null ? next.delete(key) : next.set(key, value);
  set('m', settings.metric);
  set('d', settings.day);
  set('h', String(settings.hour));
  set('c', settings.catchment);
  set('o', settings.occupancy === null ? null : settings.occupancy.toFixed(2));
  set('z', selection.length > 0 ? selection.join(',') : null);
  set('v', view === 'compare' ? 'compare' : null);
  return next;
}

export function useLabState() {
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => parseState(params), [params]);

  /**
   * Functional updates, so a burst of changes - the clock playing, a brush being
   * dragged - each builds on the last rather than on a stale render. Replace rather
   * than push, or every frame of a drag would be its own history entry.
   */
  const update = useCallback(
    (change: (current: LabState) => LabState) =>
      setParams((previous) => writeState(previous, change(parseState(previous))), {
        replace: true,
      }),
    [setParams],
  );

  return [state, update] as const;
}
