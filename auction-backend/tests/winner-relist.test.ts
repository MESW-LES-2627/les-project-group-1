import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "socket.io";
import { prisma } from "../src/config/prisma";
import {
  evaluateAndPlaceBid,
  evictRoom,
  getRoom,
  tickAuctions,
} from "../src/services/auction.service";

const PREFIX = "test-winner-relist";

const io = {
  to: () => ({ emit: () => {} }),
} as unknown as Server;

let clubId = 0;
let categoryId = 0;

beforeAll(async () => {
  await prisma.winner.deleteMany({ where: { listing: { title: { startsWith: PREFIX } } } });
  await prisma.bid.deleteMany({ where: { listing: { title: { startsWith: PREFIX } } } });
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: PREFIX } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });

  clubId = (
    await prisma.club.create({
      data: { slug: PREFIX, name: `${PREFIX} FC`, status: "approved" },
    })
  ).id;

  categoryId = (
    await prisma.category.create({
      data: { slug: PREFIX, name: `${PREFIX} category` },
    })
  ).id;
});

afterAll(async () => {
  await prisma.winner.deleteMany({ where: { listing: { title: { startsWith: PREFIX } } } });
  await prisma.bid.deleteMany({ where: { listing: { title: { startsWith: PREFIX } } } });
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: PREFIX } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
});

describe("relisted auction can have more than one winner", () => {
  test("two winners coexist for the same listingId", async () => {
    // 1º ciclo: leilão abre agora, termina daqui a pouco
    const end1 = Date.now() + 60_000;
    const listing = await prisma.listing.create({
      data: {
        clubId,
        categoryId,
        title: `${PREFIX} jersey ${Date.now()}`,
        description: "relist winner test",
        status: "verified",
        startingPrice: 100,
        verifiedAt: new Date(Date.now() - 120_000),
        auctionStartsAt: new Date(Date.now() - 60_000),
        auctionEndsAt: new Date(end1),
      },
    });

    // 1º ciclo: alice ganha com um bid válido (leilão ainda ativo)
    const room1 = (await getRoom(String(listing.id)))!;
    const r1 = evaluateAndPlaceBid(room1, 100, { name: "alice", email: "alice@x.com" });
    expect(r1.ok).toBe(true);

    // Avança o relógio para depois do fim → tick fecha o leilão e cria o winner
    await tickAuctions(io, end1 + 1_000, [String(listing.id)]);

    // Relist: limpa bids, evict room, novo endTime no futuro
    await prisma.bid.deleteMany({ where: { listingId: listing.id } });
    evictRoom(String(listing.id));
    const end2 = Date.now() + 60_000;
    await prisma.listing.update({
      where: { id: listing.id },
      data: { auctionEndsAt: new Date(end2) },
    });

    // 2º ciclo: bob ganha
    const room2 = (await getRoom(String(listing.id)))!;
    const r2 = evaluateAndPlaceBid(room2, 100, { name: "bob", email: "bob@x.com" });
    expect(r2.ok).toBe(true);
    await tickAuctions(io, end2 + 1_000, [String(listing.id)]);

    const winners = await prisma.winner.findMany({ where: { listingId: listing.id } });
    expect(winners).toHaveLength(2);
    expect(winners.map((w) => w.socketId).sort()).toEqual(["alice", "bob"]);
  });
});