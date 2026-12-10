import { Link, useParams } from 'react-router-dom';
import AuctionApp from '../auction/AuctionApp';
import type { AccountNav } from '../auction/types';
import { formatEuro } from '../auction/utils';
import { useApi } from '../catalogue/api';
import { ListingGrid } from '../components/ListingGrid';
import { Navbar } from '../components/Navbar';
import type { CharityDetail } from './data';

/**
 * CharityPage
 *
 * Public charity page (/charities/:id), opened from a card on the charities page.
 * Shows the charity, how much it has raised from paid sales and every verified auction that supports it (scheduled, running and ended),
 * with the same cards as the catalogue, like a filter of the catalogue by cause.
 */

const styles = {  
  back: 'inline-block rounded-2xl border-2 border-ink-strong px-4 py-2.5 text-center text-sm font-black text-ink-strong uppercase transition-colors hover:bg-primary hover:text-primary-foreground',
  main: 'mx-auto w-[calc(100%_-_112px)] max-w-[1888px] py-[60px] pb-[70px] max-tablet:w-[calc(100%_-_64px)] max-mobile:w-[calc(100%_-_36px)] max-mobile:py-6',
  header: 'mt-6 mb-9 flex items-center gap-7 max-mobile:flex-col max-mobile:items-start max-mobile:gap-4',
  logo: 'flex size-[clamp(96px,10vw,144px)] shrink-0 items-center justify-center',
  logoImage: 'h-full w-full object-contain',
  logoFallback: 'text-[clamp(1.5rem,2vw,2.1rem)] leading-none font-extrabold tracking-[-0.04em] text-ink-strong',
  title: 'm-0 text-[clamp(2rem,3.2vw,3.4rem)] leading-none font-extrabold tracking-[-0.055em] text-ink-strong uppercase',
  description: 'mt-3 max-w-[760px] text-[clamp(1rem,1.15vw,1.3rem)] font-medium text-slate',
  raised: 'mt-3 text-lg font-extrabold text-ink-strong',
  section: 'mb-5 text-[clamp(1.5rem,2vw,2.2rem)] font-extrabold tracking-[-0.04em]',
  empty: 'text-lg font-medium text-slate',
};

export function CharityView({ account }: { account: AccountNav }) {
  const { id } = useParams();
  const { data: charity, loading, error } = useApi<CharityDetail>(`/api/charities/${id}`);

  return (
    <>
      <Navbar {...account} />
      <main className={styles.main}>
        <Link className={styles.back} to="/charities">Back to charities</Link>

        {loading && <p className="mt-6 font-medium text-slate">Loading…</p>}
        {(error || (!loading && !charity)) && (
          <p role="alert" className="mt-6 font-bold text-danger">{error || 'Charity not found'}</p>
        )}

        {charity && (
          <>
            <div className={styles.header}>
              <div className={styles.logo}>
                {charity.logoUrl ? (
                  <img className={styles.logoImage} src={charity.logoUrl} alt={`${charity.name} logo`} />
                ) : (
                  <span className={styles.logoFallback} aria-hidden="true">
                    {charity.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <h1 className={styles.title}>{charity.name}</h1>
                <p className={styles.description}>{charity.description}</p>
                <p className={styles.raised}>{formatEuro(charity.raised)} raised for this charity so far</p>
              </div>
            </div>

            <h2 className={styles.section}>Auctions supporting this cause</h2>
            {charity.listings.length === 0 ? (
              <p className={styles.empty}>No auctions support this charity yet. Check back soon.</p>
            ) : (
              <ListingGrid listings={charity.listings} />
            )}
          </>
        )}
      </main>
    </>
  );
}

export function CharityPage() {
  // Rendered inside AuctionApp so the login and register screens work on this page too.
  return <AuctionApp renderPage={(account) => <CharityView account={account} />} />;
}