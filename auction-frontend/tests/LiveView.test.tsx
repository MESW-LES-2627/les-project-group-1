import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveView } from '../src/live/LiveView';
import { ComingSoonView } from '../src/upcoming/ComingSoonView';
import type { ListingSummary } from '../src/catalogue/types';
import type { AccountNav } from '../src/auction/types';
import { renderWithRouter } from './setup/render';

const originalFetch = globalThis.fetch;

const HOUR = 60 * 60 * 1000;

function makeListing(id: number, title: string, auctionEndsAt: string | null): ListingSummary {
  return {
    id,
    title,
    playerName: null,
    season: '2025',
    competition: 'League',
    match: null,
    tags: ['Worn'],
    images: ['/jersey.png'],
    club: { slug: 'club', name: 'Club', logoUrl: null },
    category: { id: 1, slug: 'jerseys', name: 'Jerseys' },
    currentBid: 100,
    auctionEndsAt,
  };
}

/** A verified auction that opens at startsAt and runs for a day. */
function makeScheduled(id: number, title: string, startsAt: number): ListingSummary {
  return {
    ...makeListing(id, title, new Date(startsAt + 24 * HOUR).toISOString()),
    auctionStartsAt: new Date(startsAt).toISOString(),
    auctionStatus: 'scheduled',
  };
}

const CATEGORIES = [
  { slug: 'player-jerseys', name: 'Player jerseys' },
  { slug: 'team-jerseys', name: 'Team jerseys' },
];

let calls: string[] = [];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function respondWith(listings: unknown, status = 200) {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/api/categories')) return json(CATEGORIES);
    return json(listings, status);
  }) as unknown as typeof fetch;
}

const account = {
  isLoggedIn: false,
  onSignUpClick: mock(),
  onLoginClick: mock(),
  onLogout: mock(),
} as unknown as AccountNav;

beforeEach(() => {
  calls = [];
  respondWith([]);
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

describe('LiveView', () => {
  it('shows the page title', async () => {
    renderWithRouter(<LiveView account={account} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Now live' })).toBeInTheDocument();
    await screen.findByText('No auctions are live right now.');
  });

  it('shows only the listings whose auction is still open', async () => {
    respondWith([
      makeListing(1, 'Open Jersey', new Date(Date.now() + 2 * HOUR).toISOString()),
      makeListing(2, 'Ended Jersey', new Date(Date.now() - HOUR).toISOString()),
      makeListing(3, 'No Auction Jersey', null),
    ]);
    renderWithRouter(<LiveView account={account} />);

    expect(await screen.findByRole('heading', { name: 'Open Jersey' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ended Jersey' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'No Auction Jersey' })).toBeNull();
  });

  it('does not show auctions that have not opened yet', async () => {
    respondWith([
      makeListing(1, 'Open Jersey', new Date(Date.now() + 2 * HOUR).toISOString()),
      makeScheduled(2, 'Scheduled Jersey', Date.now() + HOUR),
    ]);
    renderWithRouter(<LiveView account={account} />);

    expect(await screen.findByRole('heading', { name: 'Open Jersey' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Scheduled Jersey' })).toBeNull();
  });

  it('lists the auctions that end first at the top', async () => {
    respondWith([
      makeListing(1, 'Ends Later', new Date(Date.now() + 5 * HOUR).toISOString()),
      makeListing(2, 'Ends Soon', new Date(Date.now() + HOUR).toISOString()),
    ]);
    renderWithRouter(<LiveView account={account} />);

    await screen.findByRole('heading', { name: 'Ends Soon' });
    const titles = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(titles).toEqual(['Ends Soon', 'Ends Later']);
  });

  it('tells the visitor when no auction is live', async () => {
    respondWith([makeListing(1, 'Ended Jersey', new Date(Date.now() - HOUR).toISOString())]);
    renderWithRouter(<LiveView account={account} />);

    expect(await screen.findByText('No auctions are live right now.')).toBeInTheDocument();
  });

  it('shows an error when the listings cannot be loaded', async () => {
    respondWith({}, 500);
    renderWithRouter(<LiveView account={account} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed with status 500');
  });

  it('shows the category filter and asks for the chosen category', async () => {
    const user = userEvent.setup();
    renderWithRouter(<LiveView account={account} />);

    await user.click(await screen.findByText('Player jerseys'));

    await screen.findByText('No auctions are live right now.');
    expect(calls.some((url) => url.includes('/api/listings?category=player-jerseys'))).toBe(true);
  });
});

/**
 * Tests for the "Coming soon" page (#158)
 *
 * Verifies:
 * 1. Only auctions scheduled to open in the future are shown, the soonest first
 * 2. They use the catalogue card, with the starting bid and when they open
 * 3. An empty state is shown when nothing is scheduled
 * 4. The category filter asks the API for the chosen category
 */
describe('ComingSoonView', () => {
  it('shows the page title and an empty state when nothing is scheduled', async () => {
    renderWithRouter(<ComingSoonView account={account} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Coming soon' })).toBeInTheDocument();
    expect(await screen.findByText('No auctions are scheduled to open yet. Check back soon.')).toBeInTheDocument();
  });

  it('shows only the auctions that have not opened yet', async () => {
    respondWith([
      makeScheduled(1, 'Scheduled Jersey', Date.now() + HOUR),
      makeListing(2, 'Open Jersey', new Date(Date.now() + 2 * HOUR).toISOString()),
      makeListing(3, 'Ended Jersey', new Date(Date.now() - HOUR).toISOString()),
      { ...makeScheduled(4, 'Cancelled Jersey', Date.now() + HOUR), auctionStatus: 'cancelled' },
    ]);
    renderWithRouter(<ComingSoonView account={account} />);

    expect(await screen.findByRole('heading', { name: 'Scheduled Jersey' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Open Jersey' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Ended Jersey' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Cancelled Jersey' })).toBeNull();
  });

  it('lists the auctions that open first at the top', async () => {
    respondWith([
      makeScheduled(1, 'Opens Later', Date.now() + 5 * HOUR),
      makeScheduled(2, 'Opens Soon', Date.now() + HOUR),
    ]);
    renderWithRouter(<ComingSoonView account={account} />);

    await screen.findByRole('heading', { name: 'Opens Soon' });
    const titles = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(titles).toEqual(['Opens Soon', 'Opens Later']);
  });

  it('shows the starting bid and when the auction opens', async () => {
    respondWith([makeScheduled(1, 'Scheduled Jersey', Date.now() + 2 * HOUR + 60_000)]);
    renderWithRouter(<ComingSoonView account={account} />);

    expect(await screen.findByText('starting bid')).toBeInTheDocument();
    expect(screen.getByText(/^Opens in 2 hours/)).toBeInTheDocument();
  });

  it('shows the category filter and asks for the chosen category', async () => {
    const user = userEvent.setup();
    renderWithRouter(<ComingSoonView account={account} />);

    await user.click(await screen.findByText('Player jerseys'));

    await screen.findByText('No auctions are scheduled to open yet. Check back soon.');
    expect(calls.some((url) => url.includes('/api/listings?category=player-jerseys'))).toBe(true);
  });
});