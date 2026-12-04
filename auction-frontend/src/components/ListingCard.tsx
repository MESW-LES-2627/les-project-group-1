import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatEuroSuffix, formatTimeLeft, formatTimeUntilStart } from '@/auction/utils';
import { AuctionStatusBadge } from '@/components/AuctionStatusBadge';
import type { ListingSummary } from '@/catalogue/types';

const styles = {
  card: 'group overflow-hidden rounded-xl border border-line bg-card shadow-sm transition-shadow hover:shadow-md',
  media: 'relative block aspect-[4/5] bg-auction-bg p-4',
  tags: 'absolute top-3 left-3 z-10 flex flex-wrap gap-1.5',
  tag: 'h-auto rounded-full border-0 px-2 py-0.5 text-xs font-bold text-white italic',
  image: 'h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]',
  body: 'flex flex-col gap-0.5 p-4',
  title: 'm-0 text-base leading-snug font-bold tracking-tight',
  titleLink: 'text-ink-strong no-underline hover:underline',
  meta: 'text-sm font-medium text-slate no-underline hover:underline',
  priceRow: 'mt-3 flex items-end justify-between gap-3',
  price: 'text-xl leading-none font-extrabold tracking-tight',
  bid: 'flex flex-col text-right text-xs font-semibold',
};

/**
 * ListingCard Component
 *
 * Card shown in the catalogue grid: tags, image, name, club, competition, match and
 * season, current bid and time left. Links to the item page and to the club page.
 */

interface ListingCardProps {
  listing: ListingSummary;
  now: number;
}

export function ListingCard({ listing, now }: ListingCardProps) {
  const competition = [listing.competition, listing.season].filter(Boolean).join(' ');
  const hasAuction = listing.currentBid !== null && listing.auctionEndsAt !== null;
  const msLeft = listing.auctionEndsAt ? new Date(listing.auctionEndsAt).getTime() - now : 0;
  const msToStart = listing.auctionStartsAt ? new Date(listing.auctionStartsAt).getTime() - now : 0;
  // The server sends the status; the clock moves it on between page loads (scheduled -> live -> ended)
  const status =
    listing.auctionStatus === 'cancelled'
      ? 'cancelled'
      : msLeft <= 0
        ? 'completed'
        : listing.auctionStatus === 'scheduled' && msToStart > 0
          ? 'scheduled'
          : listing.auctionStatus === 'completed'
            ? 'completed'
            : 'active';

  return (
    <article className={styles.card}>
      <Link to={`/auction/${listing.id}`} className={styles.media}>
        <div className={styles.tags}>
          {listing.tags.map((tag) => (
            <Badge key={tag} variant="outline" className={cn(styles.tag, tag.toLowerCase() === 'worn' ? 'bg-teal' : 'bg-magenta')}>
              {tag}
            </Badge>
          ))}
        </div>
        <img className={styles.image} src={listing.images[0]} alt={listing.title} />
      </Link>

      <div className={styles.body}>
        <h2 className={styles.title}>
          <Link to={`/auction/${listing.id}`} className={styles.titleLink}>
            {listing.title}
          </Link>
        </h2>
        <Link to={`/club/${listing.club.slug}`} className={styles.meta}>
          {listing.club.name}
        </Link>
        <p className={cn(styles.meta, 'm-0')}>{competition}</p>
        {listing.match && <p className={cn(styles.meta, 'm-0')}>{listing.match}</p>}

        {hasAuction && (
          <>
            <AuctionStatusBadge status={status} className="mt-2" />
            <div className={styles.priceRow}>
              <span className={styles.price}>{formatEuroSuffix(listing.currentBid!)}</span>
              <div className={styles.bid}>
                <span className="text-slate">{status === 'scheduled' ? 'starting bid' : 'current bid'}</span>
                {status === 'scheduled' && <span className="text-orange">{formatTimeUntilStart(msToStart)}</span>}
                {status === 'cancelled' && <span className="text-danger">Cancelled</span>}
                {(status === 'active' || status === 'completed') && (
                  <span className="text-live">{formatTimeLeft(msLeft)}</span>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </article>
  );
}