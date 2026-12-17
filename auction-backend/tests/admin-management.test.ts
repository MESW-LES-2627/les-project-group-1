import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";

const PREFIX = "admin_mgmt";
const EMAILS = [
  `${PREFIX}_admin@test.pt`,
  `${PREFIX}_buyer@test.pt`,
  `${PREFIX}_club_owner@test.pt`,
  `${PREFIX}_created@test.pt`,
  `${PREFIX}_created_dup@test.pt`,
];

let baseUrl = "";
let adminToken = "";
let buyerToken = "";
let clubToken = "";
let adminId = 0;
let buyerId = 0;
let clubId = 0;
let categoryId = 0;
let cancelledListingId = 0;
let verifiedListingId = 0;

function authed(token: string, method = "GET", body?: unknown) {
  return {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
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
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: `${PREFIX}_cat` } });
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
  const admin = await prisma.user.create({
    data: { username: `${PREFIX}_admin`, email: EMAILS[0]!, passwordHash: passHash, country: "PT", role: "ADMIN" },
  });
  adminId = admin.id;

  const buyer = await prisma.user.create({
    data: { username: `${PREFIX}_buyer`, email: EMAILS[1]!, passwordHash: passHash, country: "PT", role: "BUYER" },
  });
  buyerId = buyer.id;

  const clubOwner = await prisma.user.create({
    data: { username: `${PREFIX}_club`, email: EMAILS[2]!, passwordHash: passHash, country: "PT", role: "CLUB" },
  });
  const club = await prisma.club.create({
    data: { userId: clubOwner.id, name: `${PREFIX} Athletic`, slug: `${PREFIX}_athletic`, status: "pending" },
  });
  clubId = club.id;

  const cat = await prisma.category.create({
    data: { slug: `${PREFIX}_cat`, name: `${PREFIX} Jerseys` },
  });
  categoryId = cat.id;

  const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const cancelled = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} Cancelled Jersey`,
      description: "Cancelled listing for admin status test.",
      status: "verified",
      startingPrice: 50,
      auctionEndsAt: future,
      cancelledAt: new Date(),
    },
  });
  cancelledListingId = cancelled.id;

  const verified = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} Verified Jersey`,
      description: "Verified listing for admin status test.",
      status: "verified",
      startingPrice: 75,
      auctionEndsAt: future,
    },
  });
  verifiedListingId = verified.id;

  adminToken = await login(EMAILS[0]!, "securepassword123");
  buyerToken = await login(EMAILS[1]!, "securepassword123");
  clubToken = await login(EMAILS[2]!, "securepassword123");
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("Admin access control", () => {
  it("blocks unauthenticated, BUYER, and CLUB requests", async () => {
    expect((await fetch(`${baseUrl}/api/admin/users`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/admin/users`, authed(buyerToken))).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/admin/users`, authed(clubToken))).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/admin/clubs`, authed(buyerToken))).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/admin/listings`, authed(clubToken))).status).toBe(403);
  });
});

describe("Admin users management (/api/admin/users)", () => {
  let createdUserId = 0;

  it("lists users with search and role filters, and rejects invalid role", async () => {
    const bad = await fetch(`${baseUrl}/api/admin/users?role=SUPERADMIN`, authed(adminToken));
    expect(bad.status).toBe(400);

    const res = await fetch(
      `${baseUrl}/api/admin/users?role=BUYER&search=${PREFIX}_buyer&page=1&limit=10`,
      authed(adminToken),
    );
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.total).toBe(1);
    expect(body.items[0].email).toBe(EMAILS[1]);
    expect(body.items[0].passwordHash).toBeUndefined();
  });

  it("validates and creates ADMIN/CLUB users via POST /api/admin/users", async () => {
    const missing = await fetch(
      `${baseUrl}/api/admin/users`,
      authed(adminToken, "POST", { username: "x", email: EMAILS[3] }),
    );
    expect(missing.status).toBe(400);

    const buyerRole = await fetch(
      `${baseUrl}/api/admin/users`,
      authed(adminToken, "POST", {
        username: `${PREFIX}_b2`,
        email: EMAILS[3],
        password: "securepassword123",
        country: "PT",
        role: "BUYER",
      }),
    );
    expect(buyerRole.status).toBe(400);

    const shortPass = await fetch(
      `${baseUrl}/api/admin/users`,
      authed(adminToken, "POST", {
        username: `${PREFIX}_c2`,
        email: EMAILS[3],
        password: "short",
        country: "PT",
        role: "CLUB",
      }),
    );
    expect(shortPass.status).toBe(400);

    const createdRes = await fetch(
      `${baseUrl}/api/admin/users`,
      authed(adminToken, "POST", {
        username: `${PREFIX}_created`,
        email: EMAILS[3],
        password: "securepassword123",
        country: "ES",
        role: "CLUB",
      }),
    );
    expect(createdRes.status).toBe(201);
    const createdBody: any = await createdRes.json();
    expect(createdBody.user.role).toBe("CLUB");

    const row = await prisma.user.findUniqueOrThrow({ where: { email: EMAILS[3]! } });
    createdUserId = row.id;

    const dupRes = await fetch(
      `${baseUrl}/api/admin/users`,
      authed(adminToken, "POST", {
        username: `${PREFIX}_created_other`,
        email: EMAILS[3],
        password: "securepassword123",
        country: "ES",
        role: "ADMIN",
      }),
    );
    expect(dupRes.status).toBe(400);
  });

  it("gets user by id and handles invalid/missing ids", async () => {
    expect((await fetch(`${baseUrl}/api/admin/users/abc`, authed(adminToken))).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/admin/users/99999999`, authed(adminToken))).status).toBe(404);

    const res = await fetch(`${baseUrl}/api/admin/users/${createdUserId}`, authed(adminToken));
    expect(res.status).toBe(200);
    const user: any = await res.json();
    expect(user.id).toBe(createdUserId);
    expect(user.email).toBe(EMAILS[3]);
  });

  it("updates user fields, blocks self-role change, and handles conflicts/missing", async () => {
    expect((await fetch(`${baseUrl}/api/admin/users/0`, authed(adminToken, "PATCH", { country: "FR" }))).status).toBe(
      400,
    );
    expect((await fetch(`${baseUrl}/api/admin/users/${createdUserId}`, authed(adminToken, "PATCH", {}))).status).toBe(
      400,
    );

    const selfDemote = await fetch(
      `${baseUrl}/api/admin/users/${adminId}`,
      authed(adminToken, "PATCH", { role: "BUYER" }),
    );
    expect(selfDemote.status).toBe(400);
    expect(((await selfDemote.json()) as any).error).toBe("You cannot change your own role.");

    const conflict = await fetch(
      `${baseUrl}/api/admin/users/${createdUserId}`,
      authed(adminToken, "PATCH", { email: EMAILS[1] }),
    );
    expect(conflict.status).toBe(409);

    const notFound = await fetch(
      `${baseUrl}/api/admin/users/99999999`,
      authed(adminToken, "PATCH", { country: "FR" }),
    );
    expect(notFound.status).toBe(404);

    const updated = await fetch(
      `${baseUrl}/api/admin/users/${createdUserId}`,
      authed(adminToken, "PATCH", { username: `${PREFIX}_updated`, country: "FR", role: "ADMIN" }),
    );
    expect(updated.status).toBe(200);
    const body: any = await updated.json();
    expect(body.user.username).toBe(`${PREFIX}_updated`);
    expect(body.user.country).toBe("FR");
    expect(body.user.role).toBe("ADMIN");
  });

  it("deletes another user and prevents deleting self", async () => {
    const selfDel = await fetch(`${baseUrl}/api/admin/users/${adminId}`, authed(adminToken, "DELETE"));
    expect(selfDel.status).toBe(400);
    expect(((await selfDel.json()) as any).error).toBe("You cannot delete your own account.");

    expect((await fetch(`${baseUrl}/api/admin/users/99999999`, authed(adminToken, "DELETE"))).status).toBe(404);

    const del = await fetch(`${baseUrl}/api/admin/users/${createdUserId}`, authed(adminToken, "DELETE"));
    expect(del.status).toBe(200);

    const after = await fetch(`${baseUrl}/api/admin/users/${createdUserId}`, authed(adminToken));
    expect(after.status).toBe(404);
  });
});

describe("Admin clubs management (/api/admin/clubs)", () => {
  it("lists clubs with status/search filters and rejects invalid status", async () => {
    expect((await fetch(`${baseUrl}/api/admin/clubs?status=unknown`, authed(adminToken))).status).toBe(400);

    const res = await fetch(
      `${baseUrl}/api/admin/clubs?status=pending&search=${PREFIX}_athletic`,
      authed(adminToken),
    );
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.total).toBe(1);
    expect(body.items[0].id).toBe(clubId);
    expect(body.items[0].user.email).toBe(EMAILS[2]);
  });

  it("approves, rejects, and validates club status transitions", async () => {
    expect(
      (await fetch(`${baseUrl}/api/admin/clubs/bad`, authed(adminToken, "PATCH", { status: "approved" }))).status,
    ).toBe(400);
    expect(
      (await fetch(`${baseUrl}/api/admin/clubs/${clubId}`, authed(adminToken, "PATCH", { status: "active" }))).status,
    ).toBe(400);
    expect(
      (await fetch(`${baseUrl}/api/admin/clubs/99999999`, authed(adminToken, "PATCH", { status: "approved" }))).status,
    ).toBe(404);

    const approveRes = await fetch(
      `${baseUrl}/api/admin/clubs/${clubId}`,
      authed(adminToken, "PATCH", { status: "approved" }),
    );
    expect(approveRes.status).toBe(200);
    expect(((await approveRes.json()) as any).club.status).toBe("approved");

    const rejectRes = await fetch(
      `${baseUrl}/api/admin/clubs/${clubId}`,
      authed(adminToken, "PATCH", { status: "rejected" }),
    );
    expect(rejectRes.status).toBe(200);
    expect(((await rejectRes.json()) as any).club.status).toBe("rejected");
  });
});

describe("Admin listings edge cases (/api/admin/listings)", () => {
  it("validates listing status filter on GET /api/admin/listings", async () => {
    expect((await fetch(`${baseUrl}/api/admin/listings?status=bogus`, authed(adminToken))).status).toBe(400);

    const res = await fetch(`${baseUrl}/api/admin/listings?status=verified&limit=50`, authed(adminToken));
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.items.some((i: any) => i.id === verifiedListingId)).toBe(true);
  });

  it("enforces status rules on PATCH /api/admin/listings/:id/status", async () => {
    expect(
      (await fetch(`${baseUrl}/api/admin/listings/0/status`, authed(adminToken, "PATCH", { status: "verified" })))
        .status,
    ).toBe(400);
    expect(
      (
        await fetch(
          `${baseUrl}/api/admin/listings/${verifiedListingId}/status`,
          authed(adminToken, "PATCH", { status: "draft" }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await fetch(`${baseUrl}/api/admin/listings/99999999/status`, authed(adminToken, "PATCH", { status: "verified" })))
        .status,
    ).toBe(404);

    // Cancelled listing cannot change status
    const cancelledRes = await fetch(
      `${baseUrl}/api/admin/listings/${cancelledListingId}/status`,
      authed(adminToken, "PATCH", { status: "verified" }),
    );
    expect(cancelledRes.status).toBe(409);
    expect(((await cancelledRes.json()) as any).error).toBe("listing_cancelled");

    // Cannot reject an already verified listing
    const rejectVerified = await fetch(
      `${baseUrl}/api/admin/listings/${verifiedListingId}/status`,
      authed(adminToken, "PATCH", { status: "rejected" }),
    );
    expect(rejectVerified.status).toBe(409);
    expect(((await rejectVerified.json()) as any).error).toBe("not_under_review");
  });
});
