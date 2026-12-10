import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";
import { donationAmount, toDonation } from "../src/models/winner.model";

const ADMIN_EMAIL = "charity-selection-admin@test.pt";
const CLUB_EMAIL = "charity-selection-club@test.pt";
const CLUB_SLUG = "charity-selection-club";
const CATEGORY_SLUG = "charity-selection-category";
const VERIFIED_NAME = "Verified Selection Charity";
const UNVERIFIED_NAME = "Unverified Selection Charity";
const LISTING_TITLE = "Charity Selection Test Shirt";
const REJECTED_TITLE = "Charity Selection Rejected Shirt";
const BUYER_EMAIL = "charity-selection-buyer@test.pt";
const DRAFT_TITLE = "Charity Selection Draft Shirt";
const NO_CHARITY_TITLE = "Charity Selection No Cause Shirt";

let baseUrl = "";
let adminToken = "";
let clubToken = "";
let clubId = 0;
let categoryId = 0;
let verifiedId = 0;
let unverifiedId = 0;
let listingId = 0;

function authed(token: string, method: string, body?: unknown) {
  return {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

async function cleanUp() {
  await prisma.winner.deleteMany({ where: { email: BUYER_EMAIL } });
  await prisma.listing.deleteMany({ where: { title: { in: [LISTING_TITLE, REJECTED_TITLE, DRAFT_TITLE, NO_CHARITY_TITLE] } } });
  await prisma.club.deleteMany({ where: { slug: CLUB_SLUG } });
  await prisma.user.deleteMany({ where: { email: { in: [ADMIN_EMAIL, CLUB_EMAIL, BUYER_EMAIL] } } });
  await prisma.charitableOrganization.deleteMany({
    where: { name: { in: [VERIFIED_NAME, UNVERIFIED_NAME] } },
  });
  await prisma.category.deleteMany({ where: { slug: CATEGORY_SLUG } });
}

beforeAll(async () => {
  if (!httpServer.listening) {
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  }
  const address = httpServer.address();
  const port = typeof address === "object" && address ? address.port : 3000;
  baseUrl = `http://127.0.0.1:${port}`;

  await cleanUp();

  const adminHash = await Bun.password.hash("adminpassword123", { algorithm: "argon2id" });
  await prisma.user.create({
    data: {
      username: "charityselectionadmin",
      email: ADMIN_EMAIL,
      passwordHash: adminHash,
      country: "PT",
      role: "ADMIN",
    },
  });
  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: "adminpassword123" }),
  });
  adminToken = ((await adminLogin.json()) as { token: string }).token;

  const category = await prisma.category.create({
    data: { slug: CATEGORY_SLUG, name: "Charity selection" },
    select: { id: true },
  });
  categoryId = category.id;

  const register = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "charityselectionclub",
      email: CLUB_EMAIL,
      password: "clubpassword123",
      country: "PT",
      accountType: "CLUB",
      clubName: "Charity Selection Club",
      clubSlug: CLUB_SLUG,
    }),
  });
  const registered: any = await register.json();
  clubToken = registered.token;
  clubId = registered.user.club.id;

  await fetch(`${baseUrl}/api/admin/clubs/${clubId}`, authed(adminToken, "PATCH", { status: "approved" }));

  const verified = await fetch(
    `${baseUrl}/api/admin/charitable-organizations`,
    authed(adminToken, "POST", {
      name: VERIFIED_NAME,
      description: "A verified charity.",
      logoUrl: "/images/charities/goal-for-kids.svg",
      country: "PT",
      verified: true,
    }),
  );
  verifiedId = ((await verified.json()) as any).organization.id;

  const unverified = await fetch(
    `${baseUrl}/api/admin/charitable-organizations`,
    authed(adminToken, "POST", {
      name: UNVERIFIED_NAME,
      description: "Still waiting for approval.",
      country: "BR",
      verified: false,
    }),
  );
  unverifiedId = ((await unverified.json()) as any).organization.id;
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("verified charity selection", () => {
  it("lists only verified charities for clubs", async () => {
    const response = await fetch(`${baseUrl}/api/charities`);
    const charities = (await response.json()) as any[];

    expect(response.status).toBe(200);
    expect(charities.some((charity) => charity.id === verifiedId)).toBe(true);
    expect(charities.some((charity) => charity.id === unverifiedId)).toBe(false);
    const verified = charities.find((charity) => charity.id === verifiedId);
    expect(verified.country).toBe("PT");
  });

  it("rejects an unverified charity", async () => {
    const response = await fetch(
      `${baseUrl}/api/clubs/me/listings`,
      authed(clubToken, "POST", {
        categoryId,
        title: REJECTED_TITLE,
        description: "This listing tries to use an unverified charity.",
        charitableOrganizationId: unverifiedId,
        donationPercentage: 10,
      }),
    );

    expect(response.status).toBe(400);
    expect(((await response.json()) as any).error).toBe("invalid_charitable_organization");
  });

  it("associates a verified charity and donation percentage with the auction", async () => {
    const response = await fetch(
      `${baseUrl}/api/clubs/me/listings`,
      authed(clubToken, "POST", {
        categoryId,
        title: LISTING_TITLE,
        description: "A listing that supports a verified charity.",
        charitableOrganizationId: verifiedId,
        donationPercentage: 15,
      }),
    );
    const listing: any = await response.json();

    expect(response.status).toBe(201);
    expect(listing.charitableOrganizationId).toBe(verifiedId);
    expect(listing.donationPercentage).toBe(15);
    expect(listing.charitableOrganization.name).toBe(VERIFIED_NAME);
    listingId = listing.id;
  });

  it("returns the charity and donation percentage in the public auction details", async () => {
    await prisma.listing.update({
      where: { id: listingId },
      data: { status: "verified", verifiedAt: new Date() },
    });

    const response = await fetch(`${baseUrl}/api/listings/${listingId}`);
    const listing: any = await response.json();

    expect(response.status).toBe(200);
    expect(listing.charity).toMatchObject({
      id: verifiedId,
      name: VERIFIED_NAME,
      description: "A verified charity.",
      country: "PT",
      logoUrl: "/images/charities/goal-for-kids.svg",
    });
    expect(listing.donationPercentage).toBe(15);
  });
});

/**
 * Tests for the charitable impact of a completed sale (#105)
 *
 * Verifies:
 * 1. The donation is the configured percentage of the final price, rounded to the cent
 * 2. No donation is shown when the listing has no charity or no percentage
 * 3. The purchase history, the purchase details and the order confirmation return the donation
 */
describe("charitable impact of completed sales", () => {
  let buyerToken = "";
  let winnerId = 0;

  beforeAll(async () => {
    const register = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "charityselectionbuyer",
        email: BUYER_EMAIL,
        password: "buyerpassword123",
        country: "PT",
      }),
    });
    buyerToken = ((await register.json()) as { token: string }).token;

    // A paid sale of the listing created above (15% to the verified charity).
    const winner = await prisma.winner.create({
      data: {
        itemName: LISTING_TITLE,
        socketId: "charityselectionbuyer",
        email: BUYER_EMAIL,
        winningBid: 250.5,
        listingId,
        status: "paid",
        paidAt: new Date(),
      },
    });
    winnerId = winner.id;
  });

  it("calculates the donation from the final price and the percentage", () => {
    expect(donationAmount(250.5, 15)).toBe(37.58);
    expect(donationAmount(100, 10)).toBe(10);
    expect(donationAmount(0.1, 50)).toBe(0.05);
    expect(donationAmount(99.99, 0)).toBe(0);
  });

  it("returns no donation without a charity or a percentage", () => {
    const charity = { name: VERIFIED_NAME, logoUrl: null };
    expect(toDonation(100, null)).toBeNull();
    expect(toDonation(100, { donationPercentage: 10, charitableOrganization: null })).toBeNull();
    expect(toDonation(100, { donationPercentage: null, charitableOrganization: charity })).toBeNull();
    expect(toDonation(100, { donationPercentage: 0, charitableOrganization: charity })).toBeNull();
  });

  it("shows the donation in the purchase history", async () => {
    const response = await fetch(`${baseUrl}/api/users/me/purchases`, authed(buyerToken, "GET"));
    const data: any = await response.json();
    const purchase = data.purchases.find((p: any) => p.id === winnerId);

    expect(response.status).toBe(200);
    expect(purchase.donation).toMatchObject({ amount: 37.58, percentage: 15, charityName: VERIFIED_NAME });
  });

  it("shows the donation in the purchase details", async () => {
    const response = await fetch(`${baseUrl}/api/users/me/purchases/${winnerId}`, authed(buyerToken, "GET"));
    const data: any = await response.json();

    expect(response.status).toBe(200);
    expect(data.purchase.donation).toMatchObject({ amount: 37.58, percentage: 15, charityName: VERIFIED_NAME });
  });

  it("shows the donation on the order confirmation", async () => {
    const response = await fetch(`${baseUrl}/api/checkout/${winnerId}`, authed(buyerToken, "GET"));
    const data: any = await response.json();

    expect(response.status).toBe(200);
    expect(data.item.donation).toMatchObject({ amount: 37.58, percentage: 15, charityName: VERIFIED_NAME });
  });
});

/**
 * Tests for the auctions shown on a charity page (#157)
 *
 * Verifies:
 * 1. Only verified listings that support the charity are shown and counted
 * 2. The charity page returns the charity name with its auctions
 * 3. An unverified or unknown charity has no public page
 */
describe("auctions by charity", () => {
  beforeAll(async () => {
    // A draft that supports the charity: not public, so it must not show up.
    await prisma.listing.create({
      data: {
        clubId,
        categoryId,
        title: DRAFT_TITLE,
        description: "Not verified yet.",
        charitableOrganizationId: verifiedId,
        donationPercentage: 20,
      },
    });
    // A public listing that supports no charity: it must not show up either.
    await prisma.listing.create({
      data: {
        clubId,
        categoryId,
        title: NO_CHARITY_TITLE,
        description: "Supports no cause.",
        status: "verified",
        verifiedAt: new Date(),
      },
    });
    // A sale still waiting for payment: nothing has reached the charity yet.
    await prisma.winner.create({
      data: {
        itemName: LISTING_TITLE,
        socketId: "charityselectionbuyer",
        email: BUYER_EMAIL,
        winningBid: 500,
        listingId,
        status: "pending_payment",
      },
    });
  });

  it("counts only the verified listings that support the charity", async () => {
    const charities = (await (await fetch(`${baseUrl}/api/charities`)).json()) as any[];
    const charity = charities.find((c) => c.id === verifiedId);

    expect(charity.auctionCount).toBe(1);
  });

  it("returns the charity with only the auctions that support it", async () => {
    const response = await fetch(`${baseUrl}/api/charities/${verifiedId}`);
    const charity: any = await response.json();

    expect(response.status).toBe(200);
    expect(charity).toMatchObject({ id: verifiedId, name: VERIFIED_NAME, auctionCount: 1 });
    expect(charity.listings.map((listing: any) => listing.id)).toEqual([listingId]);
  });

  it("counts only the donation share of paid sales as money raised", async () => {
    // The paid sale from the #105 tests: €250.50 at 15% = €37.58. The €500 sale is unpaid.
    const charities = (await (await fetch(`${baseUrl}/api/charities`)).json()) as any[];
    const charity = charities.find((c) => c.id === verifiedId);

    expect(charity.raised).toBe(37.58);
  });

  it("shows the money raised on the charity page", async () => {
    const charity: any = await (await fetch(`${baseUrl}/api/charities/${verifiedId}`)).json();

    expect(charity.raised).toBe(37.58);
  });

  it("has no public page for an unverified or unknown charity", async () => {
    expect((await fetch(`${baseUrl}/api/charities/${unverifiedId}`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/charities/999999`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/charities/abc`)).status).toBe(400);
  });
});
