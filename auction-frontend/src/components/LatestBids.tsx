import { LATEST_BIDS_SHOWN } from '../auction/data';
import type { Bid } from '../auction/types';
import { flagEmoji, formatDate, formatEuroSuffix, shortId } from '../auction/utils';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useState } from 'react';

const MAX_ROWS_WITHOUT_SCROLL = 5;

const cell = 'border-t border-line px-3 py-2 text-center max-mobile:px-1 max-mobile:text-xs';

const styles = {
  card: 'gap-0 overflow-hidden rounded-xl bg-chalk !py-0 shadow-sm ring-0',
  header: 'flex items-center justify-between gap-0 rounded-none bg-panel-strong px-4 py-2',
  title: 'text-lg font-extrabold tracking-tight',
  viewAll: 'h-auto p-0 text-sm font-semibold text-slate underline decoration-transparent underline-offset-[3px] transition-all duration-200 hover:decoration-current',
  tableHeading: 'sticky top-0 z-10 bg-chalk px-2 pt-2 pb-1.5 text-center text-xs font-semibold text-slate capitalize',
  row: 'hover:bg-transparent',
  emptyCell: 'border-t border-line px-4 py-4 text-center text-sm font-semibold text-grey-strong',
  bidderCell: `${cell} text-sm font-extrabold`,
  bidCell: `${cell} text-sm font-semibold`,
  flag: 'mr-2 text-[1.15em] align-[-2px] max-mobile:mr-1',
  youBadge: 'ml-2 rounded-full bg-purple px-2 py-0.5 text-[10px] font-extrabold text-white uppercase',
};

/**
 * LatestBids component
 * 
 * Displays recent bids in shadcn Card/Table primitives, restyled to the auction reference.
 * Bidder IDs are extra-bold; the date and amount columns are bold.
 */

interface LatestBidsProps {
  bids: Bid[];
  myId: string;
}

export function LatestBids({ bids, myId }: LatestBidsProps) {
  const [showAll, setShowAll] = useState(false);
  const visibleBids = showAll ? bids : bids.slice(0, LATEST_BIDS_SHOWN);
  const scrollable = showAll && bids.length > MAX_ROWS_WITHOUT_SCROLL;

  return (
    <Card className={styles.card}>
      <CardHeader className={styles.header}>
        <CardTitle className={styles.title}>Latest bids</CardTitle>
        {bids.length > LATEST_BIDS_SHOWN && (
        <Button type="button" variant="link" className={styles.viewAll} onClick={() => setShowAll((value) => !value)}>
          {showAll ? 'Show less' : 'View all'}
        </Button>
      )}
      </CardHeader>
      <div data-testid="bids-scroll" className={cn('[&>div]:overflow-visible', scrollable && 'max-h-72 overflow-y-auto')}>
        <Table>
          <TableHeader>
            <TableRow className={cn('border-b-0', styles.row)}>
              <TableHead className={styles.tableHeading}>Bidder</TableHead>
              <TableHead className={styles.tableHeading}>Date</TableHead>
              <TableHead className={styles.tableHeading}>Bid</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bids.length === 0 ? (
              <TableRow className={styles.row}>
                <TableCell colSpan={3} className={styles.emptyCell}>
                  No bids yet
                </TableCell>
              </TableRow>
            ) : (
              visibleBids.map((bid, index) => (
                <TableRow key={`${bid.timestamp}-${index}`} className={styles.row}>
                  <TableCell className={styles.bidderCell}>
                    <span className={styles.flag}>{flagEmoji(bid.country)}</span>
                    {shortId(bid.bidder)}
                    {bid.bidder === myId && (
                      <span className={styles.youBadge}>
                        you
                      </span>
                    )}
                  </TableCell>
                  <TableCell className={styles.bidCell}>{formatDate(bid.timestamp)}</TableCell>
                  <TableCell className={styles.bidCell}>{formatEuroSuffix(bid.amount)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
