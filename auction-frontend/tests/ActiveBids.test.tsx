import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, screen } from '@testing-library/react';
import { ActiveBids } from '../src/components/ActiveBids';
import { renderWithRouter } from './setup/render';

const originalFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

describe('ActiveBids', () => {
  it('shows zero without calling the server when there is no token', () => {
    const fetchMock = mock();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderWithRouter(<ActiveBids token="" />);

    expect(screen.getByLabelText('Active bids count')).toHaveTextContent('0');
    expect(screen.getByText('You have no active bids at the moment.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows loading state and then renders active bids, hiding expired ones', async () => {
    const future = new Date(Date.now() + 3_600_000).toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();

    globalThis.fetch = mock(async (_url, init) => {
      expect((init?.headers as Record<string, string>)?.Authorization).toBe('Bearer tok-123');
      return new Response(
        JSON.stringify({
          activeBids: [
            {
              listingId: 10,
              title: 'Benfica Home Jersey',
              clubName: 'SL Benfica',
              image: '/images/benfica.png',
              currentHighestBid: 200,
              userHighestBid: 200,
              isHighestBidder: true,
              auctionEndsAt: future,
            },
            {
              listingId: 11,
              title: 'Arsenal Away Jersey',
              clubName: 'Arsenal FC',
              image: null,
              currentHighestBid: 300,
              userHighestBid: 250,
              isHighestBidder: false,
              auctionEndsAt: future,
            },
            {
              listingId: 12,
              title: 'Expired Shirt',
              clubName: 'Celtic FC',
              image: null,
              currentHighestBid: 100,
              userHighestBid: 100,
              isHighestBidder: true,
              auctionEndsAt: past,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    renderWithRouter(<ActiveBids token="tok-123" />);

    expect(screen.getByText('Loading your active bids…')).toBeInTheDocument();
    expect(await screen.findByText('Benfica Home Jersey')).toBeInTheDocument();

    expect(screen.getByLabelText('Active bids count')).toHaveTextContent('2');
    expect(screen.getByText('Highest bidder')).toBeInTheDocument();
    expect(screen.getByText('Outbid')).toBeInTheDocument();
    expect(screen.getByText('Your highest bid: €200')).toBeInTheDocument();
    expect(screen.getByText('Your highest bid: €250')).toBeInTheDocument();
    expect(screen.queryByText('Expired Shirt')).toBeNull();

    const links = screen.getAllByRole('link', { name: 'View auction' });
    expect(links[0]).toHaveAttribute('href', '/auction/10');
    expect(links[1]).toHaveAttribute('href', '/auction/11');
  });

  it('shows an error message when loading active bids fails', async () => {
    globalThis.fetch = mock(async () =>
      new Response(JSON.stringify({ error: 'server_error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as unknown as typeof fetch;

    renderWithRouter(<ActiveBids token="tok-123" />);

    expect(await screen.findByText('Could not load your active bids.')).toBeInTheDocument();
  });
});
