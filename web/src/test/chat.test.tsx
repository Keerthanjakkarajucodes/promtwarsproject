import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HelpChat } from '../components/HelpChat';
import { api, ApiError } from '../lib/api';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const open = async () => {
  render(<MemoryRouter><HelpChat /></MemoryRouter>);
  await userEvent.click(screen.getByRole('button', { name: /ask trace/i }));
};

describe('help chat', () => {
  it('opens as a labelled dialog with suggested questions', async () => {
    await open();
    expect(screen.getByRole('dialog', { name: 'Ask TRACE' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Are any laptops reported lost?' })).toBeInTheDocument();
  });

  it('shows the answer and only the report cards the server returned', async () => {
    const spy = vi.spyOn(api, 'chat').mockResolvedValue({
      answer: 'There is 1 open lost laptop report. It may be worth checking.', mode: 'ai', sources: [],
      reports: [{ id: 'r_1', type: 'lost', category: 'laptop', title: 'Silver Dell laptop', summary: 'Silver laptop', area: 'Library Block', reportedOn: '2026-12-07', sample: false }],
    });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Are any laptops reported lost?' }));
    expect(spy).toHaveBeenCalledWith([{ role: 'user', text: 'Are any laptops reported lost?' }]);
    expect(await screen.findByText(/may be worth checking/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Silver Dell laptop/ })).toHaveAttribute('href', '/items/r_1');
  });

  it('labels guide-only answers when Gemini is unavailable', async () => {
    vi.spyOn(api, 'chat').mockResolvedValue({ answer: 'Choose Report.', mode: 'fallback', sources: [{ id: 'report-lost', question: 'How do I report a lost item?', link: { label: 'Report a lost item', to: '/report/lost' } }], reports: [] });
    await open();
    await userEvent.type(screen.getByLabelText('Your question'), 'How do I report a lost item?{Enter}');
    expect(await screen.findByText(/straight from the TRACE guide/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Report a lost item/ })).toHaveAttribute('href', '/report/lost');
  });

  it('shows static help when the server cannot be reached', async () => {
    vi.spyOn(api, 'chat').mockRejectedValue(new ApiError(0, 'offline', 'network'));
    await open();
    await userEvent.type(screen.getByLabelText('Your question'), 'help{Enter}');
    expect(await screen.findByText(/can’t reach TRACE right now/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toBeInTheDocument();
  });

  it('shows the rate-limit message', async () => {
    vi.spyOn(api, 'chat').mockRejectedValue(new ApiError(429, 'You’re sending messages quickly.', 'rate_limited'));
    await open();
    await userEvent.type(screen.getByLabelText('Your question'), 'hi{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(/sending messages quickly/);
  });
});
