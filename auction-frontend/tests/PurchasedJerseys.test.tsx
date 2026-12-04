import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PurchasedJerseys } from '../src/components/PurchasedJerseys';
import { PurchaseDetailView } from '../src/profile/PurchasePage';

const originalFetch = globalThis.fetch;

function mockResponse(status: number, body: unknown) {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch;
}

// The purchases link to their details page, so they need a router.
function renderPurchases(token: string) {
  return render(
    <MemoryRouter>
      <PurchasedJerseys token={token} />
    </MemoryRouter>
  );
}

const paidPurchase = {
  id: 1,
  itemName: 'Velocity',
  amount: 56,
  status: 'paid',
  endedAt: '2026-11-05T01:00:00.000Z',
  paidAt: '2026-11-05T01:30:00.000Z',
  listingId: 4,
  image: '/velocity.png',
  clubName: 'Santos FC',
  donation: null,
};

const donation = { amount: 8.4, percentage: 15, charityName: 'Kick It Out', charityLogoUrl: null };

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

describe('PurchasedJerseys', () => {
  it('shows zero and an empty message when nothing was bought', async () => {
    mockResponse(200, { purchases: [] });
    renderPurchases('abc');

    expect(await screen.findByText("You haven't bought any jerseys yet.")).toBeInTheDocument();
    expect(screen.getByLabelText('Jerseys bought')).toHaveTextContent('0');
  });

  it('shows the count and each purchased jersey', async () => {
    mockResponse(200, {
      purchases: [paidPurchase],
    });
    renderPurchases('abc');

    expect(await screen.findByText('Velocity')).toBeInTheDocument();
    expect(screen.getByLabelText('Jerseys bought')).toHaveTextContent('1');
    expect(screen.getByText(/Paid on/)).toBeInTheDocument();
  });

  it('shows the final price, club and order status of each purchase', async () => {
    mockResponse(200, { purchases: [paidPurchase] });
    renderPurchases('abc');

    expect(await screen.findByText('€56')).toBeInTheDocument();
    expect(screen.getByText('Santos FC')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
  });

  it('shows the charitable impact of a purchase', async () => {
    mockResponse(200, { purchases: [{ ...paidPurchase, donation }] });
    renderPurchases('abc');

    expect(await screen.findByText('€8,4 donated to Kick It Out (15% of the final price)')).toBeInTheDocument();
  });

  it('shows no charitable impact when the sale had no charity', async () => {
    mockResponse(200, { purchases: [paidPurchase] });
    renderPurchases('abc');

    expect(await screen.findByText('Velocity')).toBeInTheDocument();
    expect(screen.queryByText(/donated to/)).not.toBeInTheDocument();
  });

  it('links each purchase to its details page', async () => {
    mockResponse(200, { purchases: [paidPurchase] });
    renderPurchases('abc');

     const link = await screen.findByRole('link', { name: 'View details' });
    expect(link).toHaveAttribute('href', '/purchases/1');
  });

  it('shows an error message when the request fails', async () => {
    mockResponse(500, { error: 'Internal server error.' });
    renderPurchases('abc');

    expect(await screen.findByText('Could not load your jerseys.')).toBeInTheDocument();
  });

  it('shows zero without calling the server when there is no token', () => {
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return new Response('{}');
    }) as unknown as typeof fetch;
    renderPurchases('');

    expect(screen.getByLabelText('Jerseys bought')).toHaveTextContent('0');
    expect(called).toBe(false);
  });
});

describe('PurchaseDetailView', () => {
  const detail = {
    ...paidPurchase,
    season: '2025/26',
    competition: 'Brasileirão',
    shipping: {
      fullName: 'Nadia Silva',
      street: 'Rua Dr. Roberto Frias',
      city: 'Porto',
      state: null,
      postalCode: '4200-465',
      country: 'PT',
    },
    authenticity: {
      authenticityNotes: 'Signed in front of the club staff.',
      evidenceImages: [],
      certificateCode: 'AC-2026-0004',
      verifiedAt: '2026-11-01T10:00:00.000Z',
    },
  };

  function renderDetail(purchaseId = 1) {
    return render(
      <MemoryRouter>
        <PurchaseDetailView token="abc" purchaseId={purchaseId} />
      </MemoryRouter>
    );
  }

  it('shows the item, final price, status and shipping address', async () => {
    mockResponse(200, { purchase: detail });
    renderDetail();

    expect(await screen.findByText('Velocity')).toBeInTheDocument();
    expect(screen.getByText('Santos FC · Brasileirão · 2025/26')).toBeInTheDocument();
    expect(screen.getByText('€56')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('Rua Dr. Roberto Frias')).toBeInTheDocument();
  });

  it('shows the charitable impact of the order', async () => {
    mockResponse(200, { purchase: { ...detail, donation } });
    renderDetail();

    expect(await screen.findByText('Charitable impact')).toBeInTheDocument();
    expect(screen.getByText('€8,4 donated to Kick It Out (15% of the final price)')).toBeInTheDocument();
  });

  it('shows the certificate of authenticity', async () => {
    mockResponse(200, { purchase: detail });
    renderDetail();

    expect(await screen.findByText('Certificate of authenticity')).toBeInTheDocument();
    expect(screen.getByText('AC-2026-0004')).toBeInTheDocument();
  });

  it('says when the certificate is not available', async () => {
    mockResponse(200, { purchase: { ...detail, authenticity: null } });
    renderDetail();

    expect(await screen.findByText('The certificate of authenticity is not available for this item.')).toBeInTheDocument();
  });

  it('shows a message when the order does not exist', async () => {
    mockResponse(404, { error: 'not_found' });
    renderDetail(99);

    expect(await screen.findByText("We couldn't find this order.")).toBeInTheDocument();
  });

  it('shows an error message when the request fails', async () => {
    mockResponse(500, { error: 'Internal server error.' });
    renderDetail();

    expect(await screen.findByText('Could not load your order.')).toBeInTheDocument();
  });
});