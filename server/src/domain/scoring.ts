import type { Evidence, EvidenceLevel, LeadBand, Report } from './types.js';
import { zoneById, zoneDistance } from './zones.js';

export const WEIGHTS = { photo: 35, description: 30, time: 20, place: 15 } as const;
const LEVEL_VALUE: Record<EvidenceLevel, number> = { match: 1, partial: 0.5, unknown: 0.25, conflict: 0 };

const HOUR = 3_600_000;

/** Time evidence: a found item should be found during or after the lost window. */
export function timeEvidence(lost: Report, found: Report): Evidence {
  const lostFrom = Date.parse(lost.timeFrom);
  const lostTo = Date.parse(lost.timeTo);
  const foundFrom = Date.parse(found.timeFrom);
  const foundTo = Date.parse(found.timeTo);
  if ([lostFrom, lostTo, foundFrom, foundTo].some(Number.isNaN)) {
    return { signal: 'time', level: 'unknown', reason: 'One of the reports has no usable time.' };
  }
  if (foundTo < lostFrom - HOUR) {
    return { signal: 'time', level: 'conflict', reason: 'Found before the owner says it was lost.' };
  }
  const gapHours = Math.max(0, foundFrom - lostTo) / HOUR;
  if (gapHours <= 6) {
    return { signal: 'time', level: 'match', reason: gapHours < 1 ? 'Found within the hour it went missing.' : `Found about ${Math.round(gapHours)} h after it went missing.` };
  }
  if (gapHours <= 72) {
    return { signal: 'time', level: 'partial', reason: `Found ${Math.round(gapHours)} h after it went missing.` };
  }
  return { signal: 'time', level: 'conflict', reason: `Found ${Math.round(gapHours / 24)} days later, which is unusually long.` };
}

/** Place evidence from the approximate areas configured for the report's place. */
export function placeEvidence(lost: Report, found: Report): Evidence {
  const a = zoneById(lost.zoneId);
  const b = zoneById(found.zoneId);
  if (!a || !b) return { signal: 'place', level: 'unknown', reason: 'Location not given.' };
  if (a.placeId !== b.placeId) return { signal: 'place', level: 'conflict', reason: 'Reported at different places.' };
  if (a.id === b.id) return { signal: 'place', level: 'match', reason: `Both reported at ${a.name}.` };
  const d = zoneDistance(a.id, b.id);
  if (d <= 250) return { signal: 'place', level: 'partial', reason: `${a.name} and ${b.name} are close to each other.` };
  return { signal: 'place', level: 'conflict', reason: `${a.name} and ${b.name} are far apart.` };
}

export function scoreEvidence(evidence: Evidence[]): number {
  let total = 0;
  for (const e of evidence) total += WEIGHTS[e.signal] * LEVEL_VALUE[e.level];
  return Math.round(total);
}

export function bandFor(score: number): LeadBand | null {
  if (score >= 75) return 'strong';
  if (score >= 50) return 'possible';
  if (score >= 30) return 'weak';
  return null;
}

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'with', 'of', 'in', 'on', 'at', 'my', 'it', 'is', 'was', 'near', 'left', 'found', 'lost', 'i', 'to', 'for', 'some', 'has', 'have', 'from', 'this', 'that', 'there', 'around', 'one']);

export function keywords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

export function overlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / Math.min(a.size, b.size);
}

function reportText(r: Report): string {
  const at = r.attributes;
  return [r.title, r.description, at.colour, at.brand, at.material, ...(at.marks ?? [])].filter(Boolean).join(' ');
}

/** Rule-based description evidence, used when AI is not available. */
export function descriptionEvidenceRules(lost: Report, found: Report): Evidence {
  const a = keywords(reportText(lost));
  const b = keywords(reportText(found));
  const shared = [...a].filter((w) => b.has(w));
  const ratio = overlap(a, b);
  if (ratio >= 0.35) return { signal: 'description', level: 'match', reason: `Both mention ${shared.slice(0, 3).join(', ')}.` };
  if (ratio >= 0.15) return { signal: 'description', level: 'partial', reason: `Some shared details: ${shared.slice(0, 3).join(', ')}.` };
  if (lost.attributes.colour && found.attributes.colour && lost.attributes.colour !== found.attributes.colour) {
    return { signal: 'description', level: 'conflict', reason: `Colours differ (${lost.attributes.colour} vs ${found.attributes.colour}).` };
  }
  return { signal: 'description', level: 'unknown', reason: 'Descriptions share few specific details.' };
}
