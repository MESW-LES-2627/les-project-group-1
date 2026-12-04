import { useItem } from '../auction/ItemContext';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * PlayerDetails components
 *
 * Splits the auctioned item into the visual gallery and the athlete profile so
 * each can be placed independently in the responsive layout.
 */

interface PlayerGalleryProps {
  itemName: string;
  activeImage: number;
  onImageChange: (index: number) => void;
  className?: string;
}

const styles = {
  gallery:
    'h-[min(46vw,500px)] min-h-[360px] flex-row gap-0 rounded-xl bg-surface p-0 shadow-sm ring-0 max-tablet:h-[min(78vw,500px)] max-mobile:h-[min(112vw,480px)]',
  thumbnails:
    'flex basis-[22%] flex-col gap-3 overflow-y-auto border-r border-line-strong px-2.5 py-4 max-tablet:basis-1/4 max-mobile:basis-[24%] max-mobile:gap-2 max-mobile:px-2 max-mobile:py-3',
  thumbnail:
    'aspect-[0.68] w-full shrink-0 cursor-pointer overflow-hidden rounded-lg border-0 bg-line-strong p-2 max-mobile:p-1',
  selectedThumbnail: 'outline-2 outline-offset-1 outline-line-soft',
  mainImage: 'flex min-w-0 flex-1 items-center justify-center p-4 max-mobile:p-2',
  profileCard: 'mt-8 gap-0 rounded-xl bg-surface p-0 shadow-sm ring-0 max-tablet:mt-0',
  profileHeader: 'flex min-h-12 items-center justify-between gap-4 rounded-none bg-orange px-4 py-2',
  profileName: 'text-xl font-extrabold text-black',
  team: 'flex items-center gap-2',
  teamLogo: 'size-8 shrink-0 object-contain',
  teamLogoFallback: 'text-xs font-extrabold text-brown',
  teamName: 'text-base font-bold text-brown max-mobile:text-sm',
  primaryStats: 'grid grid-cols-4 gap-2 px-4 py-3 max-mobile:gap-1.5 max-mobile:px-2',
  secondaryStats: 'grid grid-cols-3 gap-2 border-t border-panel-strong px-4 py-3 max-mobile:gap-1.5 max-mobile:px-2',
  statLabel: 'text-xs font-semibold text-slate capitalize',
  statValue: 'text-sm font-extrabold capitalize',
};

export function PlayerGallery({ itemName, activeImage, onImageChange, className }: PlayerGalleryProps) {
  const item = useItem();

  return (
    <Card className={cn(styles.gallery, className)}>
      <div className={styles.thumbnails}>
        {item.images.map((src, index) => (
          <button
            key={src}
            type="button"
            className={cn(styles.thumbnail, index === activeImage && styles.selectedThumbnail)}
            onClick={() => onImageChange(index)}
            aria-label={`Show image ${index + 1}`}
          >
            <img className="block h-full w-full object-contain" src={src} alt="" />
          </button>
        ))}
      </div>
      <div className={styles.mainImage}>
        <img className="block h-full w-full object-contain" src={item.images[activeImage]} alt={itemName} />
      </div>
    </Card>
  );
}

export function PlayerProfile({ className }: { className?: string }) {
  const { player, club } = useItem();

  if (!player) return null;

  const initials = club.name
    .replace(/[()]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();

  return (
    <Card className={cn(styles.profileCard, className)}>
      <CardHeader className={styles.profileHeader}>
        <CardTitle className={styles.profileName}>{player.name}</CardTitle>
        <div className={styles.team}>
          {club.logoUrl ? (
            <img className={styles.teamLogo} src={club.logoUrl} alt="" />
          ) : (
            <span className={styles.teamLogoFallback} aria-hidden="true">{initials}</span>
          )}
          <span className={styles.teamName}>{club.name}</span>
        </div>
      </CardHeader>
      <CardContent className={styles.primaryStats}>
        <Stat label="Age" value={String(player.age)} />
        <Stat label="Position" value={player.position} />
        <Stat label="Number" value={String(player.number)} />
        <Stat label="Size" value={player.size} />
      </CardContent>
      <CardContent className={styles.secondaryStats}>
        <Stat label="Nationality" value={player.nationality} />
        <Stat label="Place of birth" value={player.placeOfBirth} />
        <Stat label="Preferred foot" value={player.preferredFoot} />
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5 text-center">
      <span className={styles.statLabel}>{label}</span>
      <strong className={styles.statValue}>{value}</strong>
    </div>
  );
}
