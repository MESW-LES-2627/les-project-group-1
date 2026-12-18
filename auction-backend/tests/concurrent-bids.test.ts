import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { prisma } from "../src/config/prisma";
import {
  evaluateAndPlaceBid,
  evictRoom,
  getRoom,
  withAuctionLock,
} from "../src/services/auction.service";

const PREFIX = "test-concurrent-bids";

let clubId = 0;
let categoryId = 0;

async function makeListing(startingPrice: number) {
  const listing = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} listing ${Date.now()}-${Math.random()}`,
      description: "Concurrent bids test listing.",
      status: "verified",
      startingPrice,
      verifiedAt: new Date(Date.now() - 60_000),
      auctionStartsAt: new Date(Date.now() - 60_000),
      auctionEndsAt: new Date(Date.now() + 3_600_000),
    },
  });
  return listing.id;
}

beforeAll(async () => {
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: PREFIX } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });

  clubId = (await prisma.club.create({
    data: { slug: PREFIX, name: `${PREFIX} FC`, status: "approved" },
  })).id;
  categoryId = (await prisma.category.create({
    data: { slug: PREFIX, name: `${PREFIX} category` },
  })).id;
});

afterAll(async () => {
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: PREFIX } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
});

describe("concurrent bids", () => {
  test("the highest valid bid wins regardless of arrival order", async () => {
    const id = await makeListing(100);
    const auctionId = String(id);
    const room = (await getRoom(auctionId))!;

    const amounts = [130, 180, 150, 200, 120];

    await Promise.all(
      amounts.map((amount) =>
        withAuctionLock(auctionId, async () =>
          evaluateAndPlaceBid(room, amount, {
            name: `user-${amount}`,
            email: `${amount}@x.com`,
          }),
        ),
      ),
    );

    // The final state is deterministic: the highest bid always wins, regardless of order.
    expect(room.state.currentBid).toBe(200);
    expect(room.state.highestBidder).toBe("user-200");
    evictRoom(auctionId);
  });

  test("bids below the running highest are rejected, not silently dropped", async () => {
    const id = await makeListing(100);
    const auctionId = String(id);
    const room = (await getRoom(auctionId))!;

    const amounts = [150, 120, 200, 180, 110];
    const results = await Promise.all(
      amounts.map((amount) =>
        withAuctionLock(auctionId, async () =>
          evaluateAndPlaceBid(room, amount, {
            name: `user-${amount}`,
            email: `${amount}@x.com`,
          }),
        ),
      ),
    );

    expect(room.state.currentBid).toBe(200);
    expect(room.state.highestBidder).toBe("user-200");

    const accepted = results.filter((r) => r.ok);
    const rejected = results.filter((r) => !r.ok);
    expect(accepted.length).toBeGreaterThanOrEqual(1);
    expect(rejected.length).toBeGreaterThanOrEqual(1);
    evictRoom(auctionId);
  });

  test("two identical concurrent bids: exactly one wins", async () => {
    const id = await makeListing(100);
    const auctionId = String(id);
    const room = (await getRoom(auctionId))!;

    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        withAuctionLock(auctionId, async () =>
          evaluateAndPlaceBid(room, 150, {
            name: `user-${i}`,
            email: `${i}@x.com`,
          }),
        ),
      ),
    );

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(room.state.currentBid).toBe(150);
    evictRoom(auctionId);
  });
});