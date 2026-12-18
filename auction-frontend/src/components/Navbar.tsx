import { useState } from 'react';
import { Menu, Moon, Search, Sun, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Link } from 'react-router-dom';
import { useTheme } from '@/lib/theme';

const NAV_LINKS = [
  ['COMING SOON', '/coming-soon'],
  ['CHARITIES', '/charities'],
  ['ABOUT US', '/about'],
  ['SUPPORT', '/support'],
] as const;

const styles = {
  header: 'relative border-b border-border bg-background',
  bar: 'mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6 lg:gap-6 max-mobile:flex-wrap max-mobile:gap-3',
  logoLink: 'block w-24 shrink-0 max-mobile:w-20',
  search:
    'flex h-10 w-64 items-center gap-2 rounded-full border border-line-input bg-card px-3 max-tablet:ml-auto max-mobile:order-3 max-mobile:w-full',
  searchIcon: 'size-4 shrink-0 text-slate',
  searchInput:
    'h-auto min-w-0 border-0 bg-transparent px-0 py-0 text-sm font-normal shadow-none outline-none placeholder:text-slate focus-visible:border-0 focus-visible:ring-0',
  nav: 'flex flex-1 items-center justify-center gap-6 max-tablet:hidden',
  liveLink:
    'inline-flex items-center gap-1.5 rounded-full border border-ink-line px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-ink-strong no-underline',
  navLink: 'text-sm font-semibold whitespace-nowrap text-ink-strong no-underline hover:underline',
  account: 'flex shrink-0 items-center gap-2 max-mobile:order-2 max-mobile:ml-auto',
  iconButton:
    'inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-ink-strong hover:bg-muted',
  menuButton:
    'inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-ink-strong hover:bg-muted tablet:hidden',
  mobileMenu:
    'absolute inset-x-0 top-full z-30 flex flex-col gap-3 border-b border-border bg-background px-4 py-4 shadow-lg tablet:hidden',
  mobileLive:
    'inline-flex w-fit items-center gap-1.5 rounded-full border border-ink-line px-2.5 py-0.5 text-xs font-bold text-ink-strong no-underline',
  mobileLink: 'text-base font-semibold text-ink-strong no-underline',
  mobileActions: 'flex flex-col items-start gap-2 pt-1',
  accountButton: 'max-tablet:hidden',
  themeButton: 'max-tablet:hidden',
};

interface NavbarProps {
  onSignUpClick?: () => void;
  onLoginClick?: () => void;
  isLoggedIn?: boolean;
  onLogout?: () => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
}

// Slim responsive site navigation, using the public brand mark and shadcn inputs/buttons.
export function Navbar({ onSignUpClick, onLoginClick, isLoggedIn, onLogout, searchValue, onSearchChange }: NavbarProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const closeMenu = () => setIsMenuOpen(false);

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
      <Link className={styles.logoLink} to="/" aria-label="Assist Club home">
        <img className="h-auto w-full dark:invert" src="/ac_logo.svg" alt="Assist Club" />
      </Link>

      <label className={styles.search}>
        <Search className={styles.searchIcon} aria-hidden="true" />
        <Input className={styles.searchInput} type="search" placeholder="Search auctions" aria-label="Search auctions" value={searchValue} onChange={onSearchChange ? (event) => onSearchChange(event.target.value) : undefined} />
      </label>

      <nav className={styles.nav} aria-label="Main navigation">
        <Link className={styles.liveLink} to="/live">
          <span className="size-2.5 rounded-full bg-live" />NOW LIVE
        </Link>
        {NAV_LINKS.map(([label, href]) =>
          href.startsWith('/') ? (
            <Link key={href} className={styles.navLink} to={href}>
              {label}
            </Link>
          ) : (
            <a key={href} className={styles.navLink} href={href}>
              {label}
            </a>
          )
        )}
      </nav>

      <div className={styles.account}>
        <button
          type="button"
          className={`${styles.iconButton} ${styles.themeButton}`}
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </button>
        {!isLoggedIn && (
          <>
            <Button variant="navbarPrimary" size="navbar" onClick={onSignUpClick} className={styles.accountButton}>
              <a href="#signup">SIGN UP</a>
            </Button>
            <Button variant="navbarOutline" size="navbar" onClick={onLoginClick} className={styles.accountButton}>
              <a href="#login">LOGIN</a>
            </Button>
          </>
        )}
        {isLoggedIn && (
          <>
            <Button variant="navbarPrimary" size="navbar" className={styles.accountButton}>
              <Link to="/profile">PROFILE</Link>
            </Button>
            <Button variant="navbarOutline" size="navbar" onClick={onLogout} className={styles.accountButton}>
              <a href="#logout">LOGOUT</a>
            </Button>
          </>
        )}
        <button
          type="button"
          className={styles.menuButton}
          aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isMenuOpen}
          aria-controls="mobile-menu"
          onClick={() => setIsMenuOpen((open) => !open)}
        >
          {isMenuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
        </button>
      </div>
      </div>

      {isMenuOpen && (
        <div id="mobile-menu" className={styles.mobileMenu}>
          <Link className={styles.mobileLive} to="/live" onClick={closeMenu}>
            <span className="size-2.5 rounded-full bg-live" />NOW LIVE
          </Link>
          {NAV_LINKS.map(([label, href]) =>
            href.startsWith('/') ? (
              <Link key={href} className={styles.mobileLink} to={href} onClick={closeMenu}>
                {label}
              </Link>
            ) : (
              <a key={href} className={styles.mobileLink} href={href} onClick={closeMenu}>
                {label}
              </a>
            )
          )}
          <div className={styles.mobileActions}>
            {!isLoggedIn && (
              <>
                <button
                  type="button"
                  onClick={() => { onSignUpClick?.(); closeMenu(); }}
                  className="inline-flex w-fit rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
                >
                  SIGN UP
                </button>
                <button
                  type="button"
                  onClick={() => { onLoginClick?.(); closeMenu(); }}
                  className="inline-flex w-fit rounded-full border border-border bg-transparent px-5 py-2 text-sm font-semibold text-ink-strong"
                >
                  LOGIN
                </button>
              </>
            )}
            {isLoggedIn && (
              <>
                <Link
                  to="/profile"
                  onClick={closeMenu}
                  className="inline-flex w-fit rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground no-underline"
                >
                  PROFILE
                </Link>
                <button
                  type="button"
                  onClick={() => { onLogout?.(); closeMenu(); }}
                  className="inline-flex w-fit rounded-full border border-border bg-transparent px-5 py-2 text-sm font-semibold text-ink-strong"
                >
                  LOGOUT
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}