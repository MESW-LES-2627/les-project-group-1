import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { COUNTRIES } from '../auction/countries';
import { flagEmoji, formatEuro } from '../auction/utils';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { ApiError } from '../profile/api';
import {
  fetchCheckoutItem,
  fetchSavedAddresses,
  startCheckout,
  type SavedAddress,
  type ShippingDetails,
  type WonItem,
} from './api';

const labelClass = 'mb-1 block text-sm font-bold tracking-wide text-ink-strong uppercase';
const inputClass = 'h-auto rounded-xl border-2 border-ink-strong bg-white px-4 py-2.5 text-base font-semibold';

const EMPTY: ShippingDetails = { fullName: '', street: '', city: '', state: '', postalCode: '', country: 'PT' };

const ERRORS: Record<string, string> = {
  missing_shipping_fields: 'Please fill in all the required shipping fields.',
  shipping_field_too_long: 'One of the shipping fields is too long.',
  payment_unavailable: 'The payment service is not available right now. Please try again in a moment.',
};

/** Shipping details to start with: the ones already confirmed for this order, else the default address. */
function initialShipping(item: WonItem, addresses: SavedAddress[]): { shipping: ShippingDetails; addressId: number | null } {
  if (item.shipping) return { shipping: { ...item.shipping, state: item.shipping.state ?? '' }, addressId: null };
  const preferred = addresses.find((a) => a.isDefault) ?? addresses[0];
  if (!preferred) return { shipping: EMPTY, addressId: null };
  const { fullName, street, city, state, postalCode, country } = preferred;
  return { shipping: { fullName, street, city, state, postalCode, country }, addressId: preferred.id };
}

type State =
  | { status: 'loading' }
  | { status: 'not_found' }
  | { status: 'error' }
  | { status: 'ready'; item: WonItem; addresses: SavedAddress[] };

interface CheckoutViewProps {
  token: string;
  winnerId: number;
  /** True when Stripe sent the buyer back without paying. */
  cancelled?: boolean;
  /** Goes to the Stripe Checkout page (replaced in tests). */
  redirect?: (url: string) => void;
}

export function CheckoutView({
  token,
  winnerId,
  cancelled = false,
  redirect = (url) => window.location.assign(url),
}: CheckoutViewProps) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [shipping, setShipping] = useState<ShippingDetails>(EMPTY);
  const [addressId, setAddressId] = useState<number | null>(null);
  const [saveAddress, setSaveAddress] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetchCheckoutItem(token, winnerId), fetchSavedAddresses(token).catch(() => [])])
      .then(([item, addresses]) => {
        if (!active) return;
        const start = initialShipping(item, addresses);
        setShipping(start.shipping);
        setAddressId(start.addressId);
        setState({ status: 'ready', item, addresses });
      })
      .catch((err) => {
        if (!active) return;
        setState({ status: err instanceof ApiError && err.status === 404 ? 'not_found' : 'error' });
      });
    return () => {
      active = false;
    };
  }, [token, winnerId]);

  if (state.status === 'loading') return <p className="p-8 text-ink-soft">Loading checkout…</p>;
  if (state.status === 'not_found') {
    return (
      <div className="p-8">
        <p className="mb-3 font-bold">We couldn't find this order.</p>
        <Link className="text-link underline" to="/profile">Back to your profile</Link>
      </div>
    );
  }
  if (state.status === 'error') return <p className="p-8 text-red-700">Could not load the checkout. Please try again.</p>;

  const { item, addresses } = state;

  if (item.status === 'paid') {
    return (
      <main className="mx-auto max-w-2xl p-8">
        <h1 className="text-3xl font-black text-ink-strong uppercase">Checkout</h1>
        <p className="mt-6 text-lg font-bold text-green-700">{item.itemName} is already paid. Thank you!</p>
        <Link className="mt-4 inline-block text-link underline" to="/profile">Back to your profile</Link>
      </main>
    );
  }

  const update = (field: keyof ShippingDetails, value: string) => {
    setShipping((current) => ({ ...current, [field]: value }));
    setAddressId(null); // edited, so it no longer matches a saved address exactly
  };

  const chooseAddress = (value: string) => {
    const chosen = addresses.find((a) => String(a.id) === value);
    if (!chosen) {
      setShipping(EMPTY);
      setAddressId(null);
      return;
    }
    const { fullName, street, city, state, postalCode, country } = chosen;
    setShipping({ fullName, street, city, state, postalCode, country });
    setAddressId(chosen.id);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const url = await startCheckout(token, item.id, shipping, saveAddress && addressId === null);
      redirect(url);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unknown';
      if (code === 'already_paid') {
        setState({ status: 'ready', item: { ...item, status: 'paid' }, addresses });
      } else {
        setError(ERRORS[code] ?? 'Could not start the payment. Please try again.');
      }
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl p-8 max-mobile:p-5">
      <h1 className="text-3xl font-black text-ink-strong uppercase">Checkout</h1>

      {cancelled && (
        <div role="status" className="mt-6 rounded-2xl bg-amber-100 p-4 font-semibold text-amber-900">
          The payment was cancelled and you were not charged. You can try again below.
        </div>
      )}

      <section className="mt-6 rounded-[22px] border-2 border-ink-strong p-6">
        <p className="text-sm font-bold tracking-wide text-ink-soft uppercase">Your winning bid</p>
        <p className="mt-1 text-xl font-black text-ink-strong uppercase">{item.itemName}</p>
        <p className="mt-2 text-2xl font-black">{formatEuro(item.amount)}</p>
      </section>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4 rounded-[22px] border-2 border-ink-strong p-6">
        <h2 className="text-xl font-black text-ink-strong uppercase">Shipping details</h2>

        {addresses.length > 0 && (
          <div>
            <label htmlFor="checkout-saved" className={labelClass}>Saved addresses</label>
            <select
              id="checkout-saved"
              className={`${inputClass} w-full border-solid`}
              value={addressId === null ? '' : String(addressId)}
              onChange={(e) => chooseAddress(e.target.value)}
            >
              <option value="">New address…</option>
              {addresses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fullName}, {a.street}, {a.city}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="checkout-name" className={labelClass}>Full name</label>
          <Input id="checkout-name" className={inputClass} value={shipping.fullName} onChange={(e) => update('fullName', e.target.value)} required />
        </div>
        <div>
          <label htmlFor="checkout-street" className={labelClass}>Street address</label>
          <Input id="checkout-street" className={inputClass} value={shipping.street} onChange={(e) => update('street', e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-4 max-mobile:grid-cols-1">
          <div>
            <label htmlFor="checkout-city" className={labelClass}>City</label>
            <Input id="checkout-city" className={inputClass} value={shipping.city} onChange={(e) => update('city', e.target.value)} required />
          </div>
          <div>
            <label htmlFor="checkout-state" className={labelClass}>State / Province</label>
            <Input id="checkout-state" className={inputClass} value={shipping.state} onChange={(e) => update('state', e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 max-mobile:grid-cols-1">
          <div>
            <label htmlFor="checkout-postal" className={labelClass}>Postal code</label>
            <Input id="checkout-postal" className={inputClass} value={shipping.postalCode} onChange={(e) => update('postalCode', e.target.value)} required />
          </div>
          <div>
            <label htmlFor="checkout-country" className={labelClass}>Country</label>
            <select
              id="checkout-country"
              className={`${inputClass} w-full border-solid`}
              value={shipping.country}
              onChange={(e) => update('country', e.target.value)}
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>{flagEmoji(c.code)} {c.name}</option>
              ))}
            </select>
          </div>
        </div>

        {addressId === null && (
          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="checkout-save-address"
              checked={saveAddress}
              onChange={(e) => setSaveAddress(e.target.checked)}
              className="h-5 w-5"
            />
            <label htmlFor="checkout-save-address" className="font-semibold text-ink-strong">
              Save this address to my profile
            </label>
          </div>
        )}

        {error && <div role="alert" className="rounded-2xl bg-red-100 p-4 font-semibold text-red-700">{error}</div>}

        <Button type="submit" variant="solid" size="form" disabled={submitting}>
          {submitting ? 'REDIRECTING…' : `PAY ${formatEuro(item.amount)}`}
        </Button>
        <p className="text-sm text-ink-soft">You'll be taken to Stripe to pay securely.</p>
      </form>
    </main>
  );
}
