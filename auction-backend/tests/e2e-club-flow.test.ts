import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import Stripe from "stripe";
import type { Server } from "socket.io";

// No real emails or Stripe calls from this file.
process.env.RESEND_API_KEY = "re_test_e2e_club_flow";
process.env.STRIPE_SECRET_KEY = "sk_test_e2e_club_flow";

const { httpServer } = await import("../src/app");
const { prisma } = await import("../src/config/prisma");
const { env } = await import("../src/config/env");
const { setStripeClient } = await import("../src/services/stripe.service");
const { evictRoom, getRoom, tickAuctions } = await import("../src/services/auction.service");
const { removeUploadedFiles } = await import("../src/utils/imageFiles");

/**
 * End-to-end club journey, through the API: the club creates a listing, the admin verifies it,
 * a buyer bids, the auction ends, the buyer pays, and the club sees the sale.
 * Everything this file creates uses the "test-e2e-club" prefix and is deleted at the end.
 */

const PORT = 3031;
const BASE_URL = `http://localhost:${PORT}`;
const PREFIX = "test-e2e-club";
const PASSWORD = "e2eclubpassword123";
const WEBHOOK_SECRET = "whsec_e2e_club_flow";
const TITLE = `${PREFIX} signed home jersey`;

// Smallest valid PNG (1x1), so the server's image check accepts it
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);

const SHIPPING = {
  fullName: "Ana Silva",
  street: "Rua do Estádio 1",
  city: "Porto",
  state: "",
  postalCode: "4000-001",
  country: "Portugal",
};

// Fake Stripe: records the sessions instead of calling the Stripe API. Webhook signatures are real.
const realStripe = new Stripe("sk_test_e2e_club_flow");
const sessions: Stripe.Checkout.SessionCreateParams[] = [];
const fakeStripe = {
  checkout: {
    sessions: {
      create: async (params: Stripe.Checkout.SessionCreateParams) => {
        sessions.push(params);
        const id = `cs_test_e2e_club_${sessions.length}`;
        return { id, url: `https://checkout.stripe.test/${id}` };
      },
      retrieve: async (id: string) => ({ id, payment_status: "unpaid" }),
      expire: async (id: string) => ({ id }),
    },
  },
  webhooks: realStripe.webhooks,
} as unknown as Stripe;

let clubToken = "";
let buyerToken = "";
let adminToken = "";
let categoryId = 0;
let previousWebhookSecret = "";

async function createUser(name: string, role: "CLUB" | "BUYER" | "ADMIN") {
  const user = await prisma.user.create({
    data: {
      username: `${PREFIX}-${name}`,
      email: `${PREFIX}-${name}@example.com`,
      passwordHash: await Bun.password.hash(PASSWORD, { algorithm: "argon2id" }),
      country: "PT",
      role,
    },
  });
  if (role === "CLUB") {
    await prisma.club.create({
      data: { userId: user.id, slug: `${PREFIX}-${name}`, name: `${PREFIX} ${name}`, status: "approved" },
    });
  }
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: PASSWORD }),
  });
  const data: any = await res.json();
  return data.token as string;
}

async function cleanUp() {
  const listings = await prisma.listing.findMany({
    where: { club: { slug: { startsWith: PREFIX } } },
    select: { id: true, images: true, evidenceImages: true },
  });
  for (const listing of listings) evictRoom(String(listing.id));
  await removeUploadedFiles(listings.flatMap((l) => [...l.images, ...l.evidenceImages]));
  await prisma.order.deleteMany({ where: { winner: { email: { startsWith: PREFIX } } } });
  await prisma.winner.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.bid.deleteMany({ where: { listing: { club: { slug: { startsWith: PREFIX } } } } });
  await prisma.listing.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

function api(path: string, token: string, method = "GET", body?: unknown) {
  return fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function sendWebhook(event: unknown) {
  const payload = JSON.stringify(event);
  const signature = await realStripe.webhooks.generateTestHeaderStringAsync({ payload, secret: WEBHOOK_SECRET });
  return fetch(`${BASE_URL}/api/stripe/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Stripe-Signature": signature },
    body: payload,
  });
}

// Collects what the auction timer sends to the sockets, without a real Socket.IO server
function fakeIo() {
  const events: Array<{ room: string; event: string; data: any }> = [];
  const io = { to: (room: string) => ({ emit: (event: string, data?: any) => events.push({ room, event, data }) }) };
  return { io: io as unknown as Server, events };
}

beforeAll(async () => {
  if (!httpServer.listening) httpServer.listen(PORT);
  previousWebhookSecret = env.stripeWebhookSecret;
  env.stripeWebhookSecret = WEBHOOK_SECRET;
  setStripeClient(fakeStripe);
  await cleanUp(); // leftovers from an interrupted run

  categoryId = (await prisma.category.create({ data: { slug: PREFIX, name: `${PREFIX} category` } })).id;
  clubToken = await createUser("club", "CLUB");
  buyerToken = await createUser("buyer", "BUYER");
  adminToken = await createUser("admin", "ADMIN");
});

afterAll(async () => {
  setStripeClient(null);
  env.stripeWebhookSecret = previousWebhookSecret;
  await cleanUp();
  httpServer.close();
});

describe("club journey: create item, verify, auction, sell", () => {
  // The steps share state and run in order, like one user session.
  let listingId = 0;
  let endsAt = 0;
  let winnerId = 0;

  it("1. the club creates a listing and sends it for verification", async () => {
    endsAt = Date.now() + 60 * 60 * 1000;
    const form = new FormData();
    form.append("categoryId", String(categoryId));
    form.append("title", TITLE);
    form.append("description", "Home jersey signed by the whole squad.");
    form.append("startingPrice", "100");
    form.append("auctionEndsAt", new Date(endsAt).toISOString());
    form.append("status", "pending_verification");
    form.append("images", new Blob([PNG], { type: "image/png" }), "front.png");

    const res = await fetch(`${BASE_URL}/api/clubs/me/listings`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clubToken}` },
      body: form,
    });
    expect(res.status).toBe(201);
    const data: any = await res.json();
    expect(data.status).toBe("pending_verification");
    listingId = data.id;
  });

  it("2. the listing is not public before an admin verifies it", async () => {
    expect((await fetch(`${BASE_URL}/api/listings/${listingId}`)).status).toBe(404);
  });

  it("3. a buyer cannot bid on an unverified listing", async () => {
    const res = await api(`/api/auction/${listingId}/bids`, buyerToken, "POST", { amount: 120 });
    expect(res.status).toBe(400);
    expect(await prisma.bid.count({ where: { listingId } })).toBe(0);
  });

  it("4. the admin finds the listing under review and verifies it", async () => {
    const pending = await api("/api/admin/listings?status=pending_verification&limit=100", adminToken);
    expect(pending.status).toBe(200);
    const pendingData: any = await pending.json();
    expect(pendingData.items.map((item: any) => item.id)).toContain(listingId);

    const res = await api(`/api/admin/listings/${listingId}/status`, adminToken, "PATCH", { status: "verified" });
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.status).toBe("verified");
  });

  it("5. the verified listing is public and its auction is open", async () => {
    const res = await fetch(`${BASE_URL}/api/listings/${listingId}`);
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.title).toBe(TITLE);
  });

  it("6. the buyer places a bid", async () => {
    const tooLow = await api(`/api/auction/${listingId}/bids`, buyerToken, "POST", { amount: 50 });
    expect(tooLow.status).toBe(400);

    const res = await api(`/api/auction/${listingId}/bids`, buyerToken, "POST", { amount: 150 });
    expect(res.status).toBe(201);
    const data: any = await res.json();
    expect(data.auction.currentBid).toBe(150);
    expect(await prisma.bid.count({ where: { listingId } })).toBe(1);
  });

  it("7. the auction ends and the buyer is the winner", async () => {
    await getRoom(String(listingId));
    const { io, events } = fakeIo();
    await tickAuctions(io, endsAt, [String(listingId)]);

    const end = events.find((e) => e.event === "auction_end");
    expect(end?.data.winningBid).toBe(150);

    const winner = await prisma.winner.findFirst({ where: { listingId } });
    expect(winner?.email).toBe(`${PREFIX}-buyer@example.com`);
    expect(winner?.status).toBe("pending_payment");
    winnerId = winner!.id;

    const won = await api("/api/users/me/won-items", buyerToken);
    const wonData: any = await won.json();
    expect(wonData.wonItems.map((item: any) => item.id)).toContain(winnerId);
  });

  it("8. the buyer goes to checkout with the shipping details", async () => {
    const res = await api(`/api/checkout/${winnerId}`, buyerToken, "POST", SHIPPING);
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.url).toStartWith("https://checkout.stripe.test/");
    expect(sessions).toHaveLength(1);
  });

  it("9. Stripe confirms the payment and the item is sold", async () => {
    const winner = await prisma.winner.findUnique({ where: { id: winnerId } });
    const sessionId = winner!.stripeSessionId!;

    const res = await sendWebhook({
      id: `evt_${sessionId}`,
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: sessionId,
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 15000,
          metadata: { winnerId: String(winnerId), listingId: String(listingId) },
          customer_details: null,
        },
      },
    });
    expect(res.status).toBe(200);

    const paid = await prisma.winner.findUnique({ where: { id: winnerId } });
    expect(paid?.status).toBe("paid");
  });

  it("10. the club sees the completed sale with the final price", async () => {
    const res = await api("/api/clubs/me/sales", clubToken);
    expect(res.status).toBe(200);
    const data: any = await res.json();
    const sale = data.items.find((item: any) => item.listingId === listingId);
    expect(sale?.status).toBe("completed");
    expect(sale?.finalPrice).toBe(150);
    expect(data.summary.completedCount).toBe(1);
  });
});
