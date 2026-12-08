import { describe, expect, it } from 'vitest';
import { bandFor, descriptionEvidenceRules, placeEvidence, scoreEvidence, timeEvidence } from '../src/domain/scoring.js';
import { prefilter, categoriesCompatible } from '../src/domain/prefilter.js';
import { gradeAnswerRules, looksLikeSecret, summarise, TEMPLATES } from '../src/domain/verification.js';
import { CATEGORIES, type Report } from '../src/domain/types.js';

const H = 3_600_000;
const base = Date.parse('2026-12-08T10:00:00Z');
const iso = (h: number) => new Date(base + h * H).toISOString();

function report(p: Partial<Report>): Report {
  return {
    id: 'r', code: 'TRC-1', type: 'lost', category: 'bag', title: 'Navy backpack', description: 'navy wildcraft backpack with keychain',
    zoneId: 'library', timeFrom: iso(0), timeTo: iso(1), attributes: {}, attributesSource: 'user', status: 'open',
    ownerId: 'u1', ownerName: 'A', demo: false, createdAt: iso(0), updatedAt: iso(0), ...p,
  };
}

describe('time evidence', () => {
  it('matches when found shortly after the loss', () => {
    expect(timeEvidence(report({}), report({ type: 'found', timeFrom: iso(1.5), timeTo: iso(2) })).level).toBe('match');
  });
  it('conflicts when found before it was lost', () => {
    expect(timeEvidence(report({ timeFrom: iso(10), timeTo: iso(11) }), report({ type: 'found', timeFrom: iso(0), timeTo: iso(1) })).level).toBe('conflict');
  });
  it('is partial after a day', () => {
    expect(timeEvidence(report({}), report({ type: 'found', timeFrom: iso(30), timeTo: iso(31) })).level).toBe('partial');
  });
  it('is unknown for invalid dates', () => {
    expect(timeEvidence(report({ timeFrom: 'x' }), report({ type: 'found' })).level).toBe('unknown');
  });
});

describe('place evidence', () => {
  it('matches the same zone', () => expect(placeEvidence(report({}), report({ type: 'found' })).level).toBe('match'));
  it('is partial for nearby zones', () => expect(placeEvidence(report({}), report({ type: 'found', zoneId: 'academic-a' })).level).toBe('partial'));
  it('conflicts for distant zones', () => expect(placeEvidence(report({}), report({ type: 'found', zoneId: 'hostel-south' })).level).toBe('conflict'));
});

describe('scoring', () => {
  it('weights all four signals to 100', () => {
    const all = (['photo', 'description', 'time', 'place'] as const).map((signal) => ({ signal, level: 'match' as const, reason: '' }));
    expect(scoreEvidence(all)).toBe(100);
  });
  it('maps scores to honest bands', () => {
    expect(bandFor(80)).toBe('strong');
    expect(bandFor(60)).toBe('possible');
    expect(bandFor(35)).toBe('weak');
    expect(bandFor(10)).toBeNull();
  });
  it('detects colour conflicts in descriptions', () => {
    const e = descriptionEvidenceRules(report({ title: 'Bottle', description: 'water bottle', attributes: { colour: 'red' } }), report({ type: 'found', title: 'Umbrella', description: 'folding umbrella', attributes: { colour: 'blue' } }));
    expect(e.level).toBe('conflict');
  });
  it('finds shared description keywords', () => {
    expect(descriptionEvidenceRules(report({}), report({ type: 'found', description: 'navy wildcraft backpack found' })).level).toBe('match');
  });
});

describe('prefilter (stage 1)', () => {
  const lost = report({ id: 'lost' });
  it('keeps only plausible, opposite-type, open reports from other users', () => {
    const pool = [
      report({ id: 'ok', type: 'found', ownerId: 'u2', timeFrom: iso(2), timeTo: iso(3) }),
      report({ id: 'same-type', ownerId: 'u2' }),
      report({ id: 'own', type: 'found', ownerId: 'u1' }),
      report({ id: 'closed', type: 'found', ownerId: 'u2', status: 'closed' }),
      report({ id: 'wrong-cat', type: 'found', ownerId: 'u2', category: 'keys' }),
      report({ id: 'too-early', type: 'found', ownerId: 'u2', timeFrom: iso(-20), timeTo: iso(-19) }),
      report({ id: 'too-far', type: 'found', ownerId: 'u2', zoneId: 'hostel-south' }),
    ];
    expect(prefilter(lost, pool).map((r) => r.id)).toEqual(['ok']);
  });
  it('treats related categories as compatible', () => {
    expect(categoriesCompatible('phone', 'electronics')).toBe(true);
    expect(categoriesCompatible('keys', 'book')).toBe(false);
  });
});

describe('verification safety', () => {
  it('never asks for secrets in any template', () => {
    for (const c of CATEGORIES) for (const q of TEMPLATES[c]) expect(q.prompt).not.toMatch(/password|passcode|otp|pin\b|unlock code|card number|id number/i);
  });
  it('detects secrets in answers', () => {
    expect(looksLikeSecret('my passcode is 1234')).toBe(true);
    expect(looksLikeSecret('OTP 552211')).toBe(true);
    expect(looksLikeSecret('card 4111111111111111')).toBe(true);
    expect(looksLikeSecret('green case with a clip')).toBe(false);
  });
  it('grades without auto-rejecting', () => {
    expect(gradeAnswerRules('q', 'tiny eiffel tower keychain', 'an eiffel tower keychain').level).toBe('consistent');
    expect(gradeAnswerRules('q', 'tiny eiffel tower keychain', "I don't know").level).toBe('unanswered');
    expect(gradeAnswerRules('q', '', 'something').level).toBe('partly');
    expect(summarise([{ questionId: 'a', level: 'consistent', reason: '' }, { questionId: 'b', level: 'consistent', reason: '' }, { questionId: 'c', level: 'partly', reason: '' }])).toBe('strong');
    expect(summarise([{ questionId: 'a', level: 'not_consistent', reason: '' }])).toBe('low');
  });
});
