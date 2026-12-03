import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatEuro } from '../auction/utils';
import { fetchWonItems, type WonItem } from '../checkout/api';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: WonItem[] };

/** Auctions the user won. Pending ones link to the checkout page. */
export function WonItems({ token }: { token: string }) {
  const [state, setState] = useState<State>(token ? { status: 'loading' } : { status: 'ready', items: [] });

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

  const items = state.status === 'ready' ? state.items : [];
  const pending = items.filter((item) => item.status !== 'paid').length;

  return (
    <section className="mt-12 border-t-4 border-ink-line pt-8">
      <div className="flex items-center gap-4">
        <h2 className="text-2xl font-black text-ink-strong uppercase">Won auctions</h2>
        <span
          aria-label="Awaiting payment"
          className="flex size-12 items-center justify-center rounded-full bg-ink-strong text-xl font-black text-white"
        >
          {pending}
        </span>
      </div>

      {state.status === 'loading' && <p className="mt-6 text-ink-soft">Loading your won auctions…</p>}
      {state.status === 'error' && <p className="mt-6 text-red-700">Could not load your won auctions.</p>}
      {state.status === 'ready' && items.length === 0 && (
        <p className="mt-6 text-lg text-ink-soft">You haven't won any auctions yet.</p>
      )}
      {items.length > 0 && (
        <ul className="mt-6 grid grid-cols-3 gap-6 max-tablet:grid-cols-2 max-mobile:grid-cols-1">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col rounded-[22px] border-2 border-ink-strong p-5">
              <p className="text-xl font-black text-ink-strong uppercase">{item.itemName}</p>
              <p className="mt-2 text-lg font-semibold">{formatEuro(item.amount)}</p>
              {item.status === 'paid' ? (
                <p className="mt-3 font-bold text-green-700">Paid</p>
              ) : (
                <Link
                  to={`/checkout/${item.id}`}
                  className="mt-4 rounded-xl border-2 border-ink-strong bg-ink-strong px-4 py-2 text-center font-bold text-white hover:bg-ink-hover"
                >
                  CHECKOUT
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
