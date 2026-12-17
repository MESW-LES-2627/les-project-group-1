import { describe, it, expect } from "bun:test";
import {
  auctionDatesInOrder,
  missingForSubmission,
  normalizeFormBody,
  parseStringList,
  validateListingInput,
} from "../src/utils/listingValidation";

const futureIso = (hoursFromNow: number) => new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();

describe("validateListingInput (create mode)", () => {
  it("accepts a minimal valid listing and trims text fields", () => {
    const res = validateListingInput(
      {
        categoryId: 1,
        title: "  Match Worn Jersey  ",
        description: "  Authentic match-worn jersey from the cup final.  ",
      },
      "create",
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.categoryId).toBe(1);
      expect(res.value.title).toBe("Match Worn Jersey");
      expect(res.value.description).toBe("Authentic match-worn jersey from the cup final.");
    }
  });

  it("accepts all optional fields and normalizes them", () => {
    const startsAt = futureIso(2);
    const endsAt = futureIso(26);
    const res = validateListingInput(
      {
        categoryId: 2,
        title: "Signed Boots",
        description: "Worn and signed in the league derby.",
        playerName: "  Diogo Costa  ",
        season: " 2024/25 ",
        competition: " Liga Portugal ",
        match: " FC Porto vs Sporting ",
        authenticityNotes: " Signed in the tunnel after full-time. ",
        playerDetails: { number: 99, position: "GK" },
        tags: ["  signed ", "match-worn", "signed"],
        startingPrice: 150.556,
        auctionStartsAt: startsAt,
        auctionEndsAt: endsAt,
        charitableOrganizationId: 5,
        donationPercentage: 25,
        status: "pending_verification",
      },
      "create",
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.playerName).toBe("Diogo Costa");
      expect(res.value.season).toBe("2024/25");
      expect(res.value.tags).toEqual(["signed", "match-worn"]);
      expect(res.value.startingPrice).toBe(150.56);
      expect(res.value.auctionStartsAt).toBeInstanceOf(Date);
      expect(res.value.auctionEndsAt).toBeInstanceOf(Date);
      expect(res.value.charitableOrganizationId).toBe(5);
      expect(res.value.donationPercentage).toBe(25);
      expect(res.value.status).toBe("pending_verification");
    }
  });

  it("rejects non-object bodies", () => {
    for (const bad of [null, "text", 42, []]) {
      expect(validateListingInput(bad, "create")).toEqual({ ok: false, error: "invalid_body" });
    }
  });

  it("validates categoryId, title, and description", () => {
    expect(validateListingInput({ title: "Jersey", description: "Long enough description" }, "create")).toEqual({
      ok: false,
      error: "invalid_category",
    });
    expect(
      validateListingInput({ categoryId: 0, title: "Jersey", description: "Long enough description" }, "create"),
    ).toEqual({ ok: false, error: "invalid_category" });
    expect(
      validateListingInput({ categoryId: 1.5, title: "Jersey", description: "Long enough description" }, "create"),
    ).toEqual({ ok: false, error: "invalid_category" });

    expect(
      validateListingInput({ categoryId: 1, title: "ab", description: "Long enough description" }, "create"),
    ).toEqual({ ok: false, error: "invalid_title" });
    expect(
      validateListingInput({ categoryId: 1, title: "a".repeat(121), description: "Long enough description" }, "create"),
    ).toEqual({ ok: false, error: "invalid_title" });

    expect(validateListingInput({ categoryId: 1, title: "Valid Title", description: "short" }, "create")).toEqual({
      ok: false,
      error: "invalid_description",
    });
    expect(
      validateListingInput({ categoryId: 1, title: "Valid Title", description: "a".repeat(2001) }, "create"),
    ).toEqual({ ok: false, error: "invalid_description" });
  });

  it("validates optional text fields, playerDetails, and tags", () => {
    const base = { categoryId: 1, title: "Valid Title", description: "Valid description here." };

    expect(validateListingInput({ ...base, playerName: 123 }, "create")).toEqual({
      ok: false,
      error: "invalid_player_name",
    });
    expect(validateListingInput({ ...base, season: "x".repeat(21) }, "create")).toEqual({
      ok: false,
      error: "invalid_season",
    });
    expect(validateListingInput({ ...base, competition: "x".repeat(101) }, "create")).toEqual({
      ok: false,
      error: "invalid_competition",
    });
    expect(validateListingInput({ ...base, match: "x".repeat(101) }, "create")).toEqual({
      ok: false,
      error: "invalid_match",
    });
    expect(validateListingInput({ ...base, authenticityNotes: "x".repeat(1001) }, "create")).toEqual({
      ok: false,
      error: "invalid_authenticity_notes",
    });

    expect(validateListingInput({ ...base, playerDetails: [] }, "create")).toEqual({
      ok: false,
      error: "invalid_player_details",
    });
    expect(validateListingInput({ ...base, playerDetails: { ok: true } }, "create")).toEqual({
      ok: false,
      error: "invalid_player_details",
    });
    expect(validateListingInput({ ...base, playerDetails: { "": "val" } }, "create")).toEqual({
      ok: false,
      error: "invalid_player_details",
    });

    expect(validateListingInput({ ...base, tags: "not-array" }, "create")).toEqual({
      ok: false,
      error: "invalid_tags",
    });
    expect(
      validateListingInput({ ...base, tags: Array.from({ length: 11 }, (_, i) => `tag-${i}`) }, "create"),
    ).toEqual({ ok: false, error: "invalid_tags" });
    expect(validateListingInput({ ...base, tags: ["   "] }, "create")).toEqual({
      ok: false,
      error: "invalid_tags",
    });
  });

  it("validates startingPrice, dates, charity, donationPercentage, and status", () => {
    const base = { categoryId: 1, title: "Valid Title", description: "Valid description here." };

    expect(validateListingInput({ ...base, startingPrice: 0 }, "create")).toEqual({
      ok: false,
      error: "invalid_starting_price",
    });
    expect(validateListingInput({ ...base, startingPrice: 1_000_001 }, "create")).toEqual({
      ok: false,
      error: "invalid_starting_price",
    });

    expect(validateListingInput({ ...base, auctionStartsAt: futureIso(-1) }, "create")).toEqual({
      ok: false,
      error: "invalid_auction_starts_at",
    });
    expect(validateListingInput({ ...base, auctionEndsAt: "not-a-date" }, "create")).toEqual({
      ok: false,
      error: "invalid_auction_ends_at",
    });
    expect(
      validateListingInput({ ...base, auctionStartsAt: futureIso(10), auctionEndsAt: futureIso(5) }, "create"),
    ).toEqual({ ok: false, error: "auction_starts_after_end" });

    expect(validateListingInput({ ...base, charitableOrganizationId: -1 }, "create")).toEqual({
      ok: false,
      error: "invalid_charitable_organization",
    });
    expect(validateListingInput({ ...base, donationPercentage: 101 }, "create")).toEqual({
      ok: false,
      error: "invalid_donation_percentage",
    });
    expect(validateListingInput({ ...base, donationPercentage: 12.5 }, "create")).toEqual({
      ok: false,
      error: "invalid_donation_percentage",
    });
    expect(validateListingInput({ ...base, status: "verified" }, "create")).toEqual({
      ok: false,
      error: "invalid_status",
    });
  });
});

describe("validateListingInput (update mode)", () => {
  it("rejects an empty update payload", () => {
    expect(validateListingInput({}, "update")).toEqual({ ok: false, error: "no_fields" });
  });

  it("allows clearing nullable fields with null or empty strings", () => {
    const res = validateListingInput(
      {
        playerName: "   ",
        playerDetails: null,
        startingPrice: null,
        auctionStartsAt: null,
        auctionEndsAt: null,
        charitableOrganizationId: null,
        donationPercentage: null,
      },
      "update",
    );

    expect(res).toEqual({
      ok: true,
      value: {
        playerName: null,
        playerDetails: null,
        startingPrice: null,
        auctionStartsAt: null,
        auctionEndsAt: null,
        charitableOrganizationId: null,
        donationPercentage: null,
      },
    });
  });
});

describe("auctionDatesInOrder & missingForSubmission", () => {
  it("checks date ordering", () => {
    const t1 = new Date(Date.now() + 1000);
    const t2 = new Date(Date.now() + 2000);
    expect(auctionDatesInOrder(null, t1)).toBe(true);
    expect(auctionDatesInOrder(t1, null)).toBe(true);
    expect(auctionDatesInOrder(t1, t2)).toBe(true);
    expect(auctionDatesInOrder(t2, t1)).toBe(false);
    expect(auctionDatesInOrder(t1, t1)).toBe(false);
  });

  it("reports missing fields for submission", () => {
    expect(missingForSubmission({})).toEqual(["startingPrice", "auctionEndsAt", "images"]);
    expect(
      missingForSubmission({
        startingPrice: 10,
        auctionEndsAt: new Date(Date.now() - 1000),
        imageCount: 0,
      }),
    ).toEqual(["auctionEndsAt", "images"]);
    expect(
      missingForSubmission({
        startingPrice: 10,
        auctionEndsAt: new Date(Date.now() + 60_000),
        imageCount: 1,
      }),
    ).toEqual([]);
  });
});

describe("parseStringList & normalizeFormBody", () => {
  it("parses arrays, JSON strings, comma-separated values, and empty inputs", () => {
    expect(parseStringList(undefined)).toEqual([]);
    expect(parseStringList(null)).toEqual([]);
    expect(parseStringList("")).toEqual([]);
    expect(parseStringList("a, b , ,c")).toEqual(["a", "b", "c"]);
    expect(parseStringList('["one", " two "]')).toEqual(["one", "two"]);
    expect(parseStringList([" x ", "", "y"])).toEqual(["x", "y"]);
    expect(parseStringList("[bad json")).toBeNull();
    expect(parseStringList(123)).toBeNull();
    expect(parseStringList([123])).toBeNull();
  });

  it("normalizes multipart string fields for listing validation", () => {
    const normalized = normalizeFormBody({
      categoryId: "3",
      startingPrice: " 99.5 ",
      charitableOrganizationId: "",
      donationPercentage: "15",
      auctionStartsAt: "",
      auctionEndsAt: "2030-01-01T00:00:00.000Z",
      playerDetails: '{"number": 7, "foot": "left"}',
      tags: '["signed", "match-worn"]',
    });

    expect(normalized.categoryId).toBe(3);
    expect(normalized.startingPrice).toBe(99.5);
    expect(normalized.charitableOrganizationId).toBeNull();
    expect(normalized.donationPercentage).toBe(15);
    expect(normalized.auctionStartsAt).toBeNull();
    expect(normalized.auctionEndsAt).toBe("2030-01-01T00:00:00.000Z");
    expect(normalized.playerDetails).toEqual({ number: 7, foot: "left" });
    expect(normalized.tags).toEqual(["signed", "match-worn"]);
  });

  it("turns empty playerDetails string into null and leaves invalid JSON as string", () => {
    expect(normalizeFormBody({ playerDetails: "  " }).playerDetails).toBeNull();
    expect(normalizeFormBody({ playerDetails: "{broken" }).playerDetails).toBe("{broken");
  });
});
