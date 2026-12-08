/** Approximate campus zones. Only zone names are ever public; exact spots stay private. Coordinates are in metres on a local grid. */
export interface Zone {
  id: string;
  name: string;
  x: number;
  y: number;
}

export const ZONES: Zone[] = [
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
];

export const zoneById = (id: string): Zone | undefined => ZONES.find((z) => z.id === id);

export function zoneDistance(a: string, b: string): number {
  const za = zoneById(a);
  const zb = zoneById(b);
  if (!za || !zb) return Number.POSITIVE_INFINITY;
  return Math.hypot(za.x - zb.x, za.y - zb.y);
}

/** Public handover points suggested for recovery. */
export const HANDOVER_ZONES = ['library', 'cafeteria', 'main-gate', 'auditorium'];
