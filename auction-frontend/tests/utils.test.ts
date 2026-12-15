import { describe, expect, test } from 'bun:test';
import { byStartDate, formatTimeLeft, formatDonation, isLiveAuction, isUpcomingAuction, shortId } from '../src/auction/utils';
import type { ListingSummary } from '../src/catalogue/types';

// This test suite verifies the utility functions used in the auction frontend.

/** 
 * Tests for the countdown formatting helper
 * 
 * Verifies:
 * 1. Zero values return "Ended"
 * 2. Under a minute return seconds left
 * 3. Over a minute return minutes and seconds left
 * 4. Over 24 hours return days and hours left
 * */ 
describe('formatTimeLeft', () => {
  test('formats ended, seconds, minutes, and days', () => {
    expect(formatTimeLeft(0)).toBe('Ended');
    expect(formatTimeLeft(1_500)).toBe('1s left');
    expect(formatTimeLeft(60_000)).toBe('1 min 0s left');
    expect(formatTimeLeft(86_400_000)).toBe('1 day 0 hours left');
  });
});

/** 
 * Tests for the ID trucation helper
 * 
 * Verifies:
 * 1. Long IDs are truncated to the first six characters
 * 2. Null IDs retutn a placeholder character ('-')
 * */ 
describe('shortId', () => {
  test('shows the first six characters or a placeholder for a missing id', () => {
    expect(shortId('abcdef123456')).toBe('abcdef');
    expect(shortId(null)).toBe('—');
  });
});

/**
 * Tests for the charitable impact helper (#105)
 *
 * Verifies:
 * 1. The donated amount, charity and percentage are shown together
 * */
describe('formatDonation', () => {
  test('shows the amount, the charity and the percentage', () => {
    expect(formatDonation({ amount: 37.58, percentage: 15, charityName: 'Kick It Out' })).toBe(
      '€37,58 donated to Kick It Out (15%)'
    );
  });
});

/**
 * Tests for the live and upcoming auction filters (#158)
 *
 * Verifies:
 * 1. A scheduled auction is upcoming before its start time and live right after it
 * 2. Ended, cancelled and early-closed auctions are neither live nor upcoming
 * 3. Upcoming auctions are sorted by start date
 * */
describe('isLiveAuction and isUpcomingAuction', () => {
  const START = Date.UTC(2026, 11, 20, 18, 0);
  const DAY = 24 * 60 * 60 * 1000;
  const auction = (overrides: Partial<ListingSummary> = {}) =>
    ({
      auctionStartsAt: new Date(START).toISOString(),
      auctionEndsAt: new Date(START + DAY).toISOString(),
      auctionStatus: 'scheduled',
      ...overrides,
    }) as ListingSummary;

  test('moves from upcoming to live once the start time passes', () => {
    expect(isUpcomingAuction(auction(), START - 1000)).toBe(true);
    expect(isLiveAuction(auction(), START - 1000)).toBe(false);

    expect(isUpcomingAuction(auction(), START)).toBe(false);
    expect(isLiveAuction(auction(), START)).toBe(true);
  });

  test('is neither live nor upcoming once ended, cancelled or closed early', () => {
    expect(isLiveAuction(auction(), START + DAY)).toBe(false);
    expect(isUpcomingAuction(auction(), START + DAY)).toBe(false);
    expect(isUpcomingAuction(auction({ auctionStatus: 'cancelled' }), START - 1000)).toBe(false);
    expect(isLiveAuction(auction({ auctionStatus: 'completed' }), START + 1000)).toBe(false);
  });

  test('treats an auction without a start date as already open', () => {
    expect(isLiveAuction(auction({ auctionStartsAt: null, auctionStatus: 'active' }), START)).toBe(true);
    expect(isUpcomingAuction(auction({ auctionStartsAt: null, auctionStatus: 'active' }), START)).toBe(false);
  });

  test('sorts upcoming auctions by start date, the soonest first', () => {
    const later = auction({ id: 2, auctionStartsAt: new Date(START + DAY).toISOString() });
    const sooner = auction({ id: 1 });
    expect([later, sooner].sort(byStartDate).map((listing) => listing.id)).toEqual([1, 2]);
  });
});