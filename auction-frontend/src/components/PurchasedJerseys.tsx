import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDay, formatDonation, formatEuro, orderStatusLabel } from '../auction/utils';
import { fetchPurchases } from '../profile/api';
import type { Purchase } from '../profile/api';

interface PurchasedJerseysProps {
  token: string;
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; purchases: Purchase[] };

export function PurchasedJerseys({ token }: PurchasedJerseysProps) {
  const [state, setState] = useState<State>(
    token ? { status: 'loading' } : { status: 'ready', purchases: [] }
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetchPurchases(token)
      .then((purchases) => {
        if (active) setState({ status: 'ready', purchases });
      })
      .catch(() => {
        if (active) setState({ status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [token]);

  const purchases = state.status === 'ready' ? state.purchases : [];

  return (
    <section className="mt-12 border-t-4 border-ink-line pt-8">
      <div className="flex items-center gap-4">
        <h2 className="text-2xl font-black text-ink-strong uppercase">My purchases</h2>
        <span
          aria-label="Jerseys bought"
          className="flex size-12 items-center justify-center rounded-full bg-primary text-xl font-black text-primary-foreground"
        >
          {purchases.length}
        </span>
      </div>

      {state.status === 'loading' && <p className="mt-6 text-ink-soft">Loading your jerseys…</p>}
      {state.status === 'error' && <p className="mt-6 text-red-700">Could not load your jerseys.</p>}
      {state.status === 'ready' && purchases.length === 0 && (
        <p className="mt-6 text-lg text-ink-soft">You haven't bought any jerseys yet.</p>
      )}
      {purchases.length > 0 && (
        <ul className="mt-6 grid grid-cols-3 gap-6 max-tablet:grid-cols-2 max-mobile:grid-cols-1">
          {purchases.map((purchase) => (
            <li
              key={purchase.id}
              className="flex flex-col justify-between rounded-[22px] border-2 border-ink-strong p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    title={purchase.clubName ?? undefined}
                    className="min-w-0 truncate text-xs font-bold tracking-wide text-ink-soft uppercase"
                  >
                    {purchase.clubName}
                  </span>
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-green-100 px-3 py-1 text-xs font-black text-green-800 uppercase">
                    {orderStatusLabel(purchase.status)}
                  </span>
                </div>

                {purchase.image && (
                  <img
                    src={purchase.image}
                    alt={purchase.itemName}
                    className="mt-3 h-36 w-full rounded-xl object-contain bg-surface p-2"
                  />
                )}

                <p className="mt-3 text-xl font-black text-ink-strong uppercase">{purchase.itemName}</p>
                <p className="mt-2 text-lg font-semibold">{formatEuro(purchase.amount)}</p>
                {purchase.donation && (
                  <p className="text-sm font-bold text-ink-strong">{formatDonation(purchase.donation)}</p>
                )}
                {purchase.paidAt && <p className="text-sm text-ink-soft">Paid on {formatDay(purchase.paidAt)}</p>}
              </div>

              {/* Opens the order details, with the certificate of authenticity. */}
              <Link
                to={`/purchases/${purchase.id}`}
                className="mt-5 inline-block rounded-2xl border-2 border-ink-strong px-4 py-2.5 text-center text-sm font-black text-ink-strong uppercase transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                View details
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}