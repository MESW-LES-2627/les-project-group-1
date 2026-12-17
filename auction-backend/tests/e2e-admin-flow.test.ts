import { describe, it, expect, beforeAll, afterAll } from "bun:test";

// No real emails from this file.
process.env.RESEND_API_KEY = "re_test_e2e_admin_flow";
process.env.STRIPE_SECRET_KEY = "sk_test_e2e_admin_flow";

const { httpServer } = await import("../src/app");
const { prisma } = await import("../src/config/prisma");
const { evictRoom } = await import("../src/services/auction.service");
const { removeUploadedFiles } = await import("../src/utils/imageFiles");

/**
 * End-to-end admin journey, through the API: approve a new club, verify and reject its listings,
 * cancel an auction, and manage users and charities.
 * Everything this file creates uses the "test-e2e-admin" prefix and is deleted at the end.
 */

const PORT = 3032;
const BASE_URL = `http://localhost:${PORT}`;
const PREFIX = "test-e2e-admin";
const PASSWORD = "e2eadminpassword123";

// Smallest valid PNG (1x1), so the server's image check accepts it
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);

let adminToken = "";
let buyerToken = "";
let clubToken = "";
let categoryId = 0;

async function createUser(name: string, role: "BUYER" | "ADMIN") {
  const user = await prisma.user.create({
    data: {
      username: `${PREFIX}-${name}`,
      email: `${PREFIX}-${name}@example.com`,
      passwordHash: await Bun.password.hash(PASSWORD, { algorithm: "argon2id" }),
      country: "PT",
      role,
    },
  });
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
  await prisma.bid.deleteMany({ where: { listing: { club: { slug: { startsWith: PREFIX } } } } });
  await prisma.listing.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.charitableOrganization.deleteMany({ where: { name: { startsWith: PREFIX } } });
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

/** A complete listing sent for verification by the test club. */
function createListing(title: string, charitableOrganizationId?: number) {
  const form = new FormData();
  form.append("categoryId", String(categoryId));
  form.append("title", `${PREFIX} ${title}`);
  form.append("description", "A jersey for the admin journey tests.");
  form.append("startingPrice", "80");
  form.append("auctionEndsAt", new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString());
  form.append("status", "pending_verification");
  if (charitableOrganizationId) {
    form.append("charitableOrganizationId", String(charitableOrganizationId));
    form.append("donationPercentage", "20");
  }
  form.append("images", new Blob([PNG], { type: "image/png" }), "front.png");
  return fetch(`${BASE_URL}/api/clubs/me/listings`, {
    method: "POST",
    headers: { Authorization: `Bearer ${clubToken}` },
    body: form,
  });
}

beforeAll(async () => {
  if (!httpServer.listening) httpServer.listen(PORT);
  await cleanUp(); // leftovers from an interrupted run

  categoryId = (await prisma.category.create({ data: { slug: PREFIX, name: `${PREFIX} category` } })).id;
  adminToken = await createUser("admin", "ADMIN");
  buyerToken = await createUser("buyer", "BUYER");
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("admin journey: approve a club and verify its listings", () => {
  let clubId = 0;
  let verifiedId = 0;
  let rejectedId = 0;

  it("1. a new club registers and cannot list items before approval", async () => {
    const res = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: `${PREFIX}-club`,
        email: `${PREFIX}-club@example.com`,
        password: PASSWORD,
        country: "PT",
        accountType: "CLUB",
        clubName: `${PREFIX} club`,
        clubSlug: `${PREFIX}-club`,
      }),
    });
    expect(res.status).toBe(201);
    const data: any = await res.json();
    clubToken = data.token;

    const blocked = await createListing("before approval");
    expect(blocked.status).toBe(403);
    expect(((await blocked.json()) as any).error).toBe("club_not_approved");
  });

  it("2. the admin finds the pending club and approves it", async () => {
    const res = await api(`/api/admin/clubs?status=pending&search=${PREFIX}`, adminToken);
    expect(res.status).toBe(200);
    const data: any = await res.json();
    const club = data.items.find((item: any) => item.slug === `${PREFIX}-club`);
    expect(club).toBeDefined();
    clubId = club.id;

    const approve = await api(`/api/admin/clubs/${clubId}`, adminToken, "PATCH", { status: "approved" });
    expect(approve.status).toBe(200);
  });

  it("3. the approved club sends two listings for verification", async () => {
    const first = await createListing("to verify");
    const second = await createListing("to reject");
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    verifiedId = ((await first.json()) as any).id;
    rejectedId = ((await second.json()) as any).id;
  });

  it("4. the admin verifies one listing and rejects the other", async () => {
    const verify = await api(`/api/admin/listings/${verifiedId}/status`, adminToken, "PATCH", { status: "verified" });
    expect(verify.status).toBe(200);
    const reject = await api(`/api/admin/listings/${rejectedId}/status`, adminToken, "PATCH", { status: "rejected" });
    expect(reject.status).toBe(200);

    // A rejected listing can't be rejected again: it is no longer under review.
    const again = await api(`/api/admin/listings/${rejectedId}/status`, adminToken, "PATCH", { status: "rejected" });
    expect(again.status).toBe(409);
  });

  it("5. the club sees the result, and only the verified listing is public", async () => {
    const res = await api("/api/clubs/me/listings", clubToken);
    const data: any = await res.json();
    const statusOf = (id: number) => (data.items ?? data).find((item: any) => item.id === id)?.status;
    expect(statusOf(verifiedId)).toBe("verified");
    expect(statusOf(rejectedId)).toBe("rejected");

    expect((await fetch(`${BASE_URL}/api/listings/${verifiedId}`)).status).toBe(200);
    expect((await fetch(`${BASE_URL}/api/listings/${rejectedId}`)).status).toBe(404);
  });

  it("6. the admin cancels the verified auction and nobody can bid on it", async () => {
    const res = await api(`/api/admin/listings/${verifiedId}/cancel`, adminToken, "POST");
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.cancelledAt).not.toBeNull();

    const bid = await api(`/api/auction/${verifiedId}/bids`, buyerToken, "POST", { amount: 100 });
    expect(bid.status).toBe(400);
    expect(await prisma.bid.count({ where: { listingId: verifiedId } })).toBe(0);
  });
});

describe("admin journey: manage users", () => {
  let userId = 0;

  it("1. the admin creates a club user", async () => {
    const res = await api("/api/admin/users", adminToken, "POST", {
      username: `${PREFIX}-managed`,
      email: `${PREFIX}-managed@example.com`,
      password: PASSWORD,
      country: "PT",
      role: "CLUB",
    });
    expect(res.status).toBe(201);
  });

  it("2. the admin finds the user and changes their details", async () => {
    const list = await api(`/api/admin/users?search=${PREFIX}-managed&role=CLUB`, adminToken);
    const data: any = await list.json();
    expect(data.items).toHaveLength(1);
    userId = data.items[0].id;

    const res = await api(`/api/admin/users/${userId}`, adminToken, "PATCH", { country: "ES" });
    expect(res.status).toBe(200);
    const user: any = await (await api(`/api/admin/users/${userId}`, adminToken)).json();
    expect((user.user ?? user).country).toBe("ES");
  });

  it("3. the admin deletes the user", async () => {
    const res = await api(`/api/admin/users/${userId}`, adminToken, "DELETE");
    expect(res.status).toBe(200);
    expect((await api(`/api/admin/users/${userId}`, adminToken)).status).toBe(404);
  });
});

describe("admin journey: manage charities", () => {
  let charityId = 0;

  it("1. a new charity is not public until the admin verifies it", async () => {
    const res = await api("/api/admin/charitable-organizations", adminToken, "POST", {
      name: `${PREFIX} charity`,
      description: "Football for every child.",
      country: "PT",
    });
    expect(res.status).toBe(201);
    charityId = ((await res.json()) as any).organization.id;

    const publicList: any[] = (await (await fetch(`${BASE_URL}/api/charities`)).json()) as any[];
    expect(publicList.map((c) => c.id)).not.toContain(charityId);

    // A club can't support a charity that isn't verified yet
    const listing = await createListing("unverified charity", charityId);
    expect(listing.status).toBe(400);
    expect(((await listing.json()) as any).error).toBe("invalid_charitable_organization");
  });

  it("2. after verification the charity is public and clubs can support it", async () => {
    const res = await api(`/api/admin/charitable-organizations/${charityId}`, adminToken, "PATCH", { verified: true });
    expect(res.status).toBe(200);

    const publicList: any[] = (await (await fetch(`${BASE_URL}/api/charities`)).json()) as any[];
    expect(publicList.map((c) => c.id)).toContain(charityId);

    const listing = await createListing("verified charity", charityId);
    expect(listing.status).toBe(201);
    expect(((await listing.json()) as any).charitableOrganizationId).toBe(charityId);
  });

  it("3. the admin deletes a charity", async () => {
    const res = await api("/api/admin/charitable-organizations", adminToken, "POST", { name: `${PREFIX} old charity` });
    const id = ((await res.json()) as any).organization.id;

    expect((await api(`/api/admin/charitable-organizations/${id}`, adminToken, "DELETE")).status).toBe(200);
    expect((await api(`/api/admin/charitable-organizations/${id}`, adminToken)).status).toBe(404);
  });
});
