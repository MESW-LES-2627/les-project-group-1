import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import type { Server } from "socket.io";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";
import { evictRoom, getRoom, tickAuctions } from "../src/services/auction.service";

/**
 * Who won an auction: picked when it ends, saved against the listing, and shown to the club and the admin.
 * Everything this file creates uses the "test-auction-winner" prefix and is deleted at the end.
 */

const PORT = 3021;
const BASE_URL = `http://localhost:${PORT}`;
const PREFIX = "test-auction-winner";
const PASSWORD = "winnerpassword123";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let clubToken = "";
let otherClubToken = "";
let adminToken = "";
let clubId = 0;
let categoryId = 0;
let titleCount = 0;
const createdListings: number[] = [];

async function createUser(name: string, role: "CLUB" | "ADMIN") {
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
  for (const id of createdListings) evictRoom(String(id));
  await prisma.winner.deleteMany({ where: { itemName: { contains: PREFIX } } });
  await prisma.bid.deleteMany({ where: { listing: { club: { slug: { startsWith: PREFIX } } } } });
  await prisma.listing.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.charitableOrganization.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

/** A verified listing whose auction is open until endsAt. */
async function makeListing(endsAt: Date) {
  const listing = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} listing ${++titleCount}`,
      description: "An item used in the winner tests.",
      images: ["/images/items/sl-benfica/squad-front.png"],
      status: "verified",
      startingPrice: 100,
      verifiedAt: new Date(Date.now() - 2 * HOUR),
      auctionStartsAt: new Date(Date.now() - 2 * HOUR),
      auctionEndsAt: endsAt,
    },
  });
  createdListings.push(listing.id);
  return listing.id;
}

/** Saves bids in the given order, one second apart, each placed before now. */
async function addBids(listingId: number, bids: Array<{ bidder: string; amount: number }>) {
  const start = Date.now() - bids.length * 1000 - 5000;
  for (const [index, bid] of bids.entries()) {
    await prisma.bid.create({
      data: { listingId, bidder: bid.bidder, amount: bid.amount, createdAt: new Date(start + index * 1000) },
    });
  }
}

// Collects what the auction timer sends to the sockets, without a real Socket.IO server
function fakeIo() {
  const events: Array<{ room: string; event: string; data: any }> = [];
  const io = { to: (room: string) => ({ emit: (event: string, data?: any) => events.push({ room, event, data }) }) };
  return { io: io as unknown as Server, events };
}

/** Creates an auction with these bids and lets it end, like the timer does. */
async function endAuctionWith(bids: Array<{ bidder: string; amount: number }>) {
  const endsAt = Date.now() + 10 * MINUTE;
  const id = await makeListing(new Date(endsAt));
  await addBids(id, bids);
  await getRoom(String(id));

  const { io, events } = fakeIo();
  await tickAuctions(io, endsAt, [String(id)]);
  // The timer ran with a fake clock, so move the saved end date into the past as well
  await prisma.listing.update({ where: { id }, data: { auctionEndsAt: new Date(Date.now() - MINUTE) } });
  return { id, events };
}

function api(path: string, token: string) {
  return fetch(`${BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

beforeAll(async () => {
  if (!httpServer.listening) httpServer.listen(PORT);
  await cleanUp();

  categoryId = (await prisma.category.create({ data: { slug: PREFIX, name: `${PREFIX} category` } })).id;
  const club = await createUser("club", "CLUB");
  clubToken = club.token;
  clubId = club.clubId;
  otherClubToken = (await createUser("other", "CLUB")).token;
  adminToken = (await createUser("admin", "ADMIN")).token;
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("winner selection and persistence", () => {
  it("picks the highest bid, announces it and saves it against the listing", async () => {
    const { id, events } = await endAuctionWith([
      { bidder: "alice", amount: 120 },
      { bidder: "bob", amount: 150 },
      { bidder: "carol", amount: 180 },
    ]);

    expect(events.find((e) => e.event === "auction_end")?.data).toEqual({ winner: "carol", winningBid: 180 });

    const winner = await prisma.winner.findFirst({ where: { listingId: id } });
    expect(winner).not.toBeNull();
    expect(winner!.socketId).toBe("carol");
    expect(winner!.winningBid.toNumber()).toBe(180);
    expect(winner!.status).toBe("pending_payment");
    expect(winner!.paymentDeadline).not.toBeNull();
  });

  it("saves exactly one winner per auction", async () => {
    const { id } = await endAuctionWith([{ bidder: "alice", amount: 120 }]);

    expect(await prisma.winner.count({ where: { listingId: id } })).toBe(1);
  });

  it("saves no winner when nobody bid", async () => {
    const { id, events } = await endAuctionWith([]);

    expect(events.find((e) => e.event === "auction_end")?.data.winner).toBeNull();
    expect(await prisma.winner.count({ where: { listingId: id } })).toBe(0);
  });
});

describe("winner shown to the club", () => {
  it("includes the winner, the amount and the payment status once the auction ended", async () => {
    const { id } = await endAuctionWith([
      { bidder: "alice", amount: 120 },
      { bidder: "bob", amount: 150 },
    ]);

    const res = await api(`/api/clubs/me/listings/${id}`, clubToken);

    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.auctionStatus).toBe("completed");
    expect(data.bidCount).toBe(2);
    expect(data.winner).toMatchObject({ username: "bob", amount: 150, status: "pending_payment" });
  });

  it("has no winner while the auction is still running", async () => {
    const id = await makeListing(new Date(Date.now() + HOUR));
    await addBids(id, [{ bidder: "alice", amount: 120 }]);

    const data: any = await (await api(`/api/clubs/me/listings/${id}`, clubToken)).json();

    expect(data.auctionStatus).toBe("active");
    expect(data.winner).toBeNull();
  });

  it("has no winner when the sale was cancelled for non-payment", async () => {
    const { id } = await endAuctionWith([{ bidder: "alice", amount: 120 }]);
    await prisma.winner.updateMany({ where: { listingId: id }, data: { status: "cancelled" } });

    const data: any = await (await api(`/api/clubs/me/listings/${id}`, clubToken)).json();

    expect(data.winner).toBeNull();
  });

  it("shows how much was donated once the sale is paid", async () => {
    const { id } = await endAuctionWith([{ bidder: "alice", amount: 250.5 }]);
    const charity = await prisma.charitableOrganization.create({
      data: { name: `${PREFIX} charity`, verified: true },
    });
    await prisma.listing.update({
      where: { id },
      data: { charitableOrganizationId: charity.id, donationPercentage: 15 },
    });

    // Not completed yet: the winner still has to pay.
    const pending: any = await (await api(`/api/clubs/me/listings/${id}`, clubToken)).json();
    expect(pending.winner.donation).toBeNull();

    await prisma.winner.updateMany({ where: { listingId: id }, data: { status: "paid", paidAt: new Date() } });
    const paid: any = await (await api(`/api/clubs/me/listings/${id}`, clubToken)).json();

    expect(paid.winner.donation).toMatchObject({ amount: 37.58, percentage: 15, charityName: `${PREFIX} charity` });
  });

  it("does not show the details of another club's auction", async () => {
    const { id } = await endAuctionWith([{ bidder: "alice", amount: 120 }]);

    expect((await api(`/api/clubs/me/listings/${id}`, otherClubToken)).status).toBe(404);
  });
});

describe("winner shown to the admin", () => {
  it("includes the winner of each completed auction in the listings", async () => {
    const { id } = await endAuctionWith([
      { bidder: "alice", amount: 120 },
      { bidder: "bob", amount: 150 },
    ]);
    const running = await makeListing(new Date(Date.now() + HOUR));

    const res = await api("/api/admin/listings?limit=100", adminToken);

    expect(res.status).toBe(200);
    const data: any = await res.json();
    const ended = data.items.find((l: any) => l.id === id);
    const open = data.items.find((l: any) => l.id === running);
    expect(ended.winner).toMatchObject({ username: "bob", amount: 150, status: "pending_payment" });
    expect(open.winner).toBeNull();
  });
});