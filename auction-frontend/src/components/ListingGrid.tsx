import type { ListingSummary } from '@/catalogue/types';
import { useNow } from '@/catalogue/useNow';
import { ListingCard } from './ListingCard.tsx';

/**
 * ListingGrid Component
 *
 * Responsive grid of listing cards, with an empty state when there are no results.
 */

interface ListingGridProps {
  listings: ListingSummary[];
}

export function ListingGrid({ listings }: ListingGridProps) {
  const now = useNow();

  if (listings.length === 0) {
    return <p className="text-base font-medium text-slate">No items found.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {listings.map((listing) => (
        <ListingCard key={listing.id} listing={listing} now={now} />
      ))}
    </div>
  );
}