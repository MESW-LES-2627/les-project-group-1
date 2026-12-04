import { API_URL } from '../lib/api';
import { ApiError, type Donation } from '../profile/api';

export type ShippingDetails = {
  fullName: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};

export type WonItem = {
  id: number;
  itemName: string;
  amount: number;
  status: 'pending_payment' | 'paid' | 'cancelled';
  endedAt: string;
  /** When the 48-hour payment window closes, or null for older orders without a deadline. */
  paymentDeadline: string | null;
  paidAt: string | null;
  listingId: number | null;
  shipping: (Omit<ShippingDetails, 'state'> & { state: string | null }) | null;
  donation?: Donation | null;
};

export type SavedAddress = ShippingDetails & {
  id: number;
  isDefault: boolean;
};

async function request(path: string, token: string, init?: RequestInit) {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error ?? 'unknown');
  return data;
}

export async function fetchWonItems(token: string): Promise<WonItem[]> {
  const data = await request('/api/users/me/won-items', token);
  return Array.isArray(data.wonItems) ? (data.wonItems as WonItem[]) : [];
}

export async function fetchCheckoutItem(token: string, id: number): Promise<WonItem> {
  const data = await request(`/api/checkout/${id}`, token);
  return data.item as WonItem;
}

export async function fetchSavedAddresses(token: string): Promise<SavedAddress[]> {
  const data = await request('/api/addresses', token);
  return Array.isArray(data) ? (data as SavedAddress[]).map((a) => ({ ...a, state: a.state ?? '' })) : [];
}

/** Saves the shipping details and returns the Stripe Checkout URL to go to. */
export async function startCheckout(
  token: string,
  id: number,
  shipping: ShippingDetails,
  saveAddress: boolean,
): Promise<string> {
  const data = await request(`/api/checkout/${id}`, token, {
    method: 'POST',
    body: JSON.stringify({ ...shipping, saveAddress }),
  });
  return data.url as string;
}
