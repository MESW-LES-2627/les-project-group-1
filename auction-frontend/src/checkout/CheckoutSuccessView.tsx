import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDonation, formatEuro } from '../auction/utils';
import { fetchCheckoutItem, type WonItem } from './api';

interface CheckoutSuccessViewProps {
  token: string;
  winnerId: number;
  /** Time between checks while Stripe's confirmation is on its way. */
  pollMs?: number;
  maxAttempts?: number;
}

type State =
  | { status: 'checking'; item?: WonItem }
  | { status: 'paid'; item: WonItem }
  | { status: 'pending'; item?: WonItem }
  | { status: 'error' };

/**
 * Page Stripe returns to after paying. The order becomes paid when the webhook
 * arrives, which may be a few seconds later, so it checks a few times.
 */
export function CheckoutSuccessView({ token, winnerId, pollMs = 2000, maxAttempts = 10 }: CheckoutSuccessViewProps) {
  const [state, setState] = useState<State>({ status: 'checking' });

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    const check = async () => {
      attempts += 1;
      try {
        const item = await fetchCheckoutItem(token, winnerId);
        if (!active) return;
        if (item.status === 'paid') return setState({ status: 'paid', item });
        if (attempts >= maxAttempts) return setState({ status: 'pending', item });
        setState({ status: 'checking', item });
        timer = setTimeout(check, pollMs);
      } catch {
        if (active) setState({ status: 'error' });
      }
    };
    check();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [token, winnerId, pollMs, maxAttempts]);

  return (
    <main className="mx-auto max-w-2xl p-8 max-mobile:p-5">
      <h1 className="text-3xl font-black text-ink-strong uppercase">Checkout</h1>
      {state.status === 'checking' && <p className="mt-6 text-lg text-ink-soft">Confirming your payment…</p>}
      {state.status === 'paid' && (
        <div role="status" className="mt-6 rounded-[22px] border-2 border-ink-strong p-6">
          <p className="text-xl font-black text-green-700 uppercase">Payment received</p>
          <p className="mt-2 text-lg">
            {state.item.itemName}: {formatEuro(state.item.amount)}. Your order is paid and a confirmation email is on its way.
          </p>
          {/* Charitable impact of this sale, when the listing supports a charity. */}
          {state.item.donation && (
            <p className="mt-3 text-lg font-bold text-ink-strong">{formatDonation(state.item.donation)}</p>
          )}
        </div>
      )}
      {state.status === 'pending' && (
        <p className="mt-6 text-lg">
          We haven't received the confirmation from Stripe yet. It can take a moment: check your profile again soon.
        </p>
      )}
      {state.status === 'error' && <p className="mt-6 text-red-700">Could not check the payment. Please look at your profile.</p>}
      <Link className="mt-6 inline-block text-link underline" to="/profile">Go to your profile</Link>
    </main>
  );
}
