import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import type { Report } from '../lib/types';
import { VisitorAction } from '../pages/ItemDetail';

let kind = 'account';
vi.mock('../lib/app-context', () => ({ useApp: () => ({ user: { id: 'fb_1', name: 'Priya K.', demo: false, kind }, toast: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  kind = 'account';
});

const base: Report = {
  id: 'r1', code: 'TRC-1001', type: 'found', category: 'bag', title: 'Navy backpack', description: 'Navy blue backpack', zoneId: 'library',
  timeFrom: '2026-12-08T09:00:00Z', timeTo: '2026-12-08T10:00:00Z', attributes: {}, attributesSource: 'user', status: 'open',
  ownerId: 'u2', ownerName: 'Ravi K.', demo: false, createdAt: '', updatedAt: '',
};
const renderAction = (report: Report) => render(
  <MemoryRouter initialEntries={['/items/r1']}>
    <Routes>
      <Route path="/items/:id" element={<VisitorAction report={report} />} />
      <Route path="/verify/:id" element={<p>Verify page</p>} />
      <Route path="/signin" element={<p>Sign in page</p>} />
    </Routes>
  </MemoryRouter>,
);

describe('report detail actions', () => {
  it('shows "This is mine" (and never "I found this") on an open Found report', () => {
    renderAction(base);
    expect(screen.getByRole('button', { name: 'This is mine' })).toBeInTheDocument();
    expect(screen.queryByText('I found this')).not.toBeInTheDocument();
  });

  it('shows "I found this" (and never "This is mine") on a Lost report, linking to a prefilled found form', () => {
    renderAction({ ...base, type: 'lost' });
    expect(screen.getByRole('link', { name: 'I found this' })).toHaveAttribute('href', '/report/found?from=r1');
    expect(screen.queryByRole('button', { name: 'This is mine' })).not.toBeInTheDocument();
  });

  it('shows no claim or found action once an item is recovered, closed or being handed over', () => {
    for (const status of ['recovered', 'closed', 'handoff_arranged'] as const) {
      renderAction({ ...base, status });
      expect(screen.queryByRole('button', { name: 'This is mine' })).not.toBeInTheDocument();
      expect(screen.queryByText('I found this')).not.toBeInTheDocument();
      cleanup();
    }
  });

  it('"This is mine" starts private verification', async () => {
    const spy = vi.spyOn(api, 'claimFound').mockResolvedValue({ verification: { id: 'vf1' } as never });
    renderAction(base);
    await userEvent.click(screen.getByRole('button', { name: 'This is mine' }));
    expect(spy).toHaveBeenCalledWith('r1');
    expect(await screen.findByText('Verify page')).toBeInTheDocument();
  });

  it('sends guests to sign in instead of claiming', async () => {
    kind = 'guest';
    const spy = vi.spyOn(api, 'claimFound');
    renderAction(base);
    await userEvent.click(screen.getByRole('button', { name: 'This is mine' }));
    expect(spy).not.toHaveBeenCalled();
    expect(await screen.findByText('Sign in page')).toBeInTheDocument();
  });
});
