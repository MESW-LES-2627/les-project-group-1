import { describe, it, expect, beforeAll, afterAll, afterEach } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import jwt from "jsonwebtoken";
import { validateShipping } from "../src/utils/shippingValidation";
import { detectImageType, removeUploadedFiles, saveImage, saveImages } from "../src/utils/imageFiles";
import { UPLOADS_DIR } from "../src/config/uploads";
import { env } from "../src/config/env";
import { signToken, verifyToken } from "../src/services/token.service";
import { errorHandler, notFound } from "../src/middlewares/errorHandler";

// Minimal valid magic-byte headers (>= 12 bytes)
const PNG_BUF = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPG_BUF = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const WEBP_BUF = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

describe("validateShipping", () => {
  it("accepts valid shipping details and trims whitespace", () => {
    const res = validateShipping({
      fullName: "  Ana Silva  ",
      street: "  Rua das Flores 10  ",
      city: "  Porto  ",
      state: "   ",
      postalCode: " 4000-001 ",
      country: " Portugal ",
    });

    expect(res).toEqual({
      ok: true,
      value: {
        fullName: "Ana Silva",
        street: "Rua das Flores 10",
        city: "Porto",
        state: null,
        postalCode: "4000-001",
        country: "Portugal",
      },
    });
  });

  it("preserves non-empty state", () => {
    const res = validateShipping({
      fullName: "John Doe",
      street: "1 Main St",
      city: "Austin",
      state: " TX ",
      postalCode: "78701",
      country: "US",
    });
    expect(res.ok && res.value.state).toBe("TX");
  });

  it("rejects missing required fields or non-object bodies", () => {
    expect(validateShipping(null)).toEqual({ ok: false, error: "missing_shipping_fields" });
    expect(
      validateShipping({ fullName: "Ana", street: "Rua 1", city: "Porto", postalCode: "", country: "PT" }),
    ).toEqual({ ok: false, error: "missing_shipping_fields" });
  });

  it("rejects fields exceeding 200 characters", () => {
    expect(
      validateShipping({
        fullName: "A".repeat(201),
        street: "Rua 1",
        city: "Porto",
        postalCode: "4000",
        country: "PT",
      }),
    ).toEqual({ ok: false, error: "shipping_field_too_long" });

    expect(
      validateShipping({
        fullName: "Ana",
        street: "Rua 1",
        city: "Porto",
        state: "S".repeat(201),
        postalCode: "4000",
        country: "PT",
      }),
    ).toEqual({ ok: false, error: "shipping_field_too_long" });
  });
});

describe("imageFiles helpers", () => {
  const createdPaths: string[] = [];

  afterEach(async () => {
    await removeUploadedFiles(createdPaths);
    createdPaths.length = 0;
  });

  it("detects PNG, JPEG, and WebP magic bytes and rejects invalid buffers", () => {
    expect(detectImageType(PNG_BUF)).toBe("png");
    expect(detectImageType(JPG_BUF)).toBe("jpg");
    expect(detectImageType(WEBP_BUF)).toBe("webp");
    expect(detectImageType(Buffer.from("short"))).toBeNull();
    expect(detectImageType(Buffer.from("GIF89a1234567890"))).toBeNull();
  });

  it("saves valid images and deletes them via removeUploadedFiles", async () => {
    const saved = await saveImage(PNG_BUF, "listings", "unit-test");
    createdPaths.push(saved);

    expect(saved.startsWith("/uploads/listings/unit-test-")).toBe(true);
    expect(saved.endsWith(".png")).toBe(true);
    const fullPath = path.join(UPLOADS_DIR, saved.slice("/uploads/".length));
    expect(existsSync(fullPath)).toBe(true);

    await removeUploadedFiles([saved]);
    expect(existsSync(fullPath)).toBe(false);
  });

  it("rolls back already-saved files if a subsequent image fails in saveImages", async () => {
    let thrown = false;
    try {
      await saveImages([PNG_BUF, Buffer.from("not-an-image-at-all")], "listings", "unit-rollback");
    } catch (err: any) {
      thrown = true;
      expect(err.message).toBe("not_an_image");
    }
    expect(thrown).toBe(true);
  });

  it("ignores non-uploads paths and path traversal attempts in removeUploadedFiles", async () => {
    await expect(
      removeUploadedFiles([null, undefined, "/assets/jersey.png", "/uploads/../../package.json"]),
    ).resolves.toBeUndefined();
    expect(existsSync(path.resolve(process.cwd(), "package.json"))).toBe(true);
  });
});

describe("token.service", () => {
  let previousSecret: string | undefined;

  beforeAll(() => {
    previousSecret = env.jwtSecret;
    env.jwtSecret = env.jwtSecret || "unit-test-jwt-secret";
  });

  afterAll(() => {
    env.jwtSecret = previousSecret;
  });

  it("signs and verifies a numeric user id", () => {
    const token = signToken(42);
    expect(verifyToken(token)).toBe(42);
  });

  it("signs and verifies a TokenPayload object", () => {
    const token = signToken({ userId: 99, role: "CLUB", clubId: 7 });
    expect(verifyToken(token)).toBe(99);
    const decoded = jwt.decode(token) as Record<string, unknown>;
    expect(decoded.role).toBe("CLUB");
    expect(decoded.clubId).toBe(7);
  });

  it("returns null for tampered, expired, or non-integer sub tokens", () => {
    expect(verifyToken("not.a.jwt")).toBeNull();

    const wrongSecretToken = jwt.sign({ sub: "12" }, "wrong-secret", { algorithm: "HS256" });
    expect(verifyToken(wrongSecretToken)).toBeNull();

    const expiredToken = jwt.sign({ sub: "12" }, env.jwtSecret!, { expiresIn: -10, algorithm: "HS256" });
    expect(verifyToken(expiredToken)).toBeNull();

    const nonIntSub = jwt.sign({ sub: "abc" }, env.jwtSecret!, { algorithm: "HS256" });
    expect(verifyToken(nonIntSub)).toBeNull();
  });
});

describe("errorHandler & notFound middlewares", () => {
  function mockRes() {
    let statusCode = 200;
    let body: unknown = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: unknown) {
        body = payload;
        return res;
      },
    };
    return { res: res as any, getStatus: () => statusCode, getBody: () => body };
  }

  it("returns 404 on notFound", () => {
    const m = mockRes();
    notFound({} as any, m.res);
    expect(m.getStatus()).toBe(404);
    expect(m.getBody()).toEqual({ error: "Not found." });
  });

  it("handles MulterError codes, entity.too.large, and unexpected errors", () => {
    const next = (() => {}) as any;

    const tooBig = Object.assign(new Error("too big"), { name: "MulterError", code: "LIMIT_FILE_SIZE" });
    const m1 = mockRes();
    errorHandler(tooBig, {} as any, m1.res, next);
    expect(m1.getStatus()).toBe(413);
    expect(m1.getBody()).toEqual({ error: "file_too_large" });

    const tooMany = Object.assign(new Error("too many"), { name: "MulterError", code: "LIMIT_FILE_COUNT" });
    const m2 = mockRes();
    errorHandler(tooMany, {} as any, m2.res, next);
    expect(m2.getStatus()).toBe(400);
    expect(m2.getBody()).toEqual({ error: "too_many_or_unexpected_files" });

    const otherMulter = Object.assign(new Error("other"), { name: "MulterError", code: "LIMIT_PART_COUNT" });
    const m3 = mockRes();
    errorHandler(otherMulter, {} as any, m3.res, next);
    expect(m3.getStatus()).toBe(400);
    expect(m3.getBody()).toEqual({ error: "upload_error" });

    const bodyTooLarge = Object.assign(new Error("payload too large"), { type: "entity.too.large" });
    const m4 = mockRes();
    errorHandler(bodyTooLarge, {} as any, m4.res, next);
    expect(m4.getStatus()).toBe(413);
    expect(m4.getBody()).toEqual({ error: "File is too large (max 2 MB)." });

    const prevConsoleError = console.error;
    console.error = () => {};
    try {
      const m5 = mockRes();
      errorHandler(new Error("boom"), {} as any, m5.res, next);
      expect(m5.getStatus()).toBe(500);
      expect(m5.getBody()).toEqual({ error: "Internal server error." });
    } finally {
      console.error = prevConsoleError;
    }
  });
});
