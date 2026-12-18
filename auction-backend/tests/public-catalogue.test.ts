import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";

const PREFIX = "pub_cat";
const EMAILS = [`${PREFIX}_buyer1@test.pt`, `${PREFIX}_buyer2@test.pt`, `${PREFIX}_club@test.pt`];

let baseUrl = "";
let buyer1Token = "";
let buyer2Token = "";
let clubToken = "";
let clubId = 0;
let cat1Id = 0;
let cat2Id = 0;
let verifiedListingId = 0;
let draftListingId = 0;
let verifiedCharityId = 0;
let unverifiedCharityId = 0;
let orderId = 0;

function authed(token: string) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return ((await res.json()) as any).token;
}

async function cleanUp() {
  await prisma.order.deleteMany({ where: { stripeSessionId: { startsWith: PREFIX } } });
  await prisma.winner.deleteMany({ where: { itemName: { startsWith: PREFIX } } });
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.charitableOrganization.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { in: EMAILS } } });
}

beforeAll(async () => {
  if (!httpServer.listening) {
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  }
  const addr = httpServer.address();
  const port = typeof addr === "object" && addr ? addr.port : 3000;
  baseUrl = `http://127.0.0.1:${port}`;

  await cleanUp();

  const passHash = await Bun.password.hash("securepassword123", { algorithm: "argon2id" });
  const buyer1 = await prisma.user.create({
    data: { username: `${PREFIX}_b1`, email: EMAILS[0]!, passwordHash: passHash, country: "PT", role: "BUYER" },
  });
  await prisma.user.create({
    data: { username: `${PREFIX}_b2`, email: EMAILS[1]!, passwordHash: passHash, country: "PT", role: "BUYER" },
  });
  const clubOwner = await prisma.user.create({
    data: { username: `${PREFIX}_c`, email: EMAILS[2]!, passwordHash: passHash, country: "PT", role: "CLUB" },
  });

  const club = await prisma.club.create({
    data: {
      userId: clubOwner.id,
      name: `${PREFIX} Sporting`,
      slug: `${PREFIX}_sporting`,
      description: "Test club for catalogue",
      status: "approved",
    },
  });
  clubId = club.id;

  const cat1 = await prisma.category.create({ data: { slug: `${PREFIX}_jerseys`, name: `${PREFIX} Jerseys` } });
  const cat2 = await prisma.category.create({ data: { slug: `${PREFIX}_boots`, name: `${PREFIX} Boots` } });
  cat1Id = cat1.id;
  cat2Id = cat2.id;

  const vCharity = await prisma.charitableOrganization.create({
    data: { name: `${PREFIX} Verified Aid`, country: "PT", verified: true, description: "Verified charity" },
  });
  const uCharity = await prisma.charitableOrganization.create({
    data: { name: `${PREFIX} Unverified Aid`, country: "PT", verified: false, description: "Pending charity" },
  });
  verifiedCharityId = vCharity.id;
  unverifiedCharityId = uCharity.id;

  const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const vListing = await prisma.listing.create({
    data: {
      clubId,
      categoryId: cat1Id,
      charitableOrganizationId: verifiedCharityId,
      donationPercentage: 20,
      title: `${PREFIX} Signed Jersey`,
      playerName: "Pedro Gonçalves",
      playerDetails: { number: 8, position: "MF" },
      season: "2024/25",
      competition: "Liga Portugal",
      match: "Sporting vs Braga",
      description: "Match worn signed jersey.",
      status: "verified",
      startingPrice: 120,
      auctionEndsAt: future,
      verifiedAt: new Date(),
    },
  });
  verifiedListingId = vListing.id;

  const dListing = await prisma.listing.create({
    data: {
      clubId,
      categoryId: cat2Id,
      title: `${PREFIX} Draft Boots`,
      description: "Still a draft, must stay hidden.",
      status: "draft",
      startingPrice: 80,
      auctionEndsAt: future,
    },
  });
  draftListingId = dListing.id;

  const winner = await prisma.winner.create({
    data: {
      itemName: `${PREFIX} Signed Jersey`,
      socketId: buyer1.username,
      email: buyer1.email,
      winningBid: 150,
      status: "paid",
      stripeSessionId: `${PREFIX}_cs_1`,
      listingId: verifiedListingId,
    },
  });
  const order = await prisma.order.create({
    data: {
      winnerId: winner.id,
      listingId: verifiedListingId,
      userId: buyer1.id,
      clubId,
      itemName: `${PREFIX} Signed Jersey`,
      buyerEmail: buyer1.email,
      buyerUsername: buyer1.username,
      shippingAddress: { fullName: "Buyer One", street: "Rua 1", city: "Porto", postalCode: "4000", country: "PT" },
      amount: 150,
      stripeSessionId: `${PREFIX}_cs_1`,
      paidAt: new Date(),
    },
  });
  orderId = order.id;

  buyer1Token = await login(EMAILS[0]!, "securepassword123");
  buyer2Token = await login(EMAILS[1]!, "securepassword123");
  clubToken = await login(EMAILS[2]!, "securepassword123");
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("Public catalogue & charities endpoints", () => {
  it("lists categories", async () => {
    const res = await fetch(`${baseUrl}/api/categories`);
    expect(res.status).toBe(200);
    const cats: any[] = await res.json();
    expect(cats.some((c) => c.slug === `${PREFIX}_jerseys`)).toBe(true);
    expect(cats.some((c) => c.slug === `${PREFIX}_boots`)).toBe(true);
  });

  it("filters public listings by search and category, and hides drafts", async () => {
    const bySearch = await fetch(`${baseUrl}/api/listings?search=${encodeURIComponent("Pedro Gonçalves")}`);
    expect(bySearch.status).toBe(200);
    const searchRows: any[] = await bySearch.json();
    expect(searchRows.map((r) => r.id)).toContain(verifiedListingId);
    expect(searchRows.map((r) => r.id)).not.toContain(draftListingId);

    const byCategory = await fetch(`${baseUrl}/api/listings?category=${PREFIX}_jerseys`);
    expect(byCategory.status).toBe(200);
    const catRows: any[] = await byCategory.json();
    expect(catRows.some((r) => r.id === verifiedListingId)).toBe(true);

    const emptyCat = await fetch(`${baseUrl}/api/listings?category=${PREFIX}_boots`);
    expect(emptyCat.status).toBe(200);
    const emptyRows: any[] = await emptyCat.json();
    expect(emptyRows).toEqual([]);
  });

  it("returns listing detail for verified listing, 400 for bad id, 404 for draft or missing", async () => {
    expect((await fetch(`${baseUrl}/api/listings/not-a-number`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/listings/${draftListingId}`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/listings/99999999`)).status).toBe(404);

    const res = await fetch(`${baseUrl}/api/listings/${verifiedListingId}`);
    expect(res.status).toBe(200);
    const detail: any = await res.json();
    expect(detail.id).toBe(verifiedListingId);
    expect(detail.description).toBe("Match worn signed jersey.");
    expect(detail.player).toEqual({ name: "Pedro Gonçalves", number: 8, position: "MF" });
    expect(detail.charity.id).toBe(verifiedCharityId);
  });

  it("returns public club profile with only verified listings", async () => {
    expect((await fetch(`${baseUrl}/api/clubs/does-not-exist-slug`)).status).toBe(404);

    for (const path of [`/api/clubs/${PREFIX}_sporting`, `/api/clubs/profile/${PREFIX}_sporting`]) {
      const res = await fetch(`${baseUrl}${path}`);
      expect(res.status).toBe(200);
      const body: any = await res.json();
      expect(body.slug).toBe(`${PREFIX}_sporting`);
      expect(body.listings.map((l: any) => l.id)).toEqual([verifiedListingId]);
    }
  });

  it("returns verified charities and excludes unverified charities", async () => {
    const listRes = await fetch(`${baseUrl}/api/charities`);
    expect(listRes.status).toBe(200);
    const charities: any[] = await listRes.json();
    expect(charities.some((c) => c.id === verifiedCharityId)).toBe(true);
    expect(charities.some((c) => c.id === unverifiedCharityId)).toBe(false);

    expect((await fetch(`${baseUrl}/api/charities/abc`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/charities/${unverifiedCharityId}`)).status).toBe(404);

    const detailRes = await fetch(`${baseUrl}/api/charities/${verifiedCharityId}`);
    expect(detailRes.status).toBe(200);
    const detail: any = await detailRes.json();
    expect(detail.id).toBe(verifiedCharityId);
    expect(detail.listings.map((l: any) => l.id)).toEqual([verifiedListingId]);
  });

  it("returns 404 JSON on unknown routes", async () => {
    const res = await fetch(`${baseUrl}/api/definitely-nonexistent-route`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found." });
  });
});

describe("Orders endpoints (/api/orders)", () => {
  it("requires authentication", async () => {
    expect((await fetch(`${baseUrl}/api/orders`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/orders/club`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/orders/${orderId}`)).status).toBe(401);
  });

  it("lists orders scoped to the buyer and club", async () => {
    const b1Res = await fetch(`${baseUrl}/api/orders?page=1`, authed(buyer1Token));
    expect(b1Res.status).toBe(200);
    const b1Body: any = await b1Res.json();
    expect(b1Body.total).toBe(1);
    expect(b1Body.orders[0].id).toBe(orderId);

    const b2Res = await fetch(`${baseUrl}/api/orders`, authed(buyer2Token));
    expect(b2Res.status).toBe(200);
    expect(((await b2Res.json()) as any).total).toBe(0);

    const buyerAsClub = await fetch(`${baseUrl}/api/orders/club`, authed(buyer1Token));
    expect(buyerAsClub.status).toBe(403);
    expect(((await buyerAsClub.json()) as any).error).toBe("club_only");

    const clubRes = await fetch(`${baseUrl}/api/orders/club`, authed(clubToken));
    expect(clubRes.status).toBe(200);
    const clubBody: any = await clubRes.json();
    expect(clubBody.total).toBe(1);
    expect(clubBody.orders[0].id).toBe(orderId);
  });

  it("fetches single order only for owning buyer or owning club", async () => {
    expect((await fetch(`${baseUrl}/api/orders/bad-id`, authed(buyer1Token))).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/orders/${orderId}`, authed(buyer2Token))).status).toBe(404);

    const asBuyer = await fetch(`${baseUrl}/api/orders/${orderId}`, authed(buyer1Token));
    expect(asBuyer.status).toBe(200);
    expect(((await asBuyer.json()) as any).order.id).toBe(orderId);

    const asClub = await fetch(`${baseUrl}/api/orders/${orderId}`, authed(clubToken));
    expect(asClub.status).toBe(200);
    expect(((await asClub.json()) as any).order.id).toBe(orderId);
  });
});
