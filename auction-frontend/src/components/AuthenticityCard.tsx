import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { ListingDetail } from '@/catalogue/types';

/**
 * AuthenticityCard Component
 *
 * Shows the verification status, authenticity evidence and digital certificate
 * of a verified listing. The certificate can be printed or saved as PDF from the browser.
 */

interface AuthenticityCardProps {
  // Only the authenticity fields, so it can also be shown on a purchased order.
  listing: Pick<ListingDetail, 'authenticityNotes' | 'evidenceImages' | 'certificateCode' | 'verifiedAt'>;
}

export function AuthenticityCard({ listing }: AuthenticityCardProps) {
  return (
    <Card className="mt-6 max-w-3xl">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-lg font-extrabold tracking-tight">Authenticity</CardTitle>
          <Badge className="h-auto rounded-full border-0 bg-online px-3 py-1 text-xs font-bold text-white">
            Verified{listing.verifiedAt ? ` ${new Date(listing.verifiedAt).toLocaleDateString('en-GB')}` : ''}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {listing.authenticityNotes && <p className="m-0 text-sm font-medium text-slate">{listing.authenticityNotes}</p>}
        {listing.evidenceImages.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {listing.evidenceImages.map((src) => (
              <img key={src} className="h-20 rounded-lg object-cover" src={src} alt="Authenticity evidence" />
            ))}
          </div>
        )}
        {listing.certificateCode && (
          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <div>
              <div className="text-xs font-bold text-slate uppercase">Certificate of authenticity</div>
              <div className="text-lg font-extrabold">{listing.certificateCode}</div>
            </div>
            <Button className="h-8 rounded-full px-4 text-sm font-bold" onClick={() => window.print()}>
              PRINT
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}