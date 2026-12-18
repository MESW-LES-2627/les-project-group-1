import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";
import { evaluateAndPlaceBid, evictRoom, getRoom } from "../src/services/auction.service";

const PREFIX = "test-end-boundary";

let clubId = 0;
let categoryId = 0;

async function makeListing(endsAt: Date) {
  const listing = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} listing ${Date.now()}-${Math.random()}`,
      description: "End time boundary test listing.",
      status: "verified",
      startingPrice: 100,
      verifiedAt: new Date(Date.now() - 120_000),
      auctionStartsAt: new Date(Date.now() - 120_000),
      auctionEndsAt: endsAt,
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

describe("bid at the exact auction end time", () => {
  test("is rejected when now === endTime", async () => {
    const end = Date.now() + 10_000;
    const id = await makeListing(new Date(end));
    const room = (await getRoom(String(id)))!;

    const result = evaluateAndPlaceBid(
      room,
      150,
      { name: "buyer", email: "buyer@x.com" },
      end,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("The auction has already ended.");
    evictRoom(String(id));
  });

  test("is accepted 1 millisecond before endTime", async () => {
    const end = Date.now() + 10_000;
    const id = await makeListing(new Date(end));
    const room = (await getRoom(String(id)))!;

    const result = evaluateAndPlaceBid(
      room,
      150,
      { name: "buyer", email: "buyer@x.com" },
      end - 1,
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(room.state.currentBid).toBe(150);
    evictRoom(String(id));
  });

  test("is rejected 1 millisecond after endTime", async () => {
    const end = Date.now() + 10_000;
    const id = await makeListing(new Date(end));
    const room = (await getRoom(String(id)))!;

    const result = evaluateAndPlaceBid(
      room,
      150,
      { name: "buyer", email: "buyer@x.com" },
      end + 1,
    );

    expect(result.ok).toBe(false);
    evictRoom(String(id));
  });
});