import type { ShippingDetails } from "../models/winner.model";

type Result = { ok: true; value: ShippingDetails } | { ok: false; error: string };

const MAX_LENGTH = 200;

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/** Checks the shipping details sent from the checkout page. */
export function validateShipping(body: unknown): Result {
  const input = (body ?? {}) as Record<string, unknown>;
  const value: ShippingDetails = {
    fullName: text(input.fullName),
    street: text(input.street),
    city: text(input.city),
    state: text(input.state) || null,
    postalCode: text(input.postalCode),
    country: text(input.country),
  };

  if (!value.fullName || !value.street || !value.city || !value.postalCode || !value.country) {
    return { ok: false, error: "missing_shipping_fields" };
  }
  const all = [value.fullName, value.street, value.city, value.state ?? "", value.postalCode, value.country];
  if (all.some((field) => field.length > MAX_LENGTH)) {
    return { ok: false, error: "shipping_field_too_long" };
  }
  return { ok: true, value };
}
