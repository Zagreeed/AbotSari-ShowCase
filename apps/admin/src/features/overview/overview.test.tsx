import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { getSession } from '@/lib/token';
import { renderApp, signIn } from '@/test/render';
import { calmAttention, server, url } from '@/test/server';

const wall = () => screen.findByRole('heading', { name: /The network/ });
const tile = (name: string) =>
  screen.getByText(name, { selector: '.sch b' }).closest('.sc') as HTMLElement;

describe('console guard and shell', () => {
  it('sends a visitor without a session to sign in, remembering where they were going', async () => {
    const { router } = renderApp('/?period=7d');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toMatchObject({
      redirect: '/?period=7d',
    });
  });

  it('lands any unknown URL on Overview', async () => {
    signIn();
    const { router } = renderApp('/nowhere');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('links every page, with the waiting count', async () => {
    signIn();
    renderApp('/');
    const nav = await screen.findByRole('navigation', { name: 'Pages' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((a) => a.querySelector('.lbt')?.textContent)).toEqual([
      'Overview',
      'Store applications',
      'Stores',
      'Online Shoppers',
      'Analytics',
      'Reports',
      'Credit plans',
    ]);
    await waitFor(() => expect(links[1]!.textContent).toContain(', 4 waiting'));
    // The foot holds Audit log and System; System carries the alert count.
    const audit = screen.getByRole('link', { name: /^Audit log/ });
    expect(audit.getAttribute('href')).toBe('/audit');
    expect(
      screen.getByRole('link', { name: /^System/ }).getAttribute('href'),
    ).toBe('/system');
    expect(
      within(nav)
        .getByRole('link', { name: /^Reports/ })
        .getAttribute('href'),
    ).toBe('/reports');
  });

  it('signs out once, clears the token and says so', async () => {
    signIn();
    const logout = vi.fn();
    server.use(
      http.post(url('/admin/auth/logout'), () => {
        logout();
        return HttpResponse.json({ message: 'Administrator session ended.' });
      }),
    );
    const { router } = renderApp('/');
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(logout).toHaveBeenCalledOnce();
    expect(getSession()).toBeNull();
    expect(await screen.findByText(/You signed out/)).toBeTruthy();
  });

  it.each([
    [401, 'expired', 'Your session ended'],
    [403, 'revoked', "Your administrator access isn't active"],
  ])('ends the session on a %s from any read', async (status, reason, text) => {
    signIn();
    server.use(
      http.get(url('/admin/attention'), () =>
        HttpResponse.json({ message: 'No.' }, { status }),
      ),
    );
    const { router } = renderApp('/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toMatchObject({ reason });
    expect(getSession()).toBeNull();
    expect(await screen.findByText(text)).toBeTruthy();
  });
});

describe('Overview', () => {
  it('draws skeletons in the final layout while loading, never a guessed figure', async () => {
    signIn();
    server.use(
      http.get(url('/admin/analytics/money'), async () => {
        await delay('infinite');
        return HttpResponse.json({});
      }),
    );
    renderApp('/');
    await wall();
    const revenue = tile('Revenue');
    expect(revenue.getAttribute('aria-busy')).toBe('true');
    expect(revenue.textContent).not.toMatch(/₱/);
  });

  it('shows every figure from the API, with money kinds kept apart', async () => {
    signIn();
    renderApp('/');
    await wall();
    await waitFor(() =>
      expect(tile('Revenue').textContent).toContain('₱21,400'),
    );
    expect(tile('Revenue').textContent).toContain('12% up');
    expect(tile('Revenue').textContent).toContain(
      'Store fees ₱48,210 kept apart',
    );
    expect(tile('Bookings').textContent).toContain('1,284');
    expect(tile('Bookings').textContent).toContain('40%');
    expect(tile('Online Shoppers').textContent).toContain('4,398');
    expect(tile('Stores').textContent).toContain('86 listed');
    expect(tile('Stores').textContent).toContain('11 not listed');
    await waitFor(() =>
      expect(tile('Applications').textContent).toContain('Oldest 2 d 1 h'),
    );
    expect(tile('Parcel space').textContent).toContain('47%');
    expect(await screen.findByText('JM Sari-Sari')).toBeTruthy();
    expect(
      await screen.findByRole('img', { name: 'Central Visayas: 63 stores' }),
    ).toBeTruthy();
    expect(screen.getByText(/1 store not placed on the map/)).toBeTruthy();
  });

  it('ranks what needs attention, shows the top 4 and opens the rest', async () => {
    signIn();
    const { router } = renderApp('/');
    const rail = await screen
      .findByRole('list', { name: '' })
      .catch(() => null);
    void rail;
    expect(await screen.findByText('3 server alerts')).toBeTruthy();
    const tags = () =>
      screen
        .getAllByRole('listitem')
        .filter((li) => li.classList.contains('atag'))
        .map((li) => li.querySelector('b')!.textContent);
    expect(tags()).toEqual([
      '3 server alerts',
      '₱1,300 Deferred COD overdue',
      '3 credit checkouts failed',
      '4 applications waiting',
    ]);
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: '4 more need attention' }));
    await waitFor(() => expect(tags()).toHaveLength(8));
    expect(router.state.location.search).toMatchObject({ attention: 'all' });
  });

  it('raises the red banner when the scheduler is stale', async () => {
    signIn();
    renderApp('/');
    expect(
      await screen.findByText('The scheduler has never checked in'),
    ).toBeTruthy();
    expect(screen.getByText(/2 queued jobs also failed/)).toBeTruthy();
  });

  it('stamps "All clear" when nothing needs attention', async () => {
    signIn();
    server.use(
      http.get(url('/admin/attention'), () =>
        HttpResponse.json({ data: calmAttention }),
      ),
    );
    renderApp('/');
    expect(await screen.findByText('All clear')).toBeTruthy();
    expect(screen.getByText('Nothing needs attention')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('marks one failed figure "Not loaded" with Retry and keeps the rest usable', async () => {
    signIn();
    let fail = true;
    server.use(
      http.get(url('/admin/analytics/money'), () =>
        fail
          ? HttpResponse.json({ message: 'Server Error' }, { status: 500 })
          : HttpResponse.json({
              data: {
                range: { from: '', to: '' },
                currency: 'PHP',
                credit_sales: { total: '5.00', purchases: 1, by_day: {} },
                store_fees: { total: '0.00', bookings: 0, by_day: {} },
              },
            }),
      ),
    );
    renderApp('/');
    await wall();
    await waitFor(
      () => expect(tile('Revenue').textContent).toContain('Not loaded'),
      { timeout: 8000 },
    );
    expect(tile('Revenue').textContent).not.toMatch(/₱0/);
    expect(tile('Bookings').textContent).toContain('1,284');
    fail = false;
    await userEvent
      .setup()
      .click(within(tile('Revenue')).getByRole('button', { name: /retry/i }));
    await waitFor(() => expect(tile('Revenue').textContent).toContain('₱5'));
  }, 15000);

  it('switches the period through the URL and asks for the new range', async () => {
    signIn();
    const asked: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/analytics/bookings'))
        asked.push(new URL(request.url).search);
    });
    const { router } = renderApp('/');
    await wall();
    await userEvent
      .setup()
      .click(screen.getByRole('radio', { name: '7 days' }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ period: '7d' }),
    );
    await waitFor(() =>
      expect(asked).toContain('?from=2026-10-25&to=2026-10-31'),
    );
    expect(asked).toContain('?from=2026-10-18&to=2026-10-24');
    expect(screen.getByText('Whole network, 25 Oct to 31 Oct')).toBeTruthy();
    server.events.removeAllListeners();
  });

  it('opens a tarp into the chart drawer, with a table view, and closes it', async () => {
    signIn();
    const { router } = renderApp('/');
    await wall();
    const user = userEvent.setup();
    await waitFor(() =>
      expect(within(tile('Bookings')).queryByText('Show chart')).toBeTruthy(),
    );
    await user.click(tile('Bookings'));
    const drawer = await screen.findByRole('region', {
      name: 'Bookings per day',
    });
    expect(within(drawer).getByText(/1,284 bookings/)).toBeTruthy();
    expect(router.state.location.search).toMatchObject({ metric: 'bookings' });
    await user.click(within(drawer).getByRole('radio', { name: 'Table' }));
    expect(await within(drawer).findByRole('table')).toBeTruthy();
    expect(router.state.location.search).toMatchObject({ view: 'table' });
    await user.click(within(drawer).getByRole('button', { name: /close/i }));
    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'Bookings per day' }),
      ).toBeNull(),
    );
  });

  it('shows real zeros for an empty network', async () => {
    signIn();
    server.use(
      http.get(url('/admin/analytics/stores'), () =>
        HttpResponse.json({
          data: {
            range: { from: '', to: '' },
            by_application_status: {},
            by_listing_status: {},
            capacity: { maximum: 0, reserved: 0, held: 0 },
            network_capacity: { maximum: 0, reserved: 0, held: 0 },
            near_full_stores: 0,
            busiest: [],
            average_rating: null,
          },
        }),
      ),
      http.get(url('/admin/analytics/bookings'), () =>
        HttpResponse.json({
          data: {
            range: { from: '', to: '' },
            total: 0,
            by_type: {},
            by_status: {},
            by_day: {},
          },
        }),
      ),
    );
    renderApp('/');
    expect(
      await screen.findByText('No bookings in this period', { selector: 'p' }),
    ).toBeTruthy();
    await waitFor(() => expect(tile('Bookings').textContent).toContain('0'));
    expect(tile('Parcel space').textContent).toContain('no listed space yet');
  });

  it('scrolls just enough to show the chart when a tarp opens it', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    signIn();
    renderApp('/');
    await wall();
    await waitFor(() =>
      expect(within(tile('Revenue')).queryByText('Show chart')).toBeTruthy(),
    );
    await userEvent.setup().click(tile('Revenue'));
    await screen.findByRole('region', { name: 'Credit sales per day' });
    await waitFor(() =>
      expect(scrolled).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'nearest',
      }),
    );
    expect(scrolled.mock.contexts.at(-1)).toBe(
      screen.getByRole('region', { name: 'Credit sales per day' }),
    );
  });

  it('does not jump when the page opens with a chart already in the URL', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    signIn();
    renderApp('/?metric=bookings');
    await screen.findByRole('region', { name: 'Bookings per day' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(scrolled).not.toHaveBeenCalled();
  });
});
