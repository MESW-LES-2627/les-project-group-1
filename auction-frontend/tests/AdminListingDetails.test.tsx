import { afterEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';
import { AdminListingDetailsDialog } from '../src/dashboard/components/dashboard/admin-listing-details-dialog';

const NOW = Date.now();
const HOUR = 3_600_000;

afterEach(cleanup);

function listing(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    categoryId: 1,
    category: { slug: 'player-jerseys', name: 'Player jerseys' },
    title: 'Signed final shirt',
    playerName: 'Test Player',
    playerDetails: null,
    season: '2024/25',
    competition: 'Liga',
    match: null,
    tags: [],
    description: 'Worn in the final.',
    images: [],
    status: 'verified',
    authenticityNotes: null,
    evidenceImages: [],
    certificateCode: null,
    startingPrice: 100,
    auctionStartsAt: new Date(NOW - 4 * HOUR).toISOString(),
    auctionEndsAt: new Date(NOW - HOUR).toISOString(),
    cancelledAt: null,
    auctionStatus: 'completed',
    canCancel: false,
    createdAt: new Date(NOW - 5 * HOUR).toISOString(),
    verifiedAt: new Date(NOW - 4 * HOUR).toISOString(),
    winner: null,
    ...overrides,
  } as any;
}

describe('AdminListingDetailsDialog winner', () => {
  it('shows the winner, the winning bid and the payment status of a completed auction', () => {
    const shown = listing({
      winner: { username: 'carol', amount: 200, status: 'paid', endedAt: new Date(NOW - HOUR).toISOString() },
    });

    render(<AdminListingDetailsDialog listing={shown} onClose={mock()} />);

    expect(screen.getByText('Winner')).toBeInTheDocument();
    expect(screen.getByText('carol')).toBeInTheDocument();
    expect(screen.getByText('€200.00')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
  });

    it('shows the amount donated once the sale is paid', () => {
    const donation = { amount: 30, percentage: 15, charityName: 'Kick It Out' };
    const shown = listing({
      winner: { username: 'carol', amount: 200, status: 'paid', endedAt: new Date(NOW - HOUR).toISOString(), donation },
    });

    render(<AdminListingDetailsDialog listing={shown} onClose={mock()} />);

    expect(screen.getByText('Donation')).toBeInTheDocument();
    expect(screen.getByText('€30.00 to Kick It Out (15%)')).toBeInTheDocument();
  });

  it('shows no donation while the winner has not paid', () => {
    const shown = listing({
      winner: { username: 'carol', amount: 200, status: 'pending_payment', endedAt: new Date(NOW - HOUR).toISOString(), donation: null },
    });

    render(<AdminListingDetailsDialog listing={shown} onClose={mock()} />);

    expect(screen.queryByText('Donation')).toBeNull();
  });

  it('says there is no winner when a completed auction had no bids', () => {
    render(<AdminListingDetailsDialog listing={listing()} onClose={mock()} />);

    expect(screen.getByText('No winner (no bids)')).toBeInTheDocument();
  });

  it('shows no winner for an auction that has not ended', () => {
    render(<AdminListingDetailsDialog listing={listing({ auctionStatus: 'active' })} onClose={mock()} />);

    expect(screen.queryByText('Winner')).toBeNull();
  });
});