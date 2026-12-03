import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import Stripe from "stripe";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { setStripeClient } from "../src/services/stripe.service";
import { saveWinner } from "../src/models/winner.model";

const EMAILS = ["checkout1@test.pt", "checkout2@test.pt"];
const WEBHOOK_SECRET = "whsec_checkout_tests";

const SHIPPING = {
  fullName: "Ana Silva",
  street: "Rua do Estádio 1",
  city: "Porto",
  state: "",
  postalCode: "4000-001",
  country: "Portugal",
};

let baseUrl = "";
let buyerToken = "";
let otherToken = "";

// Fake Stripe: records the calls instead of reaching the Stripe API.
// Webhook signatures use the real library, so signature checks are tested for real.
const realStripe = new Stripe("sk_test_checkout_tests");
let created: Stripe.Checkout.SessionCreateParams[] = [];
let expired: string[] = [];
let sessionStatus: Record<string, "paid" | "unpaid"> = {};
let sessionCounter = 0;

const fakeStripe = {
  checkout: {
    sessions: {
      create: async (params: Stripe.Checkout.SessionCreateParams) => {
        created.push(params);
        const id = `cs_test_${++sessionCounter}`;
        sessionStatus[id] = "unpaid";
        return { id, url: `https://checkout.stripe.test/${id}` };
      },
      retrieve: async (id: string) => ({ id, payment_status: sessionStatus[id] ?? "unpaid" }),
      expire: async (id: string) => {
        expired.push(id);
        return { id };
      },
    },
  },
  webhooks: realStripe.webhooks,
} as unknown as Stripe;

async function register(username: string, email: string): Promise<string> {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password: "securepassword123", country: "PT" }),
  });
  const data: any = await response.json();
  return data.token;
}

function authed(token: string, method: string, body?: unknown) {
  return {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

async function createWinner(itemName: string, email: string, extra: Record<string, unknown> = {}) {
  return prisma.winner.create({
    data: { itemName, socketId: "socket", email, winningBid: 42.5, ...extra },
  });
}

async function sendWebhook(event: unknown, secret = WEBHOOK_SECRET) {
  const payload = JSON.stringify(event);
  const signature = await realStripe.webhooks.generateTestHeaderStringAsync({ payload, secret });
  return fetch(`${baseUrl}/api/stripe/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Stripe-Signature": signature },
    body: payload,
  });
}

function checkoutEvent(type: string, sessionId: string, paymentStatus: string) {
  return {
    id: `evt_${sessionId}_${type}`,
    object: "event",
    type,
    data: { object: { id: sessionId, object: "checkout.session", payment_status: paymentStatus, amount_total: 4250, customer_details: null } },
  };
}

async function cleanUp() {
  await prisma.order.deleteMany({ where: { winner: { email: { in: EMAILS } } } });
  await prisma.winner.deleteMany({ where: { email: { in: EMAILS } } });
  await prisma.user.deleteMany({ where: { email: { in: EMAILS } } });
}

let previousWebhookSecret: string;

beforeAll(async () => {
  if (!httpServer.listening) {
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  }
  const address = httpServer.address();
  const port = typeof address === "object" && address ? address.port : 3000;
  baseUrl = `http://127.0.0.1:${port}`;

  previousWebhookSecret = env.stripeWebhookSecret;
  env.stripeWebhookSecret = WEBHOOK_SECRET;
  setStripeClient(fakeStripe);

  await cleanUp();
  buyerToken = await register("checkoutbuyer", EMAILS[0]!);
  otherToken = await register("checkoutother", EMAILS[1]!);
});

beforeEach(async () => {
  created = [];
  expired = [];
  await prisma.order.deleteMany({ where: { winner: { email: { in: EMAILS } } } });
  await prisma.winner.deleteMany({ where: { email: { in: EMAILS } } });
});

afterAll(async () => {
  setStripeClient(null);
  env.stripeWebhookSecret = previousWebhookSecret;
  await cleanUp();
  httpServer.close();
});

describe("won items list", () => {
  it("requires authentication", async () => {
    const response = await fetch(`${baseUrl}/api/users/me/won-items`);
    expect(response.status).toBe(401);
  });

  it("lists the user's won items, pending and paid, but not other users' items", async () => {
    await createWinner("Pending Jersey", EMAILS[0]!);
    await createWinner("Paid Jersey", EMAILS[0]!, { status: "paid", paidAt: new Date() });
    await createWinner("Someone Else's Jersey", EMAILS[1]!);

    const response = await fetch(`${baseUrl}/api/users/me/won-items`, authed(buyerToken, "GET"));
    const data: any = await response.json();
    expect(response.status).toBe(200);
    const names = data.wonItems.map((item: any) => item.itemName).sort();
    expect(names).toEqual(["Paid Jersey", "Pending Jersey"]);
    const pending = data.wonItems.find((item: any) => item.itemName === "Pending Jersey");
    expect(pending.status).toBe("pending_payment");
    expect(pending.amount).toBe(42.5);
    expect(pending).toHaveProperty("listingId", null);
  });
});

describe("checkout page", () => {
  it("shows the winner their own item", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    const response = await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "GET"));
    const data: any = await response.json();
    expect(response.status).toBe(200);
    expect(data.item.itemName).toBe("Signed Jersey");
    expect(data.item.status).toBe("pending_payment");
    expect(data.item.stripeSessionId).toBeUndefined();
  });

  it("hides items won by other users", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    const response = await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(otherToken, "GET"));
    expect(response.status).toBe(404);
  });

  it("requires authentication", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    const response = await fetch(`${baseUrl}/api/checkout/${winner.id}`, { method: "POST" });
    expect(response.status).toBe(401);
  });
});

describe("starting the payment", () => {
  it("rejects missing shipping details", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    const response = await fetch(
      `${baseUrl}/api/checkout/${winner.id}`,
      authed(buyerToken, "POST", { ...SHIPPING, street: "  " }),
    );
    const data: any = await response.json();
    expect(response.status).toBe(400);
    expect(data.error).toBe("missing_shipping_fields");
    expect(created.length).toBe(0);
  });

  it("saves the shipping details and returns the Stripe Checkout URL", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    const response = await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "POST", SHIPPING));
    const data: any = await response.json();
    expect(response.status).toBe(200);
    expect(data.url).toStartWith("https://checkout.stripe.test/");

    // The Stripe session charges the winning bid, in cents.
    expect(created.length).toBe(1);
    expect(created[0]!.line_items![0]!.price_data!.unit_amount).toBe(4250);
    expect(created[0]!.metadata!.winnerId).toBe(String(winner.id));
    expect(created[0]!.success_url).toContain(`/checkout/${winner.id}/success`);
    expect(created[0]!.cancel_url).toContain(`/checkout/${winner.id}?cancelled=1`);

    const saved = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(saved!.status).toBe("pending_payment");
    expect(saved!.stripeSessionId).toStartWith("cs_test_");
    expect(saved!.shippingFullName).toBe("Ana Silva");
    expect(saved!.shippingCity).toBe("Porto");
    expect(saved!.shippingState).toBeNull();
  });

  it("saves the address to the address book when asked", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    const before = await prisma.address.count({ where: { user: { email: EMAILS[0]! } } });
    const response = await fetch(
      `${baseUrl}/api/checkout/${winner.id}`,
      authed(buyerToken, "POST", { ...SHIPPING, saveAddress: true }),
    );
    expect(response.status).toBe(200);
    const after = await prisma.address.count({ where: { user: { email: EMAILS[0]! } } });
    expect(after).toBe(before + 1);
  });

  it("does not let another user pay for the item", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    const response = await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(otherToken, "POST", SHIPPING));
    expect(response.status).toBe(404);
    expect(created.length).toBe(0);
  });

  it("refuses to charge an item that is already paid", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!, { status: "paid", paidAt: new Date() });
    const response = await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "POST", SHIPPING));
    const data: any = await response.json();
    expect(response.status).toBe(409);
    expect(data.error).toBe("already_paid");
    expect(created.length).toBe(0);
  });

  it("expires the previous session when the winner retries", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "POST", SHIPPING));
    const first = (await prisma.winner.findUnique({ where: { id: winner.id } }))!.stripeSessionId!;

    const retry = await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "POST", SHIPPING));
    expect(retry.status).toBe(200);
    expect(expired).toEqual([first]);
    const second = (await prisma.winner.findUnique({ where: { id: winner.id } }))!.stripeSessionId;
    expect(second).not.toBe(first);
  });

  it("does not charge twice when the previous session was paid but its webhook hasn't arrived", async () => {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "POST", SHIPPING));
    const first = (await prisma.winner.findUnique({ where: { id: winner.id } }))!.stripeSessionId!;
    sessionStatus[first] = "paid";

    const retry = await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "POST", SHIPPING));
    expect(retry.status).toBe(409);
    expect(created.length).toBe(1);
    const saved = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(saved!.status).toBe("paid");
  });
});

describe("Stripe webhook", () => {
  async function pendingCheckout() {
    const winner = await createWinner("Signed Jersey", EMAILS[0]!);
    await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "POST", SHIPPING));
    const sessionId = (await prisma.winner.findUnique({ where: { id: winner.id } }))!.stripeSessionId!;
    return { winner, sessionId };
  }

  it("rejects a request with an invalid signature", async () => {
    const { winner, sessionId } = await pendingCheckout();
    const response = await sendWebhook(checkoutEvent("checkout.session.completed", sessionId, "paid"), "whsec_wrong");
    expect(response.status).toBe(400);
    const saved = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(saved!.status).toBe("pending_payment");
  });

  it("marks the order as paid after a successful payment", async () => {
    const { winner, sessionId } = await pendingCheckout();
    const response = await sendWebhook(checkoutEvent("checkout.session.completed", sessionId, "paid"));
    expect(response.status).toBe(200);
    const saved = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(saved!.status).toBe("paid");
    expect(saved!.paidAt).toBeTruthy();
  });

  it("handles the same event twice without changing the payment date", async () => {
    const { winner, sessionId } = await pendingCheckout();
    await sendWebhook(checkoutEvent("checkout.session.completed", sessionId, "paid"));
    const firstPaidAt = (await prisma.winner.findUnique({ where: { id: winner.id } }))!.paidAt;

    const again = await sendWebhook(checkoutEvent("checkout.session.completed", sessionId, "paid"));
    expect(again.status).toBe(200);
    const saved = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(saved!.paidAt!.getTime()).toBe(firstPaidAt!.getTime());
  });

  it("keeps the order pending when the checkout finished without payment", async () => {
    const { winner, sessionId } = await pendingCheckout();
    await sendWebhook(checkoutEvent("checkout.session.completed", sessionId, "unpaid"));
    const saved = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(saved!.status).toBe("pending_payment");
  });

  it("frees an expired checkout so the winner can pay again", async () => {
    const { winner, sessionId } = await pendingCheckout();
    const response = await sendWebhook(checkoutEvent("checkout.session.expired", sessionId, "unpaid"));
    expect(response.status).toBe(200);
    const saved = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(saved!.status).toBe("pending_payment");
    expect(saved!.stripeSessionId).toBeNull();

    const retry = await fetch(`${baseUrl}/api/checkout/${winner.id}`, authed(buyerToken, "POST", SHIPPING));
    expect(retry.status).toBe(200);
  });

  it("frees the checkout when a delayed payment fails", async () => {
    const { winner, sessionId } = await pendingCheckout();
    await sendWebhook(checkoutEvent("checkout.session.async_payment_failed", sessionId, "unpaid"));
    const saved = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(saved!.status).toBe("pending_payment");
    expect(saved!.stripeSessionId).toBeNull();
  });
});

describe("saving auction winners", () => {
  it("keeps earlier orders when a new auction has the same item name", async () => {
    const paid = await createWinner("Official Jersey 2025", EMAILS[0]!, { status: "paid", paidAt: new Date() });
    await saveWinner({ itemName: "Official Jersey 2025", socketId: "s", email: EMAILS[1]!, winningBid: 90, endedAt: new Date() });

    const rows = await prisma.winner.findMany({ where: { itemName: "Official Jersey 2025" } });
    expect(rows.length).toBe(2);
    expect(rows.find((row) => row.id === paid.id)!.status).toBe("paid");
  });

  it("replaces the previous winner of the demo auction", async () => {
    await createWinner("Demo Jersey", EMAILS[0]!);
    const latest = await saveWinner({
      itemName: "Demo Jersey",
      socketId: "s",
      email: EMAILS[1]!,
      winningBid: 90,
      endedAt: new Date(),
      replacePrevious: true,
    });

    const rows = await prisma.winner.findMany({ where: { itemName: "Demo Jersey" } });
    expect(rows.map((row) => row.id)).toEqual([latest.id]);
  });
});
