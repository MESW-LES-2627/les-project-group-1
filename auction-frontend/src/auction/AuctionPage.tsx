import type { FormEventHandler } from 'react';
import { Separator } from '@/components/ui/separator';
import { AuctionItemHeading } from '@/components/AuctionItemHeading';
import { BidderControls } from '@/components/BidderControls';
import { BidPanel } from '@/components/BidPanel';
import { CausesList } from '@/components/CausesList';
import { LatestBids } from '@/components/LatestBids';
import { Navbar } from '@/components/Navbar';
import { PlayerGallery, PlayerProfile } from '@/components/PlayerDetails';
import type { AuctionState, Bid, WinnerData } from './types';

const styles = {
  main:
    'mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-x-10 gap-y-0 px-4 py-10 sm:px-6 tablet:grid-cols-[minmax(0,4fr)_minmax(0,5fr)] max-tablet:max-w-3xl max-tablet:gap-y-8 max-tablet:py-6 max-mobile:gap-y-6',
  info: 'min-w-0 max-tablet:order-2 tablet:col-start-2 tablet:row-start-1',
  media: 'relative min-w-0 max-tablet:contents tablet:col-start-1 tablet:row-start-1 tablet:row-span-2',
  bids: 'min-w-0 max-tablet:order-5 tablet:col-start-2 tablet:row-start-2',
};

/**
 * Props for the AuctionPage component.
 * Displays the auction page with item details, bidding panel, and latest bids.
 * It does not handle side effects or direct WebSocket connections.
 */

// Data and functions needed to display the auction page and handle user interactions.
interface AuctionPageProps {
  auction: AuctionState;
  bids: Bid[];
  bidAmount: string;
  onBidAmountChange: (value: string) => void;
  onBid: FormEventHandler<HTMLFormElement>;
  error: string;
  winnerData: WinnerData | null;
  paymentUrl: string;
  myId: string;
  activeImage: number;
  onImageChange: (index: number) => void;
  now: number;
  onChangeEmail: () => void;
  onReset: () => void;
  onSignUpClick?: () => void;
  onLoginClick?: () => void;
  onLogout?: () => void;
  isLoggedIn?: boolean;
  isResetting: boolean;
  resetError: string;
}

//Main page view for the auction.
export function AuctionPage({
  auction,
  bids,
  bidAmount,
  onBidAmountChange,
  onBid,
  error,
  winnerData,
  paymentUrl,
  myId,
  activeImage,
  onImageChange,
  now,
  onChangeEmail,
  onReset,
  isResetting,
  resetError,
  onSignUpClick,
  onLoginClick,
  onLogout,
  isLoggedIn
}: AuctionPageProps) {
  return (
    <>
      <Navbar onSignUpClick={onSignUpClick} onLoginClick={onLoginClick} onLogout={onLogout} isLoggedIn={isLoggedIn} />

      <main id="top" className={styles.main}>
        <section className={styles.info}>
          <AuctionItemHeading itemName={auction.itemName} />

          <BidPanel
            auction={auction}
            bidCount={auction.bidCount ?? bids.length}
            winnerData={winnerData}
            paymentUrl={paymentUrl}
            bidAmount={bidAmount}
            onBidAmountChange={onBidAmountChange}
            onBid={onBid}
            error={error}
            myId={myId}
            now={now}
          />

          <CausesList />
          <Separator className="my-6" />
        </section>

        <div className={styles.media}>
          <BidderControls
            bidderId={myId}
            onChangeEmail={onChangeEmail}
            onReset={onReset}
            isResetting={isResetting}
            resetError={resetError}
            className="max-tablet:order-3"
          />
          <PlayerGallery
            itemName={auction.itemName}
            activeImage={activeImage}
            onImageChange={onImageChange}
            className="max-tablet:order-1"
          />
          <PlayerProfile className="max-tablet:order-4" />
        </div>

        <div className={styles.bids}>
          <LatestBids bids={bids} myId={myId} />
        </div>
      </main>
    </>
  );
}
