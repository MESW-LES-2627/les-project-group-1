import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '../src/context/auth-context';
import { http } from '../src/lib/http';
import { saveSession } from '../src/lib/auth-storage';
import { useTheme as useSiteTheme } from '../src/lib/theme';
import { useTheme as useDashboardTheme } from '../src/dashboard/hooks/use-theme';
import { useDebounce } from '../src/dashboard/hooks/use-debounce';
import { useNow } from '../src/catalogue/useNow';

const originalAdapter = http.defaults.adapter;
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  document.body.classList.remove('dark');
});

afterEach(() => {
  cleanup();
  http.defaults.adapter = originalAdapter;
  window.matchMedia = originalMatchMedia;
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  document.body.classList.remove('dark');
});

function AuthProbe() {
  const { user, token, login, logout } = useAuth();
  return (
    <div>
      <p data-testid="user">{user ? `${user.username}:${user.role}` : 'anonymous'}</p>
      <p data-testid="token">{token ?? 'none'}</p>
      <button type="button" onClick={() => login('admin@feup.pt', 'secret123')}>
        Sign in
      </button>
      <button type="button" onClick={logout}>
        Sign out
      </button>
    </div>
  );
}

describe('AuthProvider and useAuth', () => {
  it('throws when useAuth is called outside AuthProvider', () => {
    const Bad = () => {
      useAuth();
      return null;
    };
    expect(() => render(<Bad />)).toThrow('useAuth must be used inside <AuthProvider>');
  });

  it('loads saved session, logs in via API, and clears session + query cache on logout', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    queryClient.setQueryData(['users', { page: 1 }], [{ id: 1 }]);

    saveSession({
      token: 'initial-token',
      user: { id: 9, username: 'saved', email: 'saved@feup.pt', country: 'PT', role: 'CLUB' },
    });

    http.defaults.adapter = async (config) => ({
      data: {
        message: 'ok',
        token: 'fresh-token',
        user: { id: 1, username: 'admin', email: 'admin@feup.pt', country: 'PT', role: 'ADMIN' },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </QueryClientProvider>
    );

    expect(screen.getByTestId('user')).toHaveTextContent('saved:CLUB');
    expect(screen.getByTestId('token')).toHaveTextContent('initial-token');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('admin:ADMIN');
      expect(screen.getByTestId('token')).toHaveTextContent('fresh-token');
    });
    expect(JSON.parse(localStorage.getItem('auth')!)).toMatchObject({ token: 'fresh-token' });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByTestId('user')).toHaveTextContent('anonymous');
    expect(screen.getByTestId('token')).toHaveTextContent('none');
    expect(localStorage.getItem('auth')).toBeNull();
    expect(queryClient.getQueryData(['users', { page: 1 }])).toBeUndefined();
  });
});

function SiteThemeProbe() {
  const { theme, toggleTheme } = useSiteTheme();
  return (
    <button type="button" onClick={toggleTheme}>
      site:{theme}
    </button>
  );
}

function DashboardThemeProbe() {
  const { theme, toggle } = useDashboardTheme();
  return (
    <button type="button" onClick={toggle}>
      dash:{theme}
    </button>
  );
}

describe('theme hooks', () => {
  it('site useTheme reads html.dark and toggles documentElement class + localStorage', async () => {
    const user = userEvent.setup();
    document.documentElement.classList.add('dark');

    render(<SiteThemeProbe />);
    const btn = screen.getByRole('button');
    expect(btn).toHaveTextContent('site:dark');

    await user.click(btn);
    expect(btn).toHaveTextContent('site:light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('theme')).toBe('light');

    await user.click(btn);
    expect(btn).toHaveTextContent('site:dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('dashboard useTheme respects saved preference or media query and toggles body.dark', async () => {
    const user = userEvent.setup();
    window.matchMedia = mock(() => ({ matches: true }) as MediaQueryList);

    render(<DashboardThemeProbe />);
    const btn = screen.getByRole('button');
    expect(btn).toHaveTextContent('dash:dark');
    expect(document.body.classList.contains('dark')).toBe(true);

    await user.click(btn);
    expect(btn).toHaveTextContent('dash:light');
    expect(document.body.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('theme')).toBe('light');
  });
});

function DebounceProbe({ value, delay }: { value: string; delay?: number }) {
  const debounced = useDebounce(value, delay);
  return <span data-testid="debounced">{debounced}</span>;
}

describe('useDebounce', () => {
  it('updates the debounced value only after the delay elapses', async () => {
    const { rerender } = render(<DebounceProbe value="first" delay={40} />);
    expect(screen.getByTestId('debounced')).toHaveTextContent('first');

    rerender(<DebounceProbe value="second" delay={40} />);
    expect(screen.getByTestId('debounced')).toHaveTextContent('first');

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    expect(screen.getByTestId('debounced')).toHaveTextContent('second');
  });
});

function NowProbe({ intervalMs }: { intervalMs: number }) {
  const now = useNow(intervalMs);
  return <span data-testid="now">{now}</span>;
}

describe('useNow', () => {
  it('refreshes the current timestamp on the given interval', async () => {
    render(<NowProbe intervalMs={25} />);
    const initial = Number(screen.getByTestId('now').textContent);

    await waitFor(() => {
      const updated = Number(screen.getByTestId('now').textContent);
      expect(updated).toBeGreaterThan(initial);
    });
  });
});
