import type { ListingSummary } from '../catalogue/types';

// Verified charitable organization returned by GET /api/charities.
export interface Charity {
  id: number;
  name: string;
  description: string;
  logoUrl: string | null;
  country: string;
  verified: boolean;
  auctionCount: number;
  raised: number;
}

// One charity with the verified auctions that support it, returned by GET /api/charities/:id.
export interface CharityDetail extends Charity {
  listings: ListingSummary[];
}
