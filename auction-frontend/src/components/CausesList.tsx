import { useItem } from '../auction/ItemContext';
import { flagEmoji } from '../auction/utils';
import { COUNTRIES } from '../lib/countries';

const styles = {
  section: 'mt-6',
  title: 'mb-4 text-xl font-extrabold tracking-tight',
  list: 'm-0 flex list-none flex-col gap-5 p-0',
  row: 'flex items-center gap-4 max-mobile:items-start',
  logo: 'flex size-16 shrink-0 items-center justify-center max-mobile:size-14',
  causeName: 'mb-0.5 text-base font-bold tracking-tight',
  description: 'm-0 max-w-2xl text-sm leading-relaxed font-normal',
  meta: 'mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-slate',
  donation: 'inline-flex items-center rounded-full bg-primary px-2.5 py-0.5 font-bold text-primary-foreground',
};

const countryName = (code?: string) => {
  if (!code) return '';
  return COUNTRIES.find((country) => country.code === code.toUpperCase())?.name ?? code;
};

//Displays the verified charitable cause supported by this auction.
export function CausesList() {
  const item = useItem();
  if (item.causes.length === 0) return null;

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>Supported cause</h2>
      <ul className={styles.list}>
        {item.causes.map((cause) => (
          <li key={cause.name} className={styles.row}>
            <div className={styles.logo}>
              {cause.logo && <img className="max-h-full max-w-full object-contain" src={cause.logo} alt="" />}
            </div>
            <div>
              <h3 className={styles.causeName}>{cause.name}</h3>
              <p className={styles.description}>{cause.description}</p>
              <div className={styles.meta}>
                {cause.donationPercentage != null && (
                  <span className={styles.donation}>{cause.donationPercentage}% donation</span>
                )}
                {cause.country && (
                  <span>
                    {flagEmoji(cause.country)} {countryName(cause.country)}
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
