import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { EvidenceList, LeadCard } from '../components/Leads';
import { BAND_LABEL, initials, LEVEL_LABEL, windowLabel } from '../lib/format';
import type { Match, Report } from '../lib/types';

const report: Report = {
  id: 'r1', code: 'TRC-1000', type: 'found', category: 'bag', title: 'Navy backpack', description: 'Navy blue backpack', zoneId: 'library',
  timeFrom: '2026-12-08T09:00:00Z', timeTo: '2026-12-08T10:00:00Z', attributes: {}, attributesSource: 'user', status: 'possible_match',
  ownerId: 'u2', ownerName: 'Ravi K.', demo: true, createdAt: '2026-12-08T10:00:00Z', updatedAt: '2026-12-08T10:00:00Z',
};
const match: Match = {
  id: 'm1', lostId: 'r0', foundId: 'r1', ownerId: 'u1', finderId: 'u2', score: 82, band: 'strong', source: 'ai', status: 'suggested',
  uncertainty: 'Brand label is not visible in the photo.', createdAt: '', updatedAt: '',
  evidence: [
    { signal: 'photo', level: 'match', reason: 'Same navy colour and front pocket.' },
    { signal: 'description', level: 'partial', reason: 'Both mention a keychain.' },
    { signal: 'time', level: 'match', reason: 'Found within the hour.' },
    { signal: 'place', level: 'unknown', reason: 'Location not given.' },
  ],
};

describe('format helpers', () => {
  it('uses honest band and level wording', () => {
    expect(BAND_LABEL.strong).toBe('Strong lead');
    expect(LEVEL_LABEL.unknown).toBe('Unknown');
  });
  it('builds initials', () => expect(initials('Aanya S.')).toBe('AS'));
  it('labels a same-day window', () => expect(windowLabel('2026-12-08T09:00:00Z', '2026-12-08T10:00:00Z')).toMatch(/to/));
});

describe('evidence UI', () => {
  it('shows every signal with a text level, not colour alone', () => {
    render(<EvidenceList evidence={match.evidence} />);
    expect(screen.getByRole('list', { name: /evidence/i })).toBeInTheDocument();
    for (const t of ['Photo', 'Description', 'Time', 'Place', 'Agrees', 'Partly agrees', 'Unknown']) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
  });
  it('labels the lead with band and score and states uncertainty', () => {
    render(<MemoryRouter><LeadCard match={match} other={report} /></MemoryRouter>);
    expect(screen.getByRole('article', { name: /Strong lead, score 82 of 100/ })).toBeInTheDocument();
    expect(screen.getByText(/Brand label is not visible/)).toBeInTheDocument();
    expect(screen.getByText(/You decide/)).toBeInTheDocument();
  });
});
