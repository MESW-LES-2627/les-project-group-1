import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AuctionApp from '../auction/AuctionApp';
import type { AccountNav } from '../auction/types';
import { formatDay, formatDonation, formatEuro, orderStatusLabel } from '../auction/utils';
import { AuthenticityCard } from '../components/AuthenticityCard';
import { Navbar } from '../components/Navbar';
import { Button } from '../components/ui/button';
import { ApiError, fetchPurchase, type PurchaseDetail } from './api';

/**
 * Purchase details page (/purchases/:id), opened from "My purchases" in the profile.
 *
 * Shows one order of the purchase history: item, club, final price, dates, status,
 * shipping address and the certificate of authenticity of the item.
 */

// Same outlined button as "View auction" in the active bids of the profile.
const buttonClass =
  'inline-block rounded-2xl border-2 border-ink-strong px-4 py-2.5 text-center text-sm font-black text-ink-strong uppercase transition-colors hover:bg-ink-strong hover:text-white';

function BackButton() {
  return (
    <Link className={buttonClass} to="/profile">
      Back to my purchases
    </Link>
  );
}

type State =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error' }
  | { status: 'ready'; purchase: PurchaseDetail };

export function PurchaseDetailView({ token, purchaseId }: { token: string; purchaseId: number }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    fetchPurchase(token, purchaseId)
      .then((purchase) => {
        if (active) setState({ status: 'ready', purchase });
      })
      .catch((caught) => {
        if (!active) return;
        setState({ status: caught instanceof ApiError && caught.status === 404 ? 'not_found' : 'error' });
      });
    return () => {
      active = false;
    };
  }, [token, purchaseId]);

  if (state.status !== 'ready') {
    return (
      <main className="mx-auto w-full max-w-4xl px-[clamp(18px,3vw,58px)] py-10">
        <BackButton />
        {state.status === 'loading' && <p className="mt-6 text-ink-soft">Loading your order…</p>}
        {state.status === 'not_found' && <p className="mt-6 font-bold">We couldn't find this order.</p>}
        {state.status === 'error' && <p className="mt-6 text-red-700">Could not load your order.</p>}
      </main>
    );
  }

  const { purchase } = state;
  const { shipping } = purchase;
  const subtitle = [purchase.clubName, purchase.competition, purchase.season].filter(Boolean).join(' · ');

  return (
    <main className="mx-auto w-full max-w-4xl px-[clamp(18px,3vw,58px)] py-10">
      <BackButton />

      <div className="mt-6 flex flex-wrap items-start justify-between gap-4 border-b-4 border-ink-line pb-6">
        <div>
          <h1 className="text-[clamp(1.8rem,4vw,3rem)] leading-tight font-black text-ink-strong uppercase">
            {purchase.itemName}
          </h1>
          {subtitle && <p className="mt-1 text-lg text-ink-soft">{subtitle}</p>}
        </div>
        <span className="rounded-full bg-online px-4 py-1.5 text-sm font-bold text-white uppercase">
          {orderStatusLabel(purchase.status)}
        </span>
      </div>

      <div className="mt-8 grid grid-cols-2 items-start gap-8 max-tablet:grid-cols-1">
        {purchase.image && (
          <img className="w-full rounded-[22px] object-cover" src={purchase.image} alt={purchase.itemName} />
        )}

        <section className="space-y-4 rounded-[22px] border-2 border-ink-strong p-6">
          <h2 className="text-2xl font-black text-ink-strong uppercase">Order</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            <dt className="font-bold">Final price</dt>
            <dd>{formatEuro(purchase.amount)}</dd>
            {purchase.donation && (
              <>
                <dt className="font-bold">Charitable impact</dt>
                <dd>{formatDonation(purchase.donation)}</dd>
              </>
            )}
            <dt className="font-bold">Auction ended</dt>
            <dd>{formatDay(purchase.endedAt)}</dd>
            {purchase.paidAt && (
              <>
                <dt className="font-bold">Paid on</dt>
                <dd>{formatDay(purchase.paidAt)}</dd>
              </>
            )}
            <dt className="font-bold">Order number</dt>
            <dd>#{purchase.id}</dd>
          </dl>

          {shipping && (
            <div className="border-t border-line pt-4">
              <h3 className="text-sm font-bold text-ink-strong uppercase">Shipping address</h3>
              <p className="mt-1">{shipping.fullName}</p>
              <p>{shipping.street}</p>
              <p>
                {shipping.postalCode} {shipping.city}
                {shipping.state ? `, ${shipping.state}` : ''}
              </p>
              <p>{shipping.country}</p>
            </div>
          )}

          {purchase.listingId && (
            <Link className={`${buttonClass} w-full`} to={`/auction/${purchase.listingId}`}>
              View auction
            </Link>
          )}
        </section>
      </div>

      {purchase.authenticity ? (
        <AuthenticityCard listing={purchase.authenticity} />
      ) : (
        <p className="mt-8 text-ink-soft">The certificate of authenticity is not available for this item.</p>
      )}
    </main>
  );
}

function PurchaseLayout({ account }: { account: AccountNav }) {
  const { id } = useParams();
  const purchaseId = Number(id);

  let content;
  if (!account.isLoggedIn) {
    content = (
      <div className="mx-auto mt-10 max-w-md space-y-4 p-6 text-center">
        <p>Log in to see your purchase.</p>
        <Button variant="solid" size="form" onClick={account.onLoginClick}>LOG IN</Button>
      </div>
    );
  } else if (!Number.isInteger(purchaseId) || purchaseId <= 0) {
    content = <p className="p-8 font-bold">We couldn't find this order.</p>;
  } else {
    content = <PurchaseDetailView token={account.token} purchaseId={purchaseId} />;
  }

  return (
    <>
      <Navbar {...account} />
      {content}
    </>
  );
}

export function PurchasePage() {
  return <AuctionApp renderPage={(account) => <PurchaseLayout account={account} />} />;
}