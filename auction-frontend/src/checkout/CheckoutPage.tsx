import { useParams, useSearchParams } from 'react-router-dom';
import AuctionApp from '../auction/AuctionApp';
import type { AccountNav } from '../auction/types';
import { Navbar } from '../components/Navbar';
import { Button } from '../components/ui/button';
import { CheckoutSuccessView } from './CheckoutSuccessView';
import { CheckoutView } from './CheckoutView';

function CheckoutLayout({ account, success }: { account: AccountNav; success: boolean }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const winnerId = Number(id);

  let content;
  if (!account.isLoggedIn) {
    content = (
      <div className="mx-auto mt-10 max-w-md space-y-4 p-6 text-center">
        <p>Log in to pay for your won auction.</p>
        <Button variant="solid" size="form" onClick={account.onLoginClick}>LOG IN</Button>
      </div>
    );
  } else if (!Number.isInteger(winnerId) || winnerId <= 0) {
    content = <p className="p-8 font-bold">We couldn't find this order.</p>;
  } else if (success) {
    content = <CheckoutSuccessView token={account.token} winnerId={winnerId} />;
  } else {
    content = <CheckoutView token={account.token} winnerId={winnerId} cancelled={params.get('cancelled') === '1'} />;
  }

  return (
    <>
      <Navbar {...account} />
      {content}
    </>
  );
}

/** /checkout/:id (confirm shipping, then pay on Stripe) and /checkout/:id/success. */
export function CheckoutPage({ success = false }: { success?: boolean }) {
  return <AuctionApp renderPage={(account) => <CheckoutLayout account={account} success={success} />} />;
}
