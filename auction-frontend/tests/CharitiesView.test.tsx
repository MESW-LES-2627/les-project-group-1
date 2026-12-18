import { afterEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CharitiesView } from '../src/charities/CharitiesView';
import { CharityView } from '../src/charities/CharityPage';
import type { Charity } from '../src/charities/data';
import type { AccountNav } from '../src/auction/types';
import { renderWithRouter } from './setup/render';

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

const originalFetch = globalThis.fetch;

const CHARITIES: Charity[] = [
  {
    id: 1,
    name: 'Goal for Kids',
    description: 'Free coaching and kit for children from low-income neighbourhoods.',
    logoUrl: '/images/charities/goal-for-kids.svg',
    country: 'PT',
    verified: true,
    auctionCount: 8,
    raised: 120.5,
  },
  {
    id: 2,
    name: 'Second Half Foundation',
    description: 'Helps retired athletes recover from injury and return to everyday life.',
    logoUrl: '/images/charities/second-half-foundation.svg',
    country: 'GB',
    verified: true,
    auctionCount: 5,
    raised: 30,
  },
];

function respondWith(charities: Charity[]) {
  globalThis.fetch = mock(async () =>
    new Response(JSON.stringify(charities), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  ) as unknown as typeof fetch;
}

const account = {
  isLoggedIn: false,
  onSignUpClick: mock(),
  onLoginClick: mock(),
  onLogout: mock(),
} as unknown as AccountNav;

describe('CharitiesView', () => {
  it('shows the page title', () => {
    respondWith(CHARITIES);
    renderWithRouter(<CharitiesView account={account} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Charities' })).toBeInTheDocument();
  });

  it('shows a card for every verified charity returned by the API', async () => {
    respondWith(CHARITIES);
    renderWithRouter(<CharitiesView account={account} />);

    const cards = await screen.findAllByRole('article');
    expect(cards.length).toBe(CHARITIES.length);
    for (const charity of CHARITIES) {
      expect(screen.getByRole('heading', { name: charity.name })).toBeInTheDocument();
    }
  });

  it('shows the country and number of auctions for each charity', async () => {
    respondWith(CHARITIES);
    renderWithRouter(<CharitiesView account={account} />);

    const first = within((await screen.findAllByRole('article'))[0]);
    expect(first.getByText(/Portugal/)).toBeInTheDocument();
    expect(first.getByText(String(CHARITIES[0].auctionCount))).toBeInTheDocument();
  });

  it('shows the total raised for all charities', async () => {
    respondWith(CHARITIES);
    renderWithRouter(<CharitiesView account={account} />);

    expect(await screen.findByText('€150,5 raised for charity so far')).toBeInTheDocument();
  });

  it('hides the total when nothing has been raised yet', async () => {
    respondWith(CHARITIES.map((charity) => ({ ...charity, raised: 0 })));
    renderWithRouter(<CharitiesView account={account} />);

    await screen.findAllByRole('article');
    expect(screen.queryByText(/raised for charity so far/)).toBeNull();
  });

  it('links each card to the page of its charity', async () => {
    respondWith(CHARITIES);
    renderWithRouter(<CharitiesView account={account} />);

    const link = await screen.findByRole('link', { name: 'See the auctions supporting Goal for Kids' });
    expect(link).toHaveAttribute('href', '/charities/1');
  });

  it('shows a logo on every card', async () => {
    respondWith(CHARITIES);
    renderWithRouter(<CharitiesView account={account} />);

    await screen.findAllByRole('article');
    for (const charity of CHARITIES) {
      expect(screen.getByAltText(`${charity.name} logo`)).toHaveAttribute('src', charity.logoUrl!);
    }
  });

  it('shows an error when the charities cannot be loaded', async () => {
    globalThis.fetch = mock(async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
    renderWithRouter(<CharitiesView account={account} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed with status 500');
  });
});

/**
 * Tests for the charity page (/charities/:id)
 *
 * Verifies:
 * 1. The page asks the API for the charity in the address and shows its name
 * 2. The auctions that support it are shown with the catalogue card, linking to their auction page
 * 3. A charity with no auctions shows an empty state
 * 4. A charity that doesn't exist shows an error
 */
describe('CharityView', () => {
  const LISTING = {
    id: 42,
    title: 'Signed Benfica Home Shirt',
    playerName: 'Rui Costa',
    season: '1993/94',
    competition: 'Primeira Liga',
    match: null,
    tags: ['signed'],
    images: ['/images/items/sl-benfica/squad-front.png'],
    club: { slug: 'sl-benfica', name: 'SL Benfica', logoUrl: null },
    category: { id: 1, slug: 'football', name: 'Football' },
    currentBid: 150,
    auctionStartsAt: null,
    auctionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
    auctionStatus: 'active',
  };

  function respondWithCharity(body: unknown, status = 200) {
    const fetchMock = mock(async () =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  }

  function renderCharity(id = 1) {
    return render(
      <MemoryRouter initialEntries={[`/charities/${id}`]}>
        <Routes>
          <Route path="/charities/:id" element={<CharityView account={account} />} />
        </Routes>
      </MemoryRouter>
    );
  }

  it('asks the API for the charity in the address and shows its name', async () => {
    const fetchMock = respondWithCharity({ ...CHARITIES[1], listings: [] });
    renderCharity(2);

    expect(await screen.findByRole('heading', { level: 1, name: 'Second Half Foundation' })).toBeInTheDocument();
    expect(screen.getByText('€30 raised for this charity so far')).toBeInTheDocument();
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('/api/charities/2');
  });

  it('shows the auctions that support it with the catalogue card', async () => {
    respondWithCharity({ ...CHARITIES[0], listings: [LISTING] });
    renderCharity();

    expect(await screen.findByRole('heading', { name: 'Auctions supporting this cause' })).toBeInTheDocument();
    expect(screen.getByText('Signed Benfica Home Shirt')).toBeInTheDocument();
    const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(links).toContain('/auction/42');
    expect(screen.queryByText(/No auctions support this charity yet/)).toBeNull();
  });

  it('shows an empty state when no auctions support the charity', async () => {
    respondWithCharity({ ...CHARITIES[0], auctionCount: 0, listings: [] });
    renderCharity();

    expect(await screen.findByText('No auctions support this charity yet. Check back soon.')).toBeInTheDocument();
  });

  it('shows an error when the charity does not exist', async () => {
    respondWithCharity({}, 404);
    renderCharity(99);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
