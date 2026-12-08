// @vitest-environment jsdom
/**
 * Full-stack journey tests: the real React app talks to the real TRACE API
 * (in-memory store, seeded demo data, AI disabled) over HTTP, and every page
 * visited is checked with axe-core for WCAG 2.1 A/AA violations.
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../../server/src/createApp';
import { seedIfEmpty } from '../../../server/src/seed';
import { MemoryStore } from '../../../server/src/store/memoryStore';
import App from '../App';

let server: Server;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  const store = new MemoryStore();
  const { app, service } = createApp(store);
  await seedIfEmpty(store, service);
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    realFetch(typeof input === 'string' && input.startsWith('/') ? base + input : input, init)) as typeof fetch;
});

afterAll(async () => {
  globalThis.fetch = realFetch;
  await new Promise((resolve) => server.close(resolve));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

async function expectAccessible() {
  const result = await axe.run(document.body, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    // jsdom cannot compute layout or colours; contrast is checked in the browser (see README).
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(result.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

function visit(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('TRACE web journeys against the real API', () => {
  it('renders an accessible landing page with the supported places', async () => {
    visit('/');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Campuses, public spaces and events/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /skip to content/i })).toHaveAttribute('href', '#main');
    await waitFor(() => expect(document.title).toMatch(/· TRACE$/));
    expect(screen.getByTestId('route-announcer')).not.toBeEmptyDOMElement();
    await expectAccessible();
  });

  it('lets a visitor browse public reports without exposing private fields', async () => {
    visit('/discover');
    await waitFor(() => expect(document.querySelectorAll('a.item-card').length).toBeGreaterThan(3), { timeout: 4000 });
    expect(document.body.textContent).not.toMatch(/exactLocation|privateAnswers|tokenHash/);
    await expectAccessible();
  });

  it('starts the demo and shows Aanya her match inbox', async () => {
    const user = userEvent.setup();
    visit('/');
    const demo = await screen.findAllByRole('button', { name: /try the demo/i });
    await user.click(demo[0]);
    await waitFor(() => expect(window.location.pathname).toBe('/inbox'), { timeout: 4000 });
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    await waitFor(() => expect(document.body.textContent).toMatch(/AirPods/i), { timeout: 4000 });
    await expectAccessible();
  });

  it('shows the report chooser, a report form and the sign-in page accessibly', async () => {
    for (const path of ['/report', '/report/found', '/signin']) {
      const view = visit(path);
      expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
      await expectAccessible();
      view.unmount();
    }
  });

  it('validates the report form before sending anything', async () => {
    const user = userEvent.setup();
    visit('/report/lost');
    const form = (await screen.findByRole('heading', { level: 1 })).closest('main') as HTMLElement;
    const submit = within(form).getAllByRole('button').find((b) => /submit|report|save|continue/i.test(b.textContent ?? ''));
    expect(submit).toBeDefined();
    await user.click(submit!);
    await waitFor(() => expect(within(form).queryAllByRole('alert').length + form.querySelectorAll('[aria-invalid="true"]').length).toBeGreaterThan(0));
  });

  it('shows a helpful not-found page for unknown routes', async () => {
    visit('/no-such-page');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    await expectAccessible();
  });

  it('walks a full recovery: claim, private answers, finder approval, desk handover, one-time code, both confirm', async () => {
    const user = userEvent.setup();
    const switchTo = async (name: RegExp) => {
      await user.click(screen.getByRole('button', { name: /Account menu/ }));
      await user.click(await screen.findByRole('menuitemradio', { name }));
      await waitFor(() => expect(screen.getByRole('button', { name: /Account menu/ })).toHaveAccessibleName(name));
    };
    const go = async (path: string) => {
      cleanup();
      visit(path);
      await screen.findByRole('heading', { level: 1 });
    };

    // Owner (Aanya) claims the AirPods lead and answers privately.
    visit('/');
    await user.click((await screen.findAllByRole('button', { name: /try the demo/i }))[0]);
    await user.click((await screen.findAllByRole('button', { name: 'This might be mine' }, { timeout: 4000 }))[0]);
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/verify\//));
    const answers = ['Sage green silicone case with a black carabiner clip', 'Letter A drawn inside the lid', 'medium ear tips, no cable'];
    for (const a of answers) {
      const box = await screen.findByRole('textbox');
      await user.clear(box);
      await user.type(box, a);
      await user.click(screen.getByRole('button', { name: /Next question|Send answers/ }));
    }
    await expectAccessible();

    // Finder (Ravi) reviews and approves; then proposes the staffed desk.
    await switchTo(/Ravi K/);
    await go('/inbox');
    await user.click(await screen.findByRole('link', { name: 'Review claim' }, { timeout: 4000 }));
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/review\//));
    await expectAccessible();
    expect(document.body.textContent).not.toMatch(/tokenHash/);
    await user.click(await screen.findByRole('button', { name: /Approve handover/ }));
    await waitFor(() => expect(window.location.pathname).toBe('/inbox'));
    await user.click(await screen.findByLabelText(/Campus Lost & Found Desk/, {}, { timeout: 4000 }));
    await user.click((await screen.findAllByRole('button', { name: /Propose handover/ }, { timeout: 4000 }))[0]);
    await waitFor(() => expect(screen.queryAllByRole('button', { name: /Propose handover/ }).length).toBe(0), { timeout: 4000 });

    // Owner agrees and gets a one-time code.
    await switchTo(/Aanya S/);
    await go('/inbox');
    await user.click(await screen.findByRole('button', { name: 'Agree to this handover' }, { timeout: 4000 }));
    await user.click(await screen.findByRole('button', { name: 'Show my recovery code' }, { timeout: 4000 }));
    const codeEl = await waitFor(() => {
      const el = document.querySelector('.code-text');
      expect(el?.textContent).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
      return el as HTMLElement;
    }, { timeout: 4000 });
    const code = codeEl.textContent!.trim();
    await expectAccessible();

    // Help desk rejects a wrong code, accepts the right one.
    await switchTo(/Help Desk/);
    await go('/desk');
    await expectAccessible();
    const input = screen.getByLabelText('Code shown by the owner');
    await user.type(input, 'WRONG-CODE1');
    await user.click(screen.getByRole('button', { name: 'Verify code' }));
    await screen.findByRole('alert', {}, { timeout: 4000 });
    await user.clear(input);
    await user.type(input, code);
    await user.click(screen.getByRole('button', { name: 'Verify code' }));
    await waitFor(() => expect(document.getElementById('desk-msg')).toHaveTextContent(/Code verified/), { timeout: 4000 });

    // Owner confirms; the item is recovered.
    await switchTo(/Aanya S/);
    await go('/inbox');
    await user.click(await screen.findByRole('button', { name: 'I got it back' }, { timeout: 4000 }));
    await user.click(await screen.findByRole('link', { name: 'View recovery' }, { timeout: 4000 }));
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/recovered\//));
    await screen.findByRole('heading', { level: 1 });
    await expectAccessible();
  }, 30_000);
});

