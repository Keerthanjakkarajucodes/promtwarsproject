/**
 * Places are configuration, not code: each place (a campus, public venue or event) lists its own
 * approximate areas and trusted handoff points. Only area names are ever public; exact spots stay private.
 * Area coordinates are metres on a local grid per place and are only compared within the same place.
 * The places below are fictional demo configuration.
 */
export type PlaceType = 'campus' | 'public_venue' | 'event';

export interface Zone { id: string; placeId: string; name: string; x: number; y: number }

export interface HandoffPoint {
  id: string;
  name: string;
  /** desk = staffed lost-and-found / help / security desk that can hold items and verify recovery codes. */
  kind: 'desk' | 'meeting_point';
  staffed: boolean;
  hours?: string;
  /** Optional public address/landmark used for an "Open in Google Maps" link (no API key needed). */
  mapsQuery?: string;
}

export interface Place {
  id: string;
  name: string;
  type: PlaceType;
  demo: boolean;
  city: string;
  areas: Omit<Zone, 'placeId'>[];
  handoffPoints: HandoffPoint[];
  /** For events: the dates items are expected. */
  dates?: string;
  /** User ids of authorised lost-and-found desk staff for this place. */
  deskStaff?: string[];
}

export const PLACES: Place[] = [
  {
    id: 'northfield-campus', name: 'Northfield Institute (demo campus)', type: 'campus', demo: true, city: 'Hyderabad', deskStaff: ['u_demo_desk'],
    areas: [
      { id: 'library', name: 'Library Block', x: 0, y: 0 },
      { id: 'academic-a', name: 'Academic Block A', x: 120, y: 40 },
      { id: 'academic-b', name: 'Academic Block B', x: 200, y: 60 },
      { id: 'cafeteria', name: 'Central Cafeteria', x: 80, y: 160 },
      { id: 'sports', name: 'Sports Complex', x: 420, y: 220 },
      { id: 'hostel-north', name: 'North Hostels', x: -260, y: -300 },
      { id: 'hostel-south', name: 'South Hostels', x: 300, y: 480 },
      { id: 'auditorium', name: 'Auditorium', x: -120, y: 140 },
      { id: 'main-gate', name: 'Main Gate & Parking', x: -380, y: 300 },
      { id: 'bus-bay', name: 'Bus Bay', x: -420, y: 380 },
    ],
    handoffPoints: [
      { id: 'campus-desk', name: 'Campus Lost & Found Desk (Admin Block)', kind: 'desk', staffed: true, hours: '9 am to 6 pm' },
      { id: 'library', name: 'Library Block entrance', kind: 'meeting_point', staffed: false },
      { id: 'cafeteria', name: 'Central Cafeteria counter', kind: 'meeting_point', staffed: false },
      { id: 'main-gate', name: 'Main Gate security cabin', kind: 'meeting_point', staffed: false },
      { id: 'auditorium', name: 'Auditorium foyer', kind: 'meeting_point', staffed: false },
    ],
  },
  {
    id: 'riverside-fest', name: 'Riverside Music Festival 2026 (demo event)', type: 'event', demo: true, city: 'Hyderabad', dates: '6 to 8 December 2026', deskStaff: ['u_demo_desk'],
    areas: [
      { id: 'fest-gate-a', name: 'Entry Gate A', x: 0, y: 0 },
      { id: 'fest-main-stage', name: 'Main Stage pit', x: 220, y: 60 },
      { id: 'fest-food', name: 'Food Court', x: 140, y: 200 },
      { id: 'fest-indie', name: 'Indie Stage', x: 420, y: 180 },
      { id: 'fest-parking', name: 'Parking Lot P2', x: -300, y: 120 },
      { id: 'fest-washrooms', name: 'Washroom block', x: 260, y: 300 },
    ],
    handoffPoints: [
      { id: 'fest-help', name: 'Festival Help Desk (near Gate A)', kind: 'desk', staffed: true, hours: '2 pm to midnight on event days' },
      { id: 'fest-medical', name: 'Medical & Security tent', kind: 'desk', staffed: true, hours: 'During the event' },
    ],
  },
  {
    id: 'lakeside-park', name: 'Lakeside Public Park (demo public space)', type: 'public_venue', demo: true, city: 'Hyderabad',
    areas: [
      { id: 'park-north-lawn', name: 'North Lawn', x: 0, y: 0 },
      { id: 'park-jogging', name: 'Jogging track', x: 300, y: 100 },
      { id: 'park-play', name: 'Children’s play area', x: 120, y: 260 },
      { id: 'park-boating', name: 'Boating jetty', x: 480, y: 320 },
    ],
    // No staffed desk here: TRACE never invents one. Only public, busy meeting points.
    handoffPoints: [
      { id: 'park-main-entrance', name: 'Main entrance ticket counter (public, busy)', kind: 'meeting_point', staffed: false },
      { id: 'park-cafe', name: 'Lakeside café patio (public, busy)', kind: 'meeting_point', staffed: false },
    ],
  },
];

export const DEFAULT_PLACE_ID = 'northfield-campus';

/** All areas across places (ids are unique). */
export const ZONES: Zone[] = PLACES.flatMap((p) => p.areas.map((a) => ({ ...a, placeId: p.id })));

export const placeById = (id: string): Place | undefined => PLACES.find((p) => p.id === id);
export const zoneById = (id: string): Zone | undefined => ZONES.find((z) => z.id === id);
export const handoffPoint = (placeId: string, id: string): HandoffPoint | undefined => placeById(placeId)?.handoffPoints.find((h) => h.id === id);

export function zoneDistance(a: string, b: string): number {
  const za = zoneById(a);
  const zb = zoneById(b);
  if (!za || !zb || za.placeId !== zb.placeId) return Number.POSITIVE_INFINITY;
  return Math.hypot(za.x - zb.x, za.y - zb.y);
}

/** Place of a report; reports saved before places existed belong to the demo campus. */
export const placeOf = (r: { placeId?: string; zoneId: string }) => r.placeId ?? zoneById(r.zoneId)?.placeId ?? DEFAULT_PLACE_ID;
