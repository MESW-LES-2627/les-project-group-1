import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDuration, formatEuro } from '../auction/utils';
import { useNow } from '../catalogue/useNow';
import { fetchWonItems, type WonItem } from '../checkout/api';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: WonItem[] };

/** Won auctions still to pay, each linking to its checkout page. Paid ones are under "My jerseys". */
export function WonItems({ token }: { token: string }) {
  const [state, setState] = useState<State>(token ? { status: 'loading' } : { status: 'ready', items: [] });
  const now = useNow();

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetchWonItems(token)
      .then((items) => {
        if (active) setState({ status: 'ready', items });
      })
      .catch(() => {
        if (active) setState({ status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [token]);

  // Only unpaid sales are awaiting payment; expired ones are shown as cancelled by the deadline.
  const items = state.status === 'ready' ? state.items.filter((item) => item.status === 'pending_payment') : [];

  return (
    <section className="mt-12 border-t-4 border-ink-line pt-8">
      <div className="flex items-center gap-4">
        <h2 className="text-2xl font-black text-ink-strong uppercase">Awaiting payment</h2>
        <span
          aria-label="Awaiting payment"
          className="flex size-12 items-center justify-center rounded-full bg-primary text-xl font-black text-primary-foreground"
        >
          {items.length}
        </span>
      </div>

      {state.status === 'loading' && <p className="mt-6 text-ink-soft">Loading your won auctions…</p>}
      {state.status === 'error' && <p className="mt-6 text-red-700">Could not load your won auctions.</p>}
      {state.status === 'ready' && items.length === 0 && (
        <p className="mt-6 text-lg text-ink-soft">You have nothing to pay right now.</p>
      )}
      {items.length > 0 && (
        <ul className="mt-6 grid grid-cols-3 gap-6 max-tablet:grid-cols-2 max-mobile:grid-cols-1">
          {items.map((item) => {
            const deadline = item.paymentDeadline ? new Date(item.paymentDeadline).getTime() : null;
            const expired = deadline !== null && deadline <= now;
            return (
              <li key={item.id} className="flex flex-col rounded-[22px] border-2 border-ink-strong p-5">
                {/* The title opens the auction, so the winner knows exactly what they are paying for. */}
                {item.listingId ? (
                  <Link
                    to={`/auction/${item.listingId}`}
                    title="View auction"
                    className="text-xl font-black text-ink-strong uppercase underline-offset-4 hover:underline"
                  >
                    {item.itemName}
                  </Link>
                ) : (
                  <p className="text-xl font-black text-ink-strong uppercase">{item.itemName}</p>
                )}
                <p className="mt-2 text-lg font-semibold">{formatEuro(item.amount)}</p>
                {deadline !== null && (
                  <p
                    role="timer"
                    aria-live="polite"
                    className={expired ? 'mt-3 font-bold text-red-700' : 'mt-3 font-bold text-ink-strong'}
                  >
                    {expired ? 'Payment window expired' : `Pay within ${formatDuration(deadline - now)}`}
                  </p>
                )}
                {!expired && (
                  <Link
                    to={`/checkout/${item.id}`}
                    className="mt-4 rounded-xl border-2 border-ink-strong bg-primary px-4 py-2 text-center font-bold text-primary-foreground hover:bg-primary/90"
                  >
                    CHECKOUT
                  </Link>
                )}
                {expired && (
                  <p className="mt-2 text-sm font-semibold text-ink-soft">
                    The 48-hour payment window has passed. The item may be relisted by the club.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
