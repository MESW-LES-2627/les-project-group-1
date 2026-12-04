import { useState } from 'react';

/**
 * Light / dark mode. The theme is the "dark" class on <html>, which index.html sets before the first paint
 * from the saved choice (or the system setting). This hook reads it and switches it.
 */

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';

const currentTheme = (): Theme => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // the choice just isn't remembered
    }
    setTheme(next);
  };

  return { theme, toggleTheme };
}
