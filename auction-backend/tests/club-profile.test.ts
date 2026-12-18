import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";
import { UPLOADS_DIR } from "../src/config/uploads";
import { removeUploadedFiles } from "../src/utils/imageFiles";

const PREFIX = "club_prof";
const EMAILS = [
  `${PREFIX}_owner1@test.pt`,
  `${PREFIX}_owner2@test.pt`,
  `${PREFIX}_buyer@test.pt`,
  `${PREFIX}_noclub@test.pt`,
];

const PNG_BUF = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPG_BUF = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

let baseUrl = "";
let clubToken1 = "";
let clubToken2 = "";
let buyerToken = "";
let noClubToken = "";
const uploadedToClean: string[] = [];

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
  await removeUploadedFiles(uploadedToClean);
  uploadedToClean.length = 0;
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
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
  const owner1 = await prisma.user.create({
    data: { username: `${PREFIX}_owner1`, email: EMAILS[0]!, passwordHash: passHash, country: "PT", role: "CLUB" },
  });
  await prisma.club.create({
    data: {
      userId: owner1.id,
      name: `${PREFIX} Club One`,
      slug: `${PREFIX}_one`,
      description: "Initial bio",
      status: "pending",
    },
  });

  const owner2 = await prisma.user.create({
    data: { username: `${PREFIX}_owner2`, email: EMAILS[1]!, passwordHash: passHash, country: "PT", role: "CLUB" },
  });
  await prisma.club.create({
    data: {
      userId: owner2.id,
      name: `${PREFIX} Club Two`,
      slug: `${PREFIX}_two`,
      status: "approved",
    },
  });

  await prisma.user.create({
    data: { username: `${PREFIX}_buyer`, email: EMAILS[2]!, passwordHash: passHash, country: "PT", role: "BUYER" },
  });

  await prisma.user.create({
    data: { username: `${PREFIX}_noclub`, email: EMAILS[3]!, passwordHash: passHash, country: "PT", role: "CLUB" },
  });

  clubToken1 = await login(EMAILS[0]!, "securepassword123");
  clubToken2 = await login(EMAILS[1]!, "securepassword123");
  buyerToken = await login(EMAILS[2]!, "securepassword123");
  noClubToken = await login(EMAILS[3]!, "securepassword123");
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("Club auth & approval guards", () => {
  it("blocks unauthenticated and BUYER users from /api/clubs/me", async () => {
    expect((await fetch(`${baseUrl}/api/clubs/me`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/clubs/me`, authed(buyerToken))).status).toBe(403);
  });

  it("enforces requireApprovedClub on /api/clubs/me/listings", async () => {
    const noClub = await fetch(`${baseUrl}/api/clubs/me/listings`, authed(noClubToken));
    expect(noClub.status).toBe(403);
    expect(((await noClub.json()) as any).error).toBe("no_club");

    const pendingClub = await fetch(`${baseUrl}/api/clubs/me/listings`, authed(clubToken1));
    expect(pendingClub.status).toBe(403);
    expect(((await pendingClub.json()) as any).error).toBe("club_not_approved");

    const approvedClub = await fetch(`${baseUrl}/api/clubs/me/listings`, authed(clubToken2));
    expect(approvedClub.status).toBe(200);
  });
});

describe("Club profile management (/api/clubs/me)", () => {
  it("returns 404 when user has no club row", async () => {
    const res = await fetch(`${baseUrl}/api/clubs/me`, authed(noClubToken));
    expect(res.status).toBe(404);
  });

  it("fetches own club profile", async () => {
    const res = await fetch(`${baseUrl}/api/clubs/me`, authed(clubToken1));
    expect(res.status).toBe(200);
    const club: any = await res.json();
    expect(club.slug).toBe(`${PREFIX}_one`);
    expect(club.name).toBe(`${PREFIX} Club One`);
    expect(club.description).toBe("Initial bio");
    expect(club.listings).toEqual([]);
  });

  it("validates and updates club name and description, handling duplicates", async () => {
    expect((await fetch(`${baseUrl}/api/clubs/me`, authed(clubToken1, "PUT", {}))).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/clubs/me`, authed(clubToken1, "PUT", { name: "A" }))).status).toBe(400);
    expect(
      (await fetch(`${baseUrl}/api/clubs/me`, authed(clubToken1, "PUT", { description: "x".repeat(1001) }))).status,
    ).toBe(400);

    const dup = await fetch(
      `${baseUrl}/api/clubs/me`,
      authed(clubToken1, "PUT", { name: `${PREFIX} Club Two` }),
    );
    expect(dup.status).toBe(409);

    const updated = await fetch(
      `${baseUrl}/api/clubs/me`,
      authed(clubToken1, "PUT", { name: `  ${PREFIX} Club One Renamed  `, description: "  Updated bio  " }),
    );
    expect(updated.status).toBe(200);
    const body: any = await updated.json();
    expect(body.club.name).toBe(`${PREFIX} Club One Renamed`);
    expect(body.club.description).toBe("Updated bio");
  });
});

describe("Club logo upload & removal (/api/clubs/me/logo)", () => {
  let firstLogoUrl = "";
  let secondLogoUrl = "";

  it("rejects missing, non-image, or oversized logos", async () => {
    const emptyRes = await fetch(`${baseUrl}/api/clubs/me/logo`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${clubToken1}`, "Content-Type": "image/png" },
    });
    expect(emptyRes.status).toBe(400);

    const fakePngRes = await fetch(`${baseUrl}/api/clubs/me/logo`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${clubToken1}`, "Content-Type": "image/png" },
      body: Buffer.from("not actually a png file at all"),
    });
    expect(fakePngRes.status).toBe(400);

    const tooLarge = Buffer.alloc(2 * 1024 * 1024 + 64, 0);
    PNG_BUF.copy(tooLarge, 0);
    const largeRes = await fetch(`${baseUrl}/api/clubs/me/logo`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${clubToken1}`, "Content-Type": "image/png" },
      body: tooLarge,
    });
    expect(largeRes.status).toBe(413);
  });

  it("uploads a PNG logo, serves it statically, replaces it with JPEG, and deletes it", async () => {
    const up1 = await fetch(`${baseUrl}/api/clubs/me/logo`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${clubToken1}`, "Content-Type": "image/png" },
      body: PNG_BUF,
    });
    expect(up1.status).toBe(200);
    firstLogoUrl = ((await up1.json()) as any).logoUrl;
    uploadedToClean.push(firstLogoUrl);
    expect(firstLogoUrl.startsWith("/uploads/logos/")).toBe(true);
    expect(firstLogoUrl.endsWith(".png")).toBe(true);

    const firstDiskPath = path.join(UPLOADS_DIR, firstLogoUrl.slice("/uploads/".length));
    expect(existsSync(firstDiskPath)).toBe(true);

    // Static serving check
    const staticRes = await fetch(`${baseUrl}${firstLogoUrl}`);
    expect(staticRes.status).toBe(200);

    // Replace with JPEG -> old PNG file should be deleted
    const up2 = await fetch(`${baseUrl}/api/clubs/me/logo`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${clubToken1}`, "Content-Type": "image/jpeg" },
      body: JPG_BUF,
    });
    expect(up2.status).toBe(200);
    secondLogoUrl = ((await up2.json()) as any).logoUrl;
    uploadedToClean.push(secondLogoUrl);
    expect(secondLogoUrl.endsWith(".jpg")).toBe(true);
    expect(existsSync(firstDiskPath)).toBe(false);

    const secondDiskPath = path.join(UPLOADS_DIR, secondLogoUrl.slice("/uploads/".length));
    expect(existsSync(secondDiskPath)).toBe(true);

    // Delete logo -> file removed and logoUrl set to null
    const delRes = await fetch(`${baseUrl}/api/clubs/me/logo`, authed(clubToken1, "DELETE"));
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ logoUrl: null });
    expect(existsSync(secondDiskPath)).toBe(false);
  });
});
