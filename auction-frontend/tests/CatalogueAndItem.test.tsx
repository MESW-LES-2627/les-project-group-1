import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClubPage } from '../src/catalogue/ClubPage';
import { ItemPage } from '../src/catalogue/ItemPage';
import { AuthenticityCard } from '../src/components/AuthenticityCard';
import { AuctionItemHeading } from '../src/components/AuctionItemHeading';
import { BidderControls } from '../src/components/BidderControls';
import { ListingGrid } from '../src/components/ListingGrid';
import { PlayerGallery, PlayerProfile } from '../src/components/PlayerDetails';
import { ItemContext } from '../src/auction/ItemContext';
import type { AuctionItem } from '../src/auction/types';
import { handlers } from './setup/testing-library';
import { renderWithRouter } from './setup/render';

const originalFetch = globalThis.fetch;

beforeEach(() => {
  localStorage.clear();
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

const sampleItem: AuctionItem = {
  subtitle: 'SL Benfica · Liga Portugal · 2025/26',
  tags: ['Worn', 'Signed'],
  images: ['/images/front.png', '/images/back.png'],
  player: {
    name: 'Antonio Silva',
    nickname: 'Tono',
    age: 22,
    position: 'Defender',
    number: 4,
    size: 'L',
    nationality: 'Portugal',
    placeOfBirth: 'Viseu',
    preferredFoot: 'Right',
  },
  club: { name: 'SL Benfica', logoUrl: null },
  causes: [],
};

describe('ClubPage', () => {
  it('renders the club profile, initials fallback, and its offered items', async () => {
    globalThis.fetch = mock(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain('/api/clubs/sl-benfica');
      return new Response(
        JSON.stringify({
          slug: 'sl-benfica',
          name: 'Sport Lisboa Benfica',
          description: 'Historic Portuguese club',
          logoUrl: null,
          listings: [
            {
              id: 42,
              title: 'Match Worn Jersey',
              playerName: 'Antonio Silva',
              season: '2025/26',
              competition: 'Liga Portugal',
              match: null,
              tags: ['Worn'],
              images: ['/images/jersey.png'],
              club: { slug: 'sl-benfica', name: 'Sport Lisboa Benfica', logoUrl: null },
              category: { id: 1, slug: 'player-jerseys', name: 'Player jerseys' },
              currentBid: 250,
              auctionStartsAt: new Date(Date.now() - 3_600_000).toISOString(),
              auctionEndsAt: new Date(Date.now() + 3_600_000).toISOString(),
              auctionStatus: 'active',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/club/sl-benfica']}>
        <Routes>
          <Route path="/club/:slug" element={<ClubPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Sport Lisboa Benfica' })).toBeInTheDocument();
    expect(screen.getByText('Historic Portuguese club')).toBeInTheDocument();
    expect(screen.getByText('SLB')).toBeInTheDocument();
    expect(screen.getByText('Match Worn Jersey')).toBeInTheDocument();
  });

  it('shows a not-found error and link back to the catalogue when club lookup fails', async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify({}), { status: 404 })) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/club/unknown']}>
        <Routes>
          <Route path="/club/:slug" element={<ClubPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Not found');
    expect(screen.getByRole('link', { name: 'Back to the catalogue' })).toHaveAttribute('href', '/');
  });
});

describe('ItemPage', () => {
  it('shows a 404 error when the listing does not exist', async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify({}), { status: 404 })) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/auction/999']}>
        <Routes>
          <Route path="/auction/:id" element={<ItemPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Not found');
    expect(screen.getByRole('link', { name: 'Back to the catalogue' })).toHaveAttribute('href', '/');
  });

  it('loads listing details, renders live auction view, description, and authenticity card', async () => {
    localStorage.setItem('bidderEmail', 'fan@feup.pt');
    localStorage.setItem('bidderToken', 'tok-123');

    globalThis.fetch = mock(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain('/api/listings/7');
      return new Response(
        JSON.stringify({
          id: 7,
          title: 'Champions League Jersey',
          playerName: 'Di Maria',
          season: '2025/26',
          competition: 'Champions League',
          match: 'Benfica vs Ajax',
          tags: ['Worn'],
          images: ['/images/shirt.png'],
          club: { slug: 'sl-benfica', name: 'SL Benfica', logoUrl: '/images/benfica.svg' },
          category: { id: 1, slug: 'player-jerseys', name: 'Player jerseys' },
          charity: {
            id: 3,
            name: 'Play for All',
            description: 'Youth sports',
            logoUrl: '/images/charity.png',
            country: 'PT',
          },
          donationPercentage: 15,
          currentBid: 300,
          auctionStartsAt: new Date(Date.now() - 3_600_000).toISOString(),
          auctionEndsAt: new Date(Date.now() + 3_600_000).toISOString(),
          auctionStatus: 'active',
          description: 'Match-worn jersey from the group stage.',
          player: sampleItem.player,
          authenticityNotes: 'Signed in club locker room.',
          evidenceImages: ['/images/evidence.png'],
          certificateCode: 'CERT-2026-007',
          verifiedAt: '2026-10-10T10:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/auction/7']}>
        <Routes>
          <Route path="/auction/:id" element={<ItemPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Connecting to live bid…')).toBeInTheDocument();

    act(() => {
      handlers.auction_state?.({
        itemName: 'Champions League Jersey',
        currentBid: 300,
        highestBidder: null,
        endTime: Date.now() + 3_600_000,
        isActive: true,
        bidCount: 0,
        bids: [],
      });
    });

    expect(await screen.findByRole('heading', { name: 'About this item' })).toBeInTheDocument();
    expect(screen.getByText('Match-worn jersey from the group stage.')).toBeInTheDocument();
    expect(screen.getByText('Signed in club locker room.')).toBeInTheDocument();
    expect(screen.getByText('CERT-2026-007')).toBeInTheDocument();
    expect(screen.getByText('Play for All')).toBeInTheDocument();
  });
});

describe('AuthenticityCard', () => {
  it('renders verification metadata and triggers window.print on PRINT click', async () => {
    const user = userEvent.setup();
    const originalPrint = window.print;
    const printMock = mock();
    window.print = printMock as typeof window.print;

    try {
      render(
        <AuthenticityCard
          listing={{
            authenticityNotes: 'Signed by club kit manager.',
            evidenceImages: ['/images/ev1.png'],
            certificateCode: 'CERT-999',
            verifiedAt: '2026-11-05T10:00:00Z',
          }}
        />
      );

      expect(screen.getByText(/Verified/)).toBeInTheDocument();
      expect(screen.getByText('Signed by club kit manager.')).toBeInTheDocument();
      expect(screen.getByAltText('Authenticity evidence')).toHaveAttribute('src', '/images/ev1.png');
      expect(screen.getByText('CERT-999')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'PRINT' }));
      expect(printMock).toHaveBeenCalledTimes(1);
    } finally {
      window.print = originalPrint;
    }
  });
});

describe('PlayerGallery, PlayerProfile, and AuctionItemHeading', () => {
  it('switches active image when clicking gallery thumbnails', async () => {
    const user = userEvent.setup();
    const onImageChange = mock();

    render(
      <ItemContext.Provider value={sampleItem}>
        <AuctionItemHeading itemName="Signed Shirt" />
        <PlayerGallery itemName="Signed Shirt" activeImage={0} onImageChange={onImageChange} />
        <PlayerProfile />
      </ItemContext.Provider>
    );

    expect(screen.getByRole('heading', { name: 'Signed Shirt' })).toBeInTheDocument();
    expect(screen.getByText('Worn')).toBeInTheDocument();
    expect(screen.getByText('Signed')).toBeInTheDocument();
    expect(screen.getByText('SL Benfica · Liga Portugal · 2025/26')).toBeInTheDocument();
    expect(screen.getByAltText('Signed Shirt')).toHaveAttribute('src', '/images/front.png');

    await user.click(screen.getByRole('button', { name: 'Show image 2' }));
    expect(onImageChange).toHaveBeenCalledWith(1);

    expect(screen.getByText('Antonio Silva')).toBeInTheDocument();
    expect(screen.getByText('SB')).toBeInTheDocument();
    expect(screen.getByText('Defender')).toBeInTheDocument();
    expect(screen.getByText('Portugal')).toBeInTheDocument();
  });

  it('omits PlayerProfile when player is null', () => {
    render(
      <ItemContext.Provider value={{ ...sampleItem, player: null }}>
        <PlayerProfile />
      </ItemContext.Provider>
    );
    expect(screen.queryByText('Age')).toBeNull();
  });
});

describe('ListingGrid', () => {
  it('shows empty state when empty and renders cards when populated', () => {
    const { rerender } = renderWithRouter(<ListingGrid listings={[]} />);
    expect(screen.getByText('No items found.')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <ListingGrid
          listings={[
            {
              id: 5,
              title: 'Porto Jersey',
              playerName: null,
              season: null,
              competition: null,
              match: null,
              tags: [],
              images: ['/images/p.png'],
              club: { slug: 'fc-porto', name: 'FC Porto', logoUrl: null },
              category: { id: 1, slug: 'team-jerseys', name: 'Team jerseys' },
              currentBid: 90,
              auctionStartsAt: new Date(Date.now() - 10_000).toISOString(),
              auctionEndsAt: new Date(Date.now() + 100_000).toISOString(),
              auctionStatus: 'active',
            },
          ]}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('Porto Jersey')).toBeInTheDocument();
  });
});

describe('BidderControls', () => {
  it('renders bidder id, handles email change & reset, and displays reset error', async () => {
    const user = userEvent.setup();
    const onChangeEmail = mock();
    const onReset = mock();

    const { rerender } = render(
      <BidderControls
        bidderId="abcdef123456"
        onChangeEmail={onChangeEmail}
        onReset={onReset}
        isResetting={false}
        resetError=""
      />
    );

    expect(screen.getByText('abcdef')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'change email' }));
    expect(onChangeEmail).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Reset auction' }));
    expect(onReset).toHaveBeenCalledTimes(1);

    rerender(
      <BidderControls
        bidderId="abcdef123456"
        onChangeEmail={onChangeEmail}
        onReset={onReset}
        isResetting={true}
        resetError="Failed to reset"
      />
    );

    expect(screen.getByRole('button', { name: 'Reset auction' })).toBeDisabled();
    expect(screen.getByText('Resetting…')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to reset');
  });
});
