import { API_URL } from '../lib/api';

export type ProfileUser = {
  username: string;
  email: string;
  country: string;
};

export type MyProfile = ProfileUser & {
  avatar: string | null;
};

export type ProfileInput = {
  username: string;
  country: string;
  email: string;
};

// What a completed sale gives to charity (the configured percentage of the final price).
export type Donation = {
  amount: number;
  percentage: number;
  charityName: string;
  charityLogoUrl: string | null;
};

export type Purchase = {
  id: number;
  itemName: string;
  amount: number;
  status: 'pending_payment' | 'paid';
  endedAt: string;
  paidAt: string | null;
  listingId: number | null;
  image: string | null;
  clubName: string | null;
  donation: Donation | null;
};

// One order of the purchase history, with shipping details and the certificate of authenticity.
export type PurchaseDetail = Purchase & {
  season: string | null;
  competition: string | null;
  shipping: {
    fullName: string;
    street: string;
    city: string;
    state: string | null;
    postalCode: string;
    country: string;
  } | null;
  authenticity: {
    authenticityNotes: string | null;
    evidenceImages: string[];
    certificateCode: string | null;
    verifiedAt: string | null;
  } | null;
};

export type ActiveBid = {
  listingId: number;
  title: string;
  clubName: string;
  image: string | null;
  currentHighestBid: number;
  userHighestBid: number;
  isHighestBidder: boolean;
  auctionEndsAt: string;
};

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function request(path: string, token: string, init?: RequestInit) {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error ?? 'unknown');
  return data;
}

export async function saveProfile(token: string, input: ProfileInput): Promise<ProfileUser> {
  const data = await request('/api/users/me', token, { method: 'PUT', body: JSON.stringify(input) });
  return data.user as ProfileUser;
}

export async function fetchPurchases(token: string): Promise<Purchase[]> {
  const data = await request('/api/users/me/purchases', token);
  return data.purchases as Purchase[];
}

export async function fetchPurchase(token: string, id: number): Promise<PurchaseDetail> {
  const data = await request(`/api/users/me/purchases/${id}`, token);
  return data.purchase as PurchaseDetail;
}

export async function fetchMe(token: string): Promise<MyProfile> {
  const data = await request('/api/users/me', token);
  return { ...data.user, avatar: data.user?.avatar ?? null } as MyProfile;
}

export async function saveAvatar(token: string, image: string): Promise<void> {
  await request('/api/users/me/avatar', token, { method: 'PUT', body: JSON.stringify({ image }) });
}

export async function removeAvatar(token: string): Promise<void> {
  await request('/api/users/me/avatar', token, { method: 'DELETE' });
}

export async function fetchActiveBids(token: string): Promise<ActiveBid[]> {
  const data = await request('/api/users/me/active-bids', token);
  return Array.isArray(data.activeBids) ? (data.activeBids as ActiveBid[]) : [];
}