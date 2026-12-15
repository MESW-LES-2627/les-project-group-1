import AuctionApp from '../auction/AuctionApp';
import { ComingSoonView } from './ComingSoonView';

export function ComingSoonPage() {
  return <AuctionApp renderPage={(account) => <ComingSoonView account={account} />} />;
}