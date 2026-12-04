import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import type { AddressInfo } from 'node:net';
import Stripe from 'stripe';

// Configure external integrations before importing the server.
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || 'sk_test_orders_ci';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_test_orders_ci';
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 're_test_orders_ci';
process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

const { httpServer } = await import('../src/app');
const { prisma } = await import('../src/config/prisma');
const { env } = await import('../src/config/env');

const PREFIX = 'test-order-persistence';
const SESSION_ID = 'cs_test_order_persistence_001';
const PAYMENT_INTENT_ID = 'pi_test_order_persistence_001';
const WEBHOOK_SECRET = 'whsec_test_orders_ci';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

let baseUrl = '';
let buyerToken = '';
let clubToken = '';
let userId = 0;
let clubId = 0;
let categoryId = 0;
let listingId = 0;
let winnerId = 0;
let previousWebhookSecret = '';
let previousSecretKey = '';

async function cleanUp() {
  await prisma.order.deleteMany({ where: { stripeSessionId: { startsWith: 'cs_test_order_persistence' } } });
  await prisma.winner.deleteMany({ where: { itemName: { startsWith: PREFIX } } });
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.address.deleteMany({ where: { user: { email: { startsWith: PREFIX } } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

async function buildSignedWebhookRequest(sessionPayload: Record<string, unknown>) {
  const rawBody = JSON.stringify({
    id: `evt_test_${Date.now()}`,
    object: 'event',
    type: 'checkout.session.completed',
    data: { object: sessionPayload },
  });

  const signature = await stripe.webhooks.generateTestHeaderStringAsync({
    payload: rawBody,
    secret: WEBHOOK_SECRET,
  });

  return { rawBody, signature };
}

beforeAll(async () => {
  if (!httpServer.listening) {
    await new Promise<void>((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(0, '127.0.0.1', resolve);
    });
  }
  baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  previousWebhookSecret = env.stripeWebhookSecret;
  env.stripeWebhookSecret = WEBHOOK_SECRET;
  previousSecretKey = env.stripeSecretKey;
  env.stripeSecretKey = process.env.STRIPE_SECRET_KEY!;

  await cleanUp();

  const regBuyer = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: `${PREFIX}-buyer`,
      email: `${PREFIX}-buyer@feup.pt`,
      password: 'securepassword123',
      country: 'PT',
    }),
  });
  const buyerData = (await regBuyer.json()) as any;
  buyerToken = buyerData.token;
  userId = buyerData.user?.id ?? (await prisma.user.findUniqueOrThrow({ where: { email: `${PREFIX}-buyer@feup.pt` } })).id;

  await prisma.address.create({
    data: {
      userId,
      fullName: 'Ana Buyer',
      street: 'Rua Dr. Roberto Frias',
      city: 'Porto',
      state: 'Porto',
      postalCode: '4200-465',
      country: 'PT',
      isDefault: true,
    },
  });

  const regClubUser = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: `${PREFIX}-club`,
      email: `${PREFIX}-club@feup.pt`,
      password: 'securepassword123',
      country: 'PT',
    }),
  });
  clubToken = ((await regClubUser.json()) as any).token;
  const clubUser = await prisma.user.update({
    where: { email: `${PREFIX}-club@feup.pt` },
    data: { role: 'CLUB' },
  });

  const club = await prisma.club.create({
    data: { userId: clubUser.id, slug: PREFIX, name: `${PREFIX} FC`, status: 'approved' },
  });
  clubId = club.id;

  const category = await prisma.category.create({
    data: { slug: PREFIX, name: `${PREFIX} Category` },
  });
  categoryId = category.id;

  const listing = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} Signed Jersey`,
      description: 'Match worn jersey for order persistence test',
      status: 'verified',
      startingPrice: 100,
      verifiedAt: new Date(Date.now() - 120_000),
      auctionEndsAt: new Date(Date.now() - 60_000),
    },
  });
  listingId = listing.id;

  const winner = await prisma.winner.create({
    data: {
      itemName: `${PREFIX} Signed Jersey`,
      socketId: `${PREFIX}-buyer`,
      email: `${PREFIX}-buyer@feup.pt`,
      winningBid: 250,
      status: 'pending_payment',
      stripeSessionId: SESSION_ID,
      listingId,
      paymentDeadline: new Date(Date.now() + 48 * 60 * 60 * 1000),
    },
  });
  winnerId = winner.id;
});

afterAll(async () => {
  env.stripeWebhookSecret = previousWebhookSecret;
  env.stripeSecretKey = previousSecretKey;
  await cleanUp();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
});

describe('Order creation and persistence on Stripe webhook', () => {
  it('rejects webhook requests with an invalid Stripe signature', async () => {
    const res = await fetch(`${baseUrl}/api/stripe/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': 't=12345,v1=invalid_signature',
      },
      body: JSON.stringify({ type: 'checkout.session.completed' }),
    });
    expect(res.status).toBe(400);
  });

  it('creates and persists an order with item details, buyer info, shipping address, and Stripe IDs', async () => {
    const { rawBody, signature } = await buildSignedWebhookRequest({
      id: SESSION_ID,
      object: 'checkout.session',
      payment_status: 'paid',
      payment_intent: PAYMENT_INTENT_ID,
      amount_total: 25000,
      customer_details: { email: `${PREFIX}-buyer@feup.pt` },
      metadata: {
        winnerId: String(winnerId),
        listingId: String(listingId),
        userId: String(userId),
        clubId: String(clubId),
      },
    });

    const res = await fetch(`${baseUrl}/api/stripe/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': signature,
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);

    const updatedWinner = await prisma.winner.findUnique({ where: { id: winnerId } });
    expect(updatedWinner?.status).toBe('paid');
    expect(updatedWinner?.paidAt).not.toBeNull();

    const order = await prisma.order.findUnique({ where: { stripeSessionId: SESSION_ID } });
    expect(order).not.toBeNull();
    expect(order).toMatchObject({
      winnerId,
      listingId,
      userId,
      clubId,
      itemName: `${PREFIX} Signed Jersey`,
      buyerEmail: `${PREFIX}-buyer@feup.pt`,
      buyerUsername: `${PREFIX}-buyer`,
      paymentStatus: 'paid',
      stripeSessionId: SESSION_ID,
      stripePaymentIntentId: PAYMENT_INTENT_ID,
      shippingAddress: {
        fullName: 'Ana Buyer',
        street: 'Rua Dr. Roberto Frias',
        city: 'Porto',
        state: 'Porto',
        postalCode: '4200-465',
        country: 'PT',
      },
    });
    expect(Number(order!.amount)).toBe(250);
  });

  it('does not create duplicate orders when the same Stripe event is delivered twice', async () => {
    const { rawBody, signature } = await buildSignedWebhookRequest({
      id: SESSION_ID,
      object: 'checkout.session',
      payment_status: 'paid',
      payment_intent: PAYMENT_INTENT_ID,
      amount_total: 25000,
      customer_details: { email: `${PREFIX}-buyer@feup.pt` },
      metadata: {
        winnerId: String(winnerId),
        listingId: String(listingId),
        userId: String(userId),
        clubId: String(clubId),
      },
    });

    const res = await fetch(`${baseUrl}/api/stripe/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': signature,
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);

    const orders = await prisma.order.findMany({ where: { stripeSessionId: SESSION_ID } });
    expect(orders).toHaveLength(1);
  });

  it('allows the buyer and the club to retrieve the persisted order via API', async () => {
    const buyerRes = await fetch(`${baseUrl}/api/orders`, {
      headers: { Authorization: `Bearer ${buyerToken}` },
    });
    expect(buyerRes.status).toBe(200);
    const buyerData = (await buyerRes.json()) as any;
    const buyerList = Array.isArray(buyerData) ? buyerData : (buyerData.items ?? buyerData.orders ?? []);
    expect(buyerList.some((o: any) => o.stripeSessionId === SESSION_ID)).toBe(true);

    const clubRes = await fetch(`${baseUrl}/api/orders/club`, {
      headers: { Authorization: `Bearer ${clubToken}` },
    });
    expect(clubRes.status).toBe(200);
    const clubData = (await clubRes.json()) as any;
    const clubList = Array.isArray(clubData) ? clubData : (clubData.items ?? clubData.orders ?? []);
    expect(clubList.some((o: any) => o.stripeSessionId === SESSION_ID)).toBe(true);
  });
});