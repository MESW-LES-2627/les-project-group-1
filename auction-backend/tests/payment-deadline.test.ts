import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";
import {
  PAYMENT_WINDOW_MS,
  canPay,
  expireOverduePayments,
  paymentDeadlineFor,
  paymentExpired,
  paymentState,
} from "../src/services/paymentDeadline";
import { saveWinner } from "../src/models/winner.model";

/**
 * The 48-hour payment deadline and relisting after a non-payment cancellation.
 * Everything this file creates uses the "test-payment-deadline" prefix and is deleted at the end.
 */

const PORT = 3009;
const BASE_URL = `http://localhost:${PORT}`;
const PREFIX = "test-payment-deadline";
const PASSWORD = "paymentpassword123";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let clubToken = "";
let otherClubToken = "";
let buyerToken = "";
let adminToken = "";
let clubId = 0;
let categoryId = 0;
let titleCount = 0;

async function createUser(name: string, role: "CLUB" | "BUYER" | "ADMIN") {
  const user = await prisma.user.create({
    data: {
      username: `${PREFIX}-${name}`,
      email: `${PREFIX}-${name}@feup.pt`,
      passwordHash: await Bun.password.hash(PASSWORD, { algorithm: "argon2id" }),
      country: "PT",
      role,
    },
  });
  let id = 0;
  if (role === "CLUB") {
    const club = await prisma.club.create({
      data: { userId: user.id, slug: `${PREFIX}-${name}`, name: `${PREFIX} ${name}`, status: "approved" },
    });
    id = club.id;
  }
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: PASSWORD }),
  });
  const data: any = await res.json();
  return { token: data.token as string, clubId: id };
}

async function cleanUp() {
  await prisma.winner.deleteMany({ where: { itemName: { contains: PREFIX } } });
  await prisma.bid.deleteMany({ where: { listing: { club: { slug: { startsWith: PREFIX } } } } });
  await prisma.listing.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

/** A listing in whatever state a test needs, verified with an auction in the past by default. */
async function makeListing(
  data: {
    status?: string;
    startsAt?: Date | null;
    endsAt?: Date;
    cancelledAt?: Date | null;
    cancellationReason?: string | null;
  } = {}
) {
  const now = Date.now();
  const status = data.status ?? "verified";
  const listing = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} listing ${++titleCount}`,
      description: "An item used in the payment deadline tests.",
      images: ["/images/items/sl-benfica/squad-front.png"],
      status,
      startingPrice: 100,
      verifiedAt: status === "verified" ? new Date(now - 2 * HOUR) : null,
      auctionStartsAt: data.startsAt === undefined ? new Date(now - 2 * HOUR) : data.startsAt,
      auctionEndsAt: data.endsAt ?? new Date(now - HOUR),
      cancelledAt: data.cancelledAt ?? null,
      cancellationReason: data.cancellationReason ?? null,
    },
  });
  return listing.id;
}

function api(path: string, token: string, init: RequestInit = {}) {
  return fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
}

beforeAll(async () => {
  if (!httpServer.listening) httpServer.listen(PORT);
  await cleanUp();

  const category = await prisma.category.create({ data: { slug: PREFIX, name: `${PREFIX} category` } });
  categoryId = category.id;

  const club = await createUser("club", "CLUB");
  clubToken = club.token;
  clubId = club.clubId;
  otherClubToken = (await createUser("other", "CLUB")).token;
  buyerToken = (await createUser("buyer", "BUYER")).token;
  adminToken = (await createUser("admin", "ADMIN")).token;
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("payment deadline calculations", () => {
  it("is 48 hours after the auction ended", () => {
    const endedAt = Date.UTC(2026, 11, 1, 12);
    expect(paymentDeadlineFor(endedAt).getTime()).toBe(endedAt + PAYMENT_WINDOW_MS);
  });

  it("expires exactly on the deadline, not before", () => {
    const deadline = Date.UTC(2026, 11, 3, 12);
    expect(paymentExpired(deadline, deadline - 1)).toBe(false);
    expect(paymentExpired(deadline, deadline)).toBe(true);
    expect(paymentExpired(null)).toBe(false);
  });

  it("reports the state of a sale from its status and deadline", () => {
    const now = Date.now();
    expect(paymentState({ status: "paid", paymentDeadline: new Date(now - 1) }, now)).toBe("paid");
    expect(paymentState({ status: "cancelled", paymentDeadline: new Date(now - 1) }, now)).toBe("cancelled");
    expect(paymentState({ status: "pending_payment", paymentDeadline: new Date(now - 1) }, now)).toBe("expired");
    expect(paymentState({ status: "pending_payment", paymentDeadline: new Date(now + HOUR) }, now)).toBe("pending");
  });

  it("only allows payment while the sale is pending and before the deadline", () => {
    const now = Date.now();
    expect(canPay({ status: "pending_payment", paymentDeadline: new Date(now + HOUR) }, now)).toBe(true);
    expect(canPay({ status: "pending_payment", paymentDeadline: new Date(now - 1) }, now)).toBe(false);
    expect(canPay({ status: "paid", paymentDeadline: new Date(now + HOUR) }, now)).toBe(false);
    expect(canPay({ status: "cancelled", paymentDeadline: new Date(now + HOUR) }, now)).toBe(false);
  });

  it("gives a saved winner a deadline of 48 hours", async () => {
    const endedAt = new Date(Date.now() - MINUTE);
    const itemName = `${PREFIX} saved winner`;
    await saveWinner({
      itemName,
      socketId: `${PREFIX}-buyer`,
      winningBid: 150,
      endedAt,
    });

    const winner = await prisma.winner.findFirst({ where: { itemName } });
    expect(winner).not.toBeNull();
    expect(winner!.status).toBe("pending_payment");
    expect(winner!.paymentDeadline!.getTime()).toBe(paymentDeadlineFor(endedAt).getTime());
  });
});

describe("expiring unpaid winners", () => {
  async function makePendingWinner(listingId: number, deadline: Date, status = "pending_payment") {
    return prisma.winner.create({
      data: {
        itemName: `${PREFIX} winner ${++titleCount}`,
        socketId: `${PREFIX}-buyer`,
        winningBid: 150,
        listingId,
        status,
        endedAt: new Date(deadline.getTime() - PAYMENT_WINDOW_MS),
        paymentDeadline: deadline,
      },
    });
  }

  it("cancels the sale and the auction once the 48 hours are over", async () => {
    const id = await makeListing();
    const now = Date.now();
    const winner = await makePendingWinner(id, new Date(now - 1));

    expect(await expireOverduePayments(undefined, now)).toBe(1);

    const cancelled = await prisma.winner.findUnique({ where: { id: winner.id } });
    expect(cancelled!.status).toBe("cancelled");

    const listing = await prisma.listing.findUnique({ where: { id } });
    expect(listing!.cancelledAt).not.toBeNull();
    expect(listing!.cancellationReason).toBe("non_payment");

    const detail: any = await (await fetch(`${BASE_URL}/api/listings/${id}`)).json();
    expect(detail.auctionStatus).toBe("cancelled");
  });

  it("leaves a winner who still has time alone", async () => {
    const id = await makeListing();
    const now = Date.now();
    const winner = await makePendingWinner(id, new Date(now + HOUR));

    expect(await expireOverduePayments(undefined, now)).toBe(0);

    expect((await prisma.winner.findUnique({ where: { id: winner.id } }))!.status).toBe("pending_payment");
    expect((await prisma.listing.findUnique({ where: { id } }))!.cancelledAt).toBeNull();
  });

  it("does not cancel a sale that was already paid", async () => {
    const id = await makeListing();
    const now = Date.now();
    const winner = await makePendingWinner(id, new Date(now - 1), "paid");

    expect(await expireOverduePayments(undefined, now)).toBe(0);

    expect((await prisma.winner.findUnique({ where: { id: winner.id } }))!.status).toBe("paid");
    expect((await prisma.listing.findUnique({ where: { id } }))!.cancelledAt).toBeNull();
  });

  it("is safe to run twice: a sale is cancelled only once", async () => {
    const id = await makeListing();
    const now = Date.now();
    await makePendingWinner(id, new Date(now - 1));

    expect(await expireOverduePayments(undefined, now)).toBe(1);
    expect(await expireOverduePayments(undefined, now)).toBe(0);
  });
});

describe("checkout after the deadline", () => {
  it("refuses to start a payment and cancels the sale", async () => {
    const id = await makeListing();
    const winner = await prisma.winner.create({
      data: {
        itemName: `${PREFIX} checkout winner ${++titleCount}`,
        socketId: `${PREFIX}-buyer`,
        email: `${PREFIX}-buyer@feup.pt`,
        winningBid: 150,
        listingId: id,
        status: "pending_payment",
        endedAt: new Date(Date.now() - PAYMENT_WINDOW_MS - MINUTE),
        paymentDeadline: new Date(Date.now() - MINUTE),
      },
    });

    const res = await api(`/api/checkout/${winner.id}`, buyerToken, { method: "POST", body: "{}" });

    expect(res.status).toBe(410);
    expect(((await res.json()) as any).error).toBe("payment_deadline_passed");

    expect((await prisma.winner.findUnique({ where: { id: winner.id } }))!.status).toBe("cancelled");
    const listing = await prisma.listing.findUnique({ where: { id } });
    expect(listing!.cancelledAt).not.toBeNull();
    expect(listing!.cancellationReason).toBe("non_payment");
  });
});

describe("clubs can see and relist sales cancelled for non-payment", () => {
  const relist = (id: number, token = clubToken) =>
    api(`/api/clubs/me/listings/${id}/relist`, token, { method: "POST" });

  async function nonPaymentCancelled() {
    return makeListing({
      cancelledAt: new Date(Date.now() - HOUR),
      cancellationReason: "non_payment",
    });
  }

  it("lists them in the dashboard, flagged with the cancellation reason", async () => {
    const id = await nonPaymentCancelled();

    const res = await api("/api/clubs/me/listings?cancellationReason=non_payment&limit=100", clubToken);
    expect(res.status).toBe(200);
    const data: any = await res.json();
    const found = data.items.find((l: any) => l.id === id);

    expect(found).toBeDefined();
    expect(found.auctionStatus).toBe("cancelled");
    expect(found.cancellationReason).toBe("non_payment");
    expect(found.canRelist).toBe(true);
    expect(found.canCancel).toBe(false);
    expect(data.items.every((l: any) => l.cancellationReason === "non_payment")).toBe(true);
  });

  it("does not include manually cancelled auctions in the non-payment filter", async () => {
    const manual = await makeListing({ cancelledAt: new Date(), cancellationReason: "manual" });

    const data: any = await (
      await api("/api/clubs/me/listings?cancellationReason=non_payment&limit=100", clubToken)
    ).json();

    expect(data.items.map((l: any) => l.id)).not.toContain(manual);
  });

  it("resets the item to a draft for a new auction, with no old bids", async () => {
    const id = await nonPaymentCancelled();
    await prisma.bid.createMany({
      data: [
        { listingId: id, bidder: "old_bidder_a", amount: 120 },
        { listingId: id, bidder: "old_bidder_b", amount: 140 },
      ],
    });

    const res = await relist(id);

    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.status).toBe("draft");
    expect(data.cancelledAt).toBeNull();
    expect(data.cancellationReason).toBeNull();
    expect(data.verifiedAt).toBeNull();
    expect(data.auctionStartsAt).toBeNull();
    expect(data.auctionEndsAt).toBeNull();
    expect(data.editMode).toBe("full");
    expect(data.canRelist).toBe(false);
    expect(data.startingPrice).toBe(100); // kept, ready for the new auction

    expect(await prisma.bid.count({ where: { listingId: id } })).toBe(0);
  });

  it("can then submit and verify the item again as a new auction", async () => {
    const id = await nonPaymentCancelled();
    expect((await relist(id)).status).toBe(200);

    const startsAt = new Date(Date.now() + HOUR);
    const endsAt = new Date(Date.now() + 2 * HOUR);
    const submitted = await api(`/api/clubs/me/listings/${id}`, clubToken, {
      method: "PATCH",
      body: JSON.stringify({
        status: "pending_verification",
        auctionStartsAt: startsAt.toISOString(),
        auctionEndsAt: endsAt.toISOString(),
      }),
    });
    expect(submitted.status).toBe(200);
    expect(((await submitted.json()) as any).status).toBe("pending_verification");

    const verified = await api(`/api/admin/listings/${id}/status`, adminToken, {
      method: "PATCH",
      body: JSON.stringify({ status: "verified" }),
    });
    expect(verified.status).toBe(200);
    const data: any = await verified.json();
    expect(data.status).toBe("verified");
    expect(data.auctionStatus).toBe("scheduled");
  });

  it("refuses to relist a manually cancelled auction", async () => {
    const id = await makeListing({ cancelledAt: new Date(), cancellationReason: "manual" });
    const res = await relist(id);
    expect(res.status).toBe(409);
    expect(((await res.json()) as any).error).toBe("not_cancelled_for_non_payment");
  });

  it("refuses to relist the same item twice", async () => {
    const id = await nonPaymentCancelled();
    expect((await relist(id)).status).toBe(200);
    const again = await relist(id);
    expect(again.status).toBe(409);
    expect(((await again.json()) as any).error).toBe("not_cancelled_for_non_payment");
  });

  it("doesn't let another club or a buyer relist it", async () => {
    const id = await nonPaymentCancelled();
    expect((await relist(id, otherClubToken)).status).toBe(404);
    expect((await relist(id, buyerToken)).status).toBe(403);
  });
});
