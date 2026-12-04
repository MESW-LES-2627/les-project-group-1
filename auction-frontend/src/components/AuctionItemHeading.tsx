import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useItem } from '../auction/ItemContext';

const styles = {
  row: 'flex flex-wrap items-center gap-3',
  title: 'm-0 text-3xl leading-tight font-extrabold tracking-tight text-ink-strong uppercase max-mobile:text-2xl',
  tag: 'h-auto rounded-full border-0 px-3 py-1 text-sm font-bold text-white italic',
  subtitle: 'mt-1.5 mb-4 text-base leading-snug font-medium text-slate',
};

export function AuctionItemHeading({ itemName }: { itemName: string }) {
  const item = useItem();

  return (
    <>
      <div className={styles.row}>
        <h1 className={styles.title}>{itemName}</h1>
        {item.tags.map((tag) => (
          <Badge
            key={tag}
            variant="outline"
            className={cn(styles.tag, tag.toLowerCase() === 'worn' ? 'bg-teal' : 'bg-magenta')}
          >
            {tag}
          </Badge>
        ))}
      </div>
      <p className={styles.subtitle}>{item.subtitle}</p>
    </>
  );
}
