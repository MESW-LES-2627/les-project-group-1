import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CataloguePage } from '../src/catalogue/CataloguePage';
import { renderWithRouter } from './setup/render';

const originalFetch = globalThis.fetch;
let clubStatus = 'approved';
let requestedUrls: string[] = [];
let failListings = false;
let listingsPayload = [
  {
    id: 1,
    title: 'Signed Home Shirt',
    playerName: 'Diogo Costa',
    season: '2025/26',
    competition: 'Liga Portugal',
    match: null,
    tags: ['Worn'],
    images: ['/images/shirt.png'],
    club: { slug: 'fc-porto', name: 'FC Porto', logoUrl: null },
    category: { id: 1, slug: 'player-jerseys', name: 'Player jerseys' },
    currentBid: 180,
    auctionStartsAt: new Date(Date.now() - 3_600_000).toISOString(),
    auctionEndsAt: new Date(Date.now() + 3_600_000).toISOString(),
    auctionStatus: 'active',
  },
];

beforeEach(() => {
  localStorage.clear();
  clubStatus = 'approved';
  requestedUrls = [];
  failListings = false;
  listingsPayload = [
    {
      id: 1,
      title: 'Signed Home Shirt',
      playerName: 'Diogo Costa',
      season: '2025/26',
      competition: 'Liga Portugal',
      match: null,
      tags: ['Worn'],
      images: ['/images/shirt.png'],
      club: { slug: 'fc-porto', name: 'FC Porto', logoUrl: null },
      category: { id: 1, slug: 'player-jerseys', name: 'Player jerseys' },
      currentBid: 180,
      auctionStartsAt: new Date(Date.now() - 3_600_000).toISOString(),
      auctionEndsAt: new Date(Date.now() + 3_600_000).toISOString(),
      auctionStatus: 'active',
    },
  ];
  localStorage.setItem('bidderEmail', 'club@feup.pt');
  localStorage.setItem('bidderUsername', 'club');
  localStorage.setItem('bidderToken', 'club-token');
  localStorage.setItem('bidderRole', 'CLUB');
  localStorage.setItem('bidderClubStatus', clubStatus);

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedUrls.push(url);
    if (failListings && url.includes('/api/listings')) {
      return new Response(JSON.stringify({ error: 'down' }), { status: 500 });
    }
    const body = url.endsWith('/api/clubs/me')
      ? { name: 'Test FC', status: clubStatus }
      : url.endsWith('/api/categories')
        ? [
            { id: 1, slug: 'player-jerseys', name: 'Player jerseys' },
            { id: 2, slug: 'team-jerseys', name: 'Team jerseys' },
          ]
        : listingsPayload;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

describe('CataloguePage: new auction button', () => {
  it('shows the button to an approved club', async () => {
    renderWithRouter(<CataloguePage />);

    expect(await screen.findByRole('link', { name: '+ NEW AUCTION' })).toHaveAttribute('href', '/listings/new');
  });

  it('hides the button from a club that has not been approved', async () => {
    clubStatus = 'pending';
    localStorage.setItem('bidderClubStatus', 'pending');
    renderWithRouter(<CataloguePage />);

    await screen.findByText('Memorabilia');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('link', { name: '+ NEW AUCTION' })).toBeNull();
  });
});

describe('CataloguePage: browsing, filtering, and search', () => {
  it('renders listings from the API and filters by category', async () => {
    const user = userEvent.setup();
    renderWithRouter(<CataloguePage />);

    expect(await screen.findByText('Signed Home Shirt')).toBeInTheDocument();

    const teamCategoryBtn = await screen.findByRole('button', { name: 'Team jerseys' });
    await user.click(teamCategoryBtn);

    await waitFor(() => {
      expect(requestedUrls.some((url) => url.includes('/api/listings?category=team-jerseys'))).toBe(true);
    });
  });

  it('debounces the navbar search query and requests matching listings', async () => {
    const user = userEvent.setup();
    renderWithRouter(<CataloguePage />);

    const searchInput = await screen.findByRole('searchbox');
    await user.type(searchInput, 'Benfica');

    await waitFor(
      () => {
        expect(requestedUrls.some((url) => url.includes('/api/listings?search=Benfica'))).toBe(true);
      },
      { timeout: 1500 }
    );
  });

  it('shows an empty message when no items match and an alert when listings fail to load', async () => {
    listingsPayload = [];
    const { unmount } = renderWithRouter(<CataloguePage />);
    expect(await screen.findByText('No items found.')).toBeInTheDocument();
    unmount();

    failListings = true;
    renderWithRouter(<CataloguePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed with status 500');
  });
});
