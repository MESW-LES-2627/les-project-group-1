import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";

const PREFIX = "addr_test";
const EMAILS = [`${PREFIX}_1@test.pt`, `${PREFIX}_2@test.pt`];

let baseUrl = "";
let user1Token = "";
let user2Token = "";
let user1Id = 0;

async function register(username: string, email: string) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password: "securepassword123", country: "PT" }),
  });
  const data: any = await res.json();
  return data.token as string;
}

function authed(token: string, method: string, body?: unknown) {
  return {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

async function cleanUp() {
  await prisma.address.deleteMany({ where: { user: { email: { in: EMAILS } } } });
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
  user1Token = await register(`${PREFIX}_u1`, EMAILS[0]!);
  user2Token = await register(`${PREFIX}_u2`, EMAILS[1]!);
  const u1 = await prisma.user.findUniqueOrThrow({ where: { email: EMAILS[0]! } });
  user1Id = u1.id;
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("Shipping Addresses API (/api/addresses)", () => {
  let firstAddrId = 0;
  let secondAddrId = 0;

  it("rejects unauthenticated requests on all endpoints", async () => {
    expect((await fetch(`${baseUrl}/api/addresses`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/addresses`, { method: "POST", body: "{}" })).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/addresses/1`, { method: "PUT", body: "{}" })).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/addresses/1`, { method: "DELETE" })).status).toBe(401);

    expect((await fetch(`${baseUrl}/api/addresses`, authed("bad.token", "GET"))).status).toBe(401);
  });

  it("rejects creating an address with missing required fields", async () => {
    const res = await fetch(
      `${baseUrl}/api/addresses`,
      authed(user1Token, "POST", { fullName: "Ana", street: "Rua 1", city: "Porto" }),
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as any).error).toBe("Missing required fields");
  });

  it("creates addresses and toggles isDefault cleanly", async () => {
    const res1 = await fetch(
      `${baseUrl}/api/addresses`,
      authed(user1Token, "POST", {
        fullName: "Ana Silva",
        street: "Rua A, 10",
        city: "Porto",
        state: "Porto",
        postalCode: "4000-001",
        country: "PT",
        isDefault: true,
      }),
    );
    expect(res1.status).toBe(201);
    const addr1: any = await res1.json();
    firstAddrId = addr1.id;
    expect(addr1.isDefault).toBe(true);
    expect(addr1.userId).toBe(user1Id);

    const res2 = await fetch(
      `${baseUrl}/api/addresses`,
      authed(user1Token, "POST", {
        fullName: "Ana Trabalho",
        street: "Av. da Boavista, 50",
        city: "Porto",
        postalCode: "4100-111",
        country: "PT",
        isDefault: true,
      }),
    );
    expect(res2.status).toBe(201);
    const addr2: any = await res2.json();
    secondAddrId = addr2.id;
    expect(addr2.isDefault).toBe(true);

    // Listing returns both, with the new default first and the previous default unset
    const listRes = await fetch(`${baseUrl}/api/addresses`, authed(user1Token, "GET"));
    expect(listRes.status).toBe(200);
    const list: any = await listRes.json();
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(secondAddrId);
    expect(list[0].isDefault).toBe(true);
    expect(list[1].id).toBe(firstAddrId);
    expect(list[1].isDefault).toBe(false);
  });

  it("updates an address and promotes it to default", async () => {
    const res = await fetch(
      `${baseUrl}/api/addresses/${firstAddrId}`,
      authed(user1Token, "PUT", {
        fullName: "Ana Silva Updated",
        street: "Rua Nova, 99",
        city: "Lisboa",
        state: "Lisboa",
        postalCode: "1000-001",
        country: "PT",
        isDefault: true,
      }),
    );
    expect(res.status).toBe(200);
    const updated: any = await res.json();
    expect(updated.fullName).toBe("Ana Silva Updated");
    expect(updated.city).toBe("Lisboa");
    expect(updated.isDefault).toBe(true);

    const list: any = await (await fetch(`${baseUrl}/api/addresses`, authed(user1Token, "GET"))).json();
    expect(list[0].id).toBe(firstAddrId);
    expect(list[1].isDefault).toBe(false);
  });

  it("isolates addresses across users", async () => {
    const u2List: any = await (await fetch(`${baseUrl}/api/addresses`, authed(user2Token, "GET"))).json();
    expect(u2List).toEqual([]);

    const updateOther = await fetch(
      `${baseUrl}/api/addresses/${firstAddrId}`,
      authed(user2Token, "PUT", {
        fullName: "Hacked",
        street: "Hacked",
        city: "Hacked",
        postalCode: "0000",
        country: "XX",
      }),
    );
    expect(updateOther.ok).toBe(false);

    const deleteOther = await fetch(`${baseUrl}/api/addresses/${firstAddrId}`, authed(user2Token, "DELETE"));
    expect(deleteOther.ok).toBe(false);

    // User 1's address was untouched
    const stillThere = await prisma.address.findUnique({ where: { id: firstAddrId } });
    expect(stillThere?.fullName).toBe("Ana Silva Updated");
  });

  it("deletes own address", async () => {
    const delRes = await fetch(`${baseUrl}/api/addresses/${secondAddrId}`, authed(user1Token, "DELETE"));
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ success: true });

    const list: any = await (await fetch(`${baseUrl}/api/addresses`, authed(user1Token, "GET"))).json();
    expect(list.map((a: { id: any; }) => a.id)).toEqual([firstAddrId]);
  });
});
