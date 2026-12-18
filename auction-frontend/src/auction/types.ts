import type { ProfileUser } from '../profile/api';

//Represents a bid made by a user in the auction.
export interface Bid {
  bidder: string;
  amount: number;
  timestamp: number;
  country?: string;
}

//Current status and ddetails of the live action.
export interface AuctionState {
  itemName: string;
  currentBid: number;
  highestBidder: string | null;
  endTime: number;
  isActive: boolean;
  bidCount?: number;
  bids?: Bid[];
  /** scheduled, active, completed or cancelled (sent by the server). */
  status?: AuctionStatus;
  /** When a scheduled auction opens (ms). */
  startTime?: number | null;
}

/** Where an auction is in its life. Only an active auction accepts bids. */
export type AuctionStatus = 'scheduled' | 'active' | 'completed' | 'cancelled';

//Result data shown when the auction finishes.
export interface WinnerData {
  winner: string | null;
  winningBid: number;
}

//Player profile shown on the player card.
export interface PlayerInfo {
  name: string;
  nickname: string;
  age: number;
  position: string;
  number: number;
  size: string;
  nationality: string;
  placeOfBirth: string;
  preferredFoot: string;
}

//Charitable cause supported by an auction.
export interface Cause {
  name: string;
  description: string;
  logo: string | null;
  country?: string;
  donationPercentage?: number | null;
}

//Item data shown on the auction page (tags, subtitle, images, player, team and causes).
export interface AuctionItem {
  subtitle: string;
  tags: string[];
  images: string[];
  player: PlayerInfo | null;
  club: { name: string; logoUrl: string | null };
  causes: Cause[];
}

//Account actions and data shown in the navigation bar and on the profile page.
export interface AccountNav {
  isLoggedIn: boolean;
  email: string;
  username: string;
  country: string;
  token: string;
  role?: string;
  /** Approval status of the logged-in club (pending, approved or rejected). */
  clubStatus?: string;
  onProfileSaved: (user: ProfileUser) => void;
  onSignUpClick: () => void;
  onLoginClick: () => void;
  onLogout: () => void;
}