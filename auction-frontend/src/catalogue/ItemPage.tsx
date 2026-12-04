import { Link, useParams } from 'react-router-dom';
import AuctionApp from '@/auction/AuctionApp';
import { ItemContext } from '@/auction/ItemContext';
import type { AuctionItem } from '@/auction/types';
import { AuthenticityCard } from '@/components/AuthenticityCard';
import { useApi } from './api';
import type { ListingDetail } from './types';

/**
 * ItemPage
 *
 * Item detail page (/auction/:id). Renders the existing live auction page (bids,
 * countdown, winner and payment) for the auction of this item, with the listing data
 * passed through the item context. Below it, adds the item description and the
 * authenticity evidence with the digital certificate.
 */

const styles = {
  details: 'mx-auto w-full max-w-7xl px-4 pb-12 sm:px-6',
  title: 'mb-3 text-xl font-extrabold tracking-tight',
  text: 'm-0 max-w-3xl text-base leading-relaxed font-normal',
};

export function ItemPage() {
  const { id } = useParams();
  const { data: listing, loading, error } = useApi<ListingDetail>(`/api/listings/${id}`);

  if (loading) return <div className="p-8">Loading…</div>;
  if (error || !listing) {
    return (
      <main className="p-8">
        <p role="alert" className="mb-3 font-bold text-danger">{error || 'Item not found'}</p>
        <Link className="text-link underline" to="/">Back to the catalogue</Link>
      </main>
    );
  }

  const competition = [listing.competition, listing.match, listing.season].filter(Boolean).join(' · ');

  // Data of this item for the existing auction page components.
  const item: AuctionItem = {
    subtitle: [listing.club.name, competition].filter(Boolean).join(' · '),
    tags: listing.tags,
    images: listing.images,
    player: listing.player,
    club: { name: listing.club.name, logoUrl: listing.club.logoUrl },
    causes: listing.charity
      ? [
          {
            name: listing.charity.name,
            description: listing.charity.description,
            logo: listing.charity.logoUrl,
            country: listing.charity.country,
            donationPercentage: listing.donationPercentage,
          },
        ]
      : [],
  };

  return (
    <ItemContext.Provider value={item}>
      <AuctionApp auctionId={String(listing.id)}>
        <section className={styles.details}>
          <h2 className={styles.title}>About this item</h2>
          <p className={styles.text}>{listing.description}</p>
          <AuthenticityCard listing={listing} />
        </section>
      </AuctionApp>
    </ItemContext.Provider>
  );
}