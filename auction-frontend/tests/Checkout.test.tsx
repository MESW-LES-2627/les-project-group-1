import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CheckoutView } from '../src/checkout/CheckoutView';
import { CheckoutSuccessView } from '../src/checkout/CheckoutSuccessView';
import { WonItems } from '../src/components/WonItems';

const originalFetch = globalThis.fetch;

type Route = { status: number; body: unknown };
let routes: Record<string, Route | Route[]> = {};
let calls: { url: string; init?: RequestInit }[] = [];

/** Fake API: answers by "METHOD /path". A list answers its entries in order (the last one repeats). */
function installFetch() {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const path = url.slice(url.indexOf('/api/')).split('?')[0];
    const key = `${init?.method ?? 'GET'} ${path}`;
    const entry = routes[key];
    const route = Array.isArray(entry) ? (entry.length > 1 ? entry.shift()! : entry[0]!) : entry;
    const { status, body } = route ?? { status: 404, body: { error: 'not_found' } };
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
}

const pendingItem = {
  id: 7,
  itemName: 'Signed Jersey',
  amount: 120,
  status: 'pending_payment',
  endedAt: '2026-12-01T10:00:00.000Z',
  paidAt: null,
  shipping: null,
};

const defaultAddress = {
  id: 3,
  fullName: 'Maria Silva',
  street: 'Avenida Central 42',
  city: 'Porto',
  state: null,
  postalCode: '4000-100',
  country: 'PT',
  isDefault: true,
};

beforeEach(() => {
  routes = {};
  calls = [];
  installFetch();
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

function renderInRouter(ui: React.ReactNode) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe('WonItems', () => {
  it('lists only the items still to pay, each linking to its checkout page', async () => {
    routes['GET /api/users/me/won-items'] = {
      status: 200,
      body: { wonItems: [pendingItem, { ...pendingItem, id: 8, itemName: 'Old Boots', status: 'paid' }] },
    };
    renderInRouter(<WonItems token="abc" />);

    expect(await screen.findByText('Signed Jersey')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CHECKOUT' })).toHaveAttribute('href', '/checkout/7');
    expect(screen.queryByText('Old Boots')).toBeNull(); // paid items are under "My jerseys"
    expect(screen.getByLabelText('Awaiting payment')).toHaveTextContent('1');
  });

  it('links the item title to its auction page', async () => {
    routes['GET /api/users/me/won-items'] = { status: 200, body: { wonItems: [{ ...pendingItem, listingId: 4 }] } };
    renderInRouter(<WonItems token="abc" />);

    const title = await screen.findByRole('link', { name: 'Signed Jersey' });
    expect(title).toHaveAttribute('href', '/auction/4');
  });

  it('shows the title as plain text when the order has no auction', async () => {
    routes['GET /api/users/me/won-items'] = { status: 200, body: { wonItems: [{ ...pendingItem, listingId: null }] } };
    renderInRouter(<WonItems token="abc" />);

    expect(await screen.findByText('Signed Jersey')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Signed Jersey' })).toBeNull();
  });

  it('shows how long the winner has left to pay', async () => {
    const deadline = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    routes['GET /api/users/me/won-items'] = {
      status: 200,
      body: { wonItems: [{ ...pendingItem, paymentDeadline: deadline }] },
    };
    renderInRouter(<WonItems token="abc" />);

    const timer = await screen.findByRole('timer');
    expect(timer).toHaveTextContent(/Pay within 1 hour|Pay within 2 hours/);
    expect(screen.getByRole('link', { name: 'CHECKOUT' })).toBeInTheDocument();
  });

  it('marks the payment window as expired and stops offering checkout', async () => {
    routes['GET /api/users/me/won-items'] = {
      status: 200,
      body: { wonItems: [{ ...pendingItem, paymentDeadline: new Date(Date.now() - 1000).toISOString() }] },
    };
    renderInRouter(<WonItems token="abc" />);

    expect(await screen.findByText('Payment window expired')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'CHECKOUT' })).toBeNull();
  });

  it('shows an empty message when everything is paid', async () => {
    routes['GET /api/users/me/won-items'] = {
      status: 200,
      body: { wonItems: [{ ...pendingItem, status: 'paid' }] },
    };
    renderInRouter(<WonItems token="abc" />);
    expect(await screen.findByText('You have nothing to pay right now.')).toBeInTheDocument();
    expect(screen.getByLabelText('Awaiting payment')).toHaveTextContent('0');
  });
});

describe('CheckoutView', () => {
  it('fills the form with the default address and redirects to Stripe with the confirmed details', async () => {
    routes['GET /api/checkout/7'] = { status: 200, body: { item: pendingItem } };
    routes['GET /api/addresses'] = { status: 200, body: [defaultAddress] };
    routes['POST /api/checkout/7'] = { status: 200, body: { url: 'https://checkout.stripe.com/c/pay/cs_test_1' } };
    const redirected: string[] = [];

    renderInRouter(<CheckoutView token="abc" winnerId={7} redirect={(url) => redirected.push(url)} />);

    expect(await screen.findByText('Signed Jersey')).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveValue('Maria Silva');
    expect(screen.getByLabelText('City')).toHaveValue('Porto');

    await userEvent.click(screen.getByRole('button', { name: /PAY/ }));

    await waitFor(() => expect(redirected).toEqual(['https://checkout.stripe.com/c/pay/cs_test_1']));
    const post = calls.find((c) => c.init?.method === 'POST')!;
    expect(JSON.parse(String(post.init!.body))).toEqual({
      fullName: 'Maria Silva',
      street: 'Avenida Central 42',
      city: 'Porto',
      state: '',
      postalCode: '4000-100',
      country: 'PT',
      saveAddress: false,
    });
  });

  it('lets the buyer edit the shipping details and save them as a new address', async () => {
    routes['GET /api/checkout/7'] = { status: 200, body: { item: pendingItem } };
    routes['GET /api/addresses'] = { status: 200, body: [defaultAddress] };
    routes['POST /api/checkout/7'] = { status: 200, body: { url: 'https://checkout.stripe.com/x' } };

    renderInRouter(<CheckoutView token="abc" winnerId={7} redirect={() => {}} />);

    const street = await screen.findByLabelText('Street address');
    await userEvent.clear(street);
    await userEvent.type(street, 'Rua Nova 5');
    await userEvent.click(screen.getByLabelText('Save this address to my profile'));
    await userEvent.click(screen.getByRole('button', { name: /PAY/ }));

    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    const body = JSON.parse(String(calls.find((c) => c.init?.method === 'POST')!.init!.body));
    expect(body.street).toBe('Rua Nova 5');
    expect(body.saveAddress).toBe(true);
  });

  it('starts empty when the buyer has no saved address', async () => {
    routes['GET /api/checkout/7'] = { status: 200, body: { item: pendingItem } };
    routes['GET /api/addresses'] = { status: 200, body: [] };
    renderInRouter(<CheckoutView token="abc" winnerId={7} redirect={() => {}} />);

    expect(await screen.findByLabelText('Full name')).toHaveValue('');
    expect(screen.queryByLabelText('Saved addresses')).toBeNull();
  });

  it('tells the buyer when they came back from Stripe without paying', async () => {
    routes['GET /api/checkout/7'] = { status: 200, body: { item: pendingItem } };
    routes['GET /api/addresses'] = { status: 200, body: [] };
    renderInRouter(<CheckoutView token="abc" winnerId={7} cancelled redirect={() => {}} />);

    expect(await screen.findByText(/payment was cancelled and you were not charged/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PAY/ })).toBeInTheDocument();
  });

  it('shows an error and stays on the page when the payment cannot start', async () => {
    routes['GET /api/checkout/7'] = { status: 200, body: { item: pendingItem } };
    routes['GET /api/addresses'] = { status: 200, body: [defaultAddress] };
    routes['POST /api/checkout/7'] = { status: 502, body: { error: 'payment_unavailable' } };
    const redirected: string[] = [];

    renderInRouter(<CheckoutView token="abc" winnerId={7} redirect={(url) => redirected.push(url)} />);
    await userEvent.click(await screen.findByRole('button', { name: /PAY/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('payment service is not available');
    expect(redirected).toEqual([]);
    expect(screen.getByRole('button', { name: /PAY/ })).not.toBeDisabled();
  });

  it('does not offer to pay an item that is already paid', async () => {
    routes['GET /api/checkout/7'] = { status: 200, body: { item: { ...pendingItem, status: 'paid' } } };
    routes['GET /api/addresses'] = { status: 200, body: [] };
    renderInRouter(<CheckoutView token="abc" winnerId={7} redirect={() => {}} />);

    expect(await screen.findByText(/already paid/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /PAY/ })).toBeNull();
  });

  it('says so when the order does not exist or belongs to someone else', async () => {
    routes['GET /api/checkout/7'] = { status: 404, body: { error: 'not_found' } };
    routes['GET /api/addresses'] = { status: 200, body: [] };
    renderInRouter(<CheckoutView token="abc" winnerId={7} redirect={() => {}} />);

    expect(await screen.findByText("We couldn't find this order.")).toBeInTheDocument();
  });
});

describe('CheckoutSuccessView', () => {
  it('waits for the payment confirmation and then shows it', async () => {
    routes['GET /api/checkout/7'] = [
      { status: 200, body: { item: pendingItem } },
      { status: 200, body: { item: { ...pendingItem, status: 'paid' } } },
    ];
    renderInRouter(<CheckoutSuccessView token="abc" winnerId={7} pollMs={10} />);

    expect(screen.getByText('Confirming your payment…')).toBeInTheDocument();
    expect(await screen.findByText('Payment received')).toBeInTheDocument();
  });

  it('shows the charitable impact of the sale once paid', async () => {
    const donation = { amount: 18, percentage: 15, charityName: 'Kick It Out', charityLogoUrl: null };
    routes['GET /api/checkout/7'] = { status: 200, body: { item: { ...pendingItem, status: 'paid', donation } } };
    renderInRouter(<CheckoutSuccessView token="abc" winnerId={7} pollMs={10} />);

    expect(await screen.findByText('€18 donated to Kick It Out (15% of the final price)')).toBeInTheDocument();
  });

  it('stops checking after a few attempts if the confirmation is late', async () => {
    routes['GET /api/checkout/7'] = { status: 200, body: { item: pendingItem } };
    renderInRouter(<CheckoutSuccessView token="abc" winnerId={7} pollMs={5} maxAttempts={3} />);

    expect(await screen.findByText(/haven't received the confirmation/)).toBeInTheDocument();
    expect(calls.length).toBe(3);
  });
});
