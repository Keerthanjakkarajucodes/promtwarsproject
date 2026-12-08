import { useCallback, useSyncExternalStore } from 'react';
import type { Meta, Place, PlaceType, Report } from './types';

const KEY = 'trace.place';
const listeners = new Set<() => void>();

/** The place the person chose. TRACE never guesses it from their location. */
export function usePlaceChoice(): [string | null, (id: string | null) => void] {
  const value = useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => localStorage.getItem(KEY),
    () => null,
  );
  const set = useCallback((id: string | null) => {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
    listeners.forEach((l) => l());
  }, []);
  return [value, set];
}

export const PLACE_TYPE_LABEL: Record<PlaceType, string> = { campus: 'Campus', public_venue: 'Public space', event: 'Event' };
export const DEFAULT_PLACE = 'northfield-campus';

export const placeOfReport = (meta: Meta | null, r: Pick<Report, 'placeId' | 'zoneId'>): Place | undefined => {
  const id = r.placeId ?? meta?.zones.find((z) => z.id === r.zoneId)?.placeId ?? DEFAULT_PLACE;
  return meta?.places.find((p) => p.id === id);
};
