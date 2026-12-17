import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/auth-context';
import { saveSession } from '../src/lib/auth-storage';
import { http } from '../src/lib/http';
import DashboardLogin from '../src/dashboard/pages/login';
import Users from '../src/dashboard/pages/users';
import CharitableOrganizations from '../src/dashboard/pages/charitable-organizations';
import Sales from '../src/dashboard/pages/sales';
import Overview from '../src/dashboard/pages/overview';
import { ClubsTable } from '../src/dashboard/components/dashboard/clubs-table';
import { EMPTY_SELECTION, ImagePicker } from '../src/dashboard/components/dashboard/image-picker';
import { ProtectedRoute } from '../src/dashboard/components/layout/protected-route';
import { homePathFor, RoleRoute } from '../src/dashboard/components/layout/role-route';
import { Sidebar } from '../src/dashboard/components/layout/sidebar';
import { Topbar } from '../src/dashboard/components/layout/topbar';
import type { CharitableOrganization, Club, User } from '../src/dashboard/lib/api';

const originalAdapter = http.defaults.adapter;

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  http.defaults.adapter = originalAdapter;
  localStorage.clear();
});

function renderWithProviders(ui: React.ReactNode, initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('DashboardLogin', () => {
  it('submits credentials and redirects after signing in', async () => {
    const user = userEvent.setup();
    http.defaults.adapter = async (config) => ({
      data: {
        message: 'ok',
        token: 'dash-token',
        user: { id: 1, username: 'admin', email: 'admin@feup.pt', country: 'PT', role: 'ADMIN' },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });

    renderWithProviders(
      <Routes>
        <Route path="/dashboard/login" element={<DashboardLogin />} />
        <Route path="/" element={<h1>Dashboard home</h1>} />
      </Routes>,
      ['/dashboard/login']
    );

    await user.type(screen.getByLabelText('Email'), 'admin@feup.pt');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Dashboard home' })).toBeInTheDocument();
  });

  it('shows an error alert when sign-in fails', async () => {
    const user = userEvent.setup();
    http.defaults.adapter = async (config) => {
      throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
        data: { message: 'Invalid email or password' },
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
      });
    };

    renderWithProviders(<DashboardLogin />);

    await user.type(screen.getByLabelText('Email'), 'bad@feup.pt');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});

describe('Users admin page, table, and dialogs', () => {
  it('lists, filters by role, creates, edits, and deletes users', async () => {
    const user = userEvent.setup();
    let usersList: User[] = [
      {
        id: 1,
        username: 'ana',
        email: 'ana@feup.pt',
        country: 'PT',
        role: 'BUYER',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 2,
        username: 'benfica',
        email: 'club@slb.pt',
        country: 'PT',
        role: 'CLUB',
        createdAt: '2026-01-02T00:00:00Z',
      },
    ];
    const requestedParams: Array<Record<string, unknown>> = [];

    http.defaults.adapter = async (config) => {
      const url = config.url ?? '';
      const method = (config.method ?? 'get').toLowerCase();

      if (url === '/admin/users' && method === 'get') {
        requestedParams.push(config.params ?? {});
        const roleFilter = config.params?.role;
        const items = roleFilter ? usersList.filter((u) => u.role === roleFilter) : usersList;
        return { data: { items, page: 1, limit: 10, total: items.length }, status: 200, statusText: 'OK', headers: {}, config };
      }
      if (url === '/admin/users' && method === 'post') {
        const body = JSON.parse(String(config.data));
        const created: User = { id: 3, ...body, createdAt: '2026-02-01T00:00:00Z' };
        usersList = [...usersList, created];
        return { data: created, status: 201, statusText: 'Created', headers: {}, config };
      }
      if (url === '/admin/users/1' && method === 'patch') {
        const body = JSON.parse(String(config.data));
        usersList = usersList.map((u) => (u.id === 1 ? { ...u, ...body } : u));
        return { data: usersList[0], status: 200, statusText: 'OK', headers: {}, config };
      }
      if (url === '/admin/users/1' && method === 'delete') {
        usersList = usersList.filter((u) => u.id !== 1);
        return { data: null, status: 204, statusText: 'No Content', headers: {}, config };
      }
      return { data: {}, status: 404, statusText: 'Not Found', headers: {}, config };
    };

    renderWithProviders(<Users />);

    expect(await screen.findByText('ana@feup.pt')).toBeInTheDocument();
    expect(screen.getByText('club@slb.pt')).toBeInTheDocument();
    expect(screen.getByText('1–2 of 2')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Filter by role'), 'CLUB');
    await waitFor(() => {
      expect(screen.queryByText('ana@feup.pt')).toBeNull();
      expect(screen.getByText('club@slb.pt')).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText('Filter by role'), '');
    expect(await screen.findByText('ana@feup.pt')).toBeInTheDocument();

    // Create user
    await user.click(screen.getByRole('button', { name: 'Add user' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Username'), 'carlos');
    await user.type(within(dialog).getByLabelText('Email'), 'carlos@feup.pt');
    await user.type(within(dialog).getByLabelText('Password'), 'secret123');
    await user.selectOptions(within(dialog).getByLabelText('Country'), 'PT');
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }));

    expect(await screen.findByText('carlos@feup.pt')).toBeInTheDocument();

    // Edit first user
    await user.click(screen.getAllByRole('button', { name: 'Edit user' })[0]);
    const editDialog = await screen.findByRole('dialog');
    const usernameInput = within(editDialog).getByLabelText('Username');
    await user.clear(usernameInput);
    await user.type(usernameInput, 'ana-updated');
    await user.click(within(editDialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('ana-updated')).toBeInTheDocument();

    // Delete first user
    await user.click(screen.getAllByRole('button', { name: 'Delete user' })[0]);
    const deleteDialog = await screen.findByRole('dialog');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(screen.queryByText('ana-updated')).toBeNull();
    });
  });

  it('shows an error box with Try again when loading users fails', async () => {
    http.defaults.adapter = async (config) => {
      throw new AxiosError('Server Error', 'ERR_BAD_RESPONSE', config, undefined, {
        data: { message: 'Database unavailable' },
        status: 500,
        statusText: 'Internal Server Error',
        headers: {},
        config,
      });
    };

    renderWithProviders(<Users />);

    expect(await screen.findByText('Couldn’t load users')).toBeInTheDocument();
    expect(screen.getByText('Database unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('CharitableOrganizations admin page, table, and dialogs', () => {
  it('lists, creates, edits, and removes charitable organizations', async () => {
    const user = userEvent.setup();
    let orgs: CharitableOrganization[] = [
      {
        id: 1,
        name: 'Kick It Out',
        description: 'Equality in football',
        logoUrl: null,
        country: 'GB',
        verified: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    http.defaults.adapter = async (config) => {
      const url = config.url ?? '';
      const method = (config.method ?? 'get').toLowerCase();

      if (url === '/admin/charitable-organizations' && method === 'get') {
        return { data: { items: orgs, page: 1, limit: 10, total: orgs.length }, status: 200, statusText: 'OK', headers: {}, config };
      }
      if (url === '/admin/charitable-organizations' && method === 'post') {
        const body = JSON.parse(String(config.data));
        const created: CharitableOrganization = {
          id: 2,
          name: body.name,
          description: body.description ?? '',
          logoUrl: body.logoUrl ?? null,
          country: body.country ?? '',
          verified: Boolean(body.verified),
          createdAt: '2026-02-01T00:00:00Z',
          updatedAt: '2026-02-01T00:00:00Z',
        };
        orgs = [...orgs, created];
        return { data: { organization: created }, status: 201, statusText: 'Created', headers: {}, config };
      }
      if (url === '/admin/charitable-organizations/1' && method === 'patch') {
        const body = JSON.parse(String(config.data));
        orgs = orgs.map((o) => (o.id === 1 ? { ...o, ...body } : o));
        return { data: { organization: orgs[0] }, status: 200, statusText: 'OK', headers: {}, config };
      }
      if (url === '/admin/charitable-organizations/1' && method === 'delete') {
        orgs = orgs.filter((o) => o.id !== 1);
        return { data: null, status: 204, statusText: 'No Content', headers: {}, config };
      }
      return { data: {}, status: 404, statusText: 'Not Found', headers: {}, config };
    };

    renderWithProviders(<CharitableOrganizations />);

    expect(await screen.findByText('Kick It Out')).toBeInTheDocument();

    // Create organization
    await user.click(screen.getByRole('button', { name: 'Add organization' }));
    const createDialog = await screen.findByRole('dialog');
    await user.type(within(createDialog).getByLabelText('Name'), 'Play for All');
    await user.type(within(createDialog).getByLabelText('Description'), 'Youth sport access');
    await user.selectOptions(within(createDialog).getByLabelText('Country'), 'PT');
    await user.click(within(createDialog).getByRole('checkbox'));
    await user.click(within(createDialog).getByRole('button', { name: 'Add organization' }));

    expect(await screen.findByText('Play for All')).toBeInTheDocument();

    // Edit first organization
    await user.click(screen.getAllByRole('button', { name: 'Edit charitable organization' })[0]);
    const editDialog = await screen.findByRole('dialog');
    const nameInput = within(editDialog).getByLabelText('Name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Kick It Out UK');
    await user.click(within(editDialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Kick It Out UK')).toBeInTheDocument();

    // Delete first organization
    await user.click(screen.getAllByRole('button', { name: 'Deactivate charitable organization' })[0]);
    const deleteDialog = await screen.findByRole('dialog');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() => {
      expect(screen.queryByText('Kick It Out UK')).toBeNull();
    });
  });
});

describe('ClubsTable', () => {
  it('renders clubs and invokes status changes while respecting disabled states', async () => {
    const user = userEvent.setup();
    const onChangeStatus = mock();
    const clubs: Club[] = [
      {
        id: 1,
        slug: 'sc-farense',
        name: 'SC Farense',
        description: 'Algarve',
        status: 'pending',
        logoUrl: null,
        createdAt: '2026-01-01T00:00:00Z',
        user: { id: 10, username: 'farense', email: 'club@farense.pt', country: 'PT' },
        _count: { listings: 3 },
      },
      {
        id: 2,
        slug: 'sl-benfica',
        name: 'SL Benfica',
        description: 'Lisbon',
        status: 'approved',
        logoUrl: '/images/clubs/sl-benfica.svg',
        createdAt: '2026-01-01T00:00:00Z',
        user: null,
        _count: { listings: 5 },
      },
    ];

    render(<ClubsTable data={clubs} onChangeStatus={onChangeStatus} />);

    expect(screen.getByText('SC Farense')).toBeInTheDocument();
    expect(screen.getByText('/sc-farense')).toBeInTheDocument();
    expect(screen.getByText('farense')).toBeInTheDocument();
    expect(screen.getByText('approved')).toBeInTheDocument();

    const approveBenfica = screen.getByRole('button', { name: 'Approve SL Benfica' });
    expect(approveBenfica).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Approve SC Farense' }));
    expect(onChangeStatus).toHaveBeenCalledWith(clubs[0], 'approved');

    await user.click(screen.getByRole('button', { name: 'Reject SL Benfica' }));
    expect(onChangeStatus).toHaveBeenCalledWith(clubs[1], 'rejected');
  });

  it('shows empty state when no clubs match', () => {
    render(<ClubsTable data={[]} onChangeStatus={mock()} />);
    expect(screen.getByText('No clubs found.')).toBeInTheDocument();
  });
});

describe('Sales dashboard page', () => {
  it('displays summary metrics, filters by status, and handles errors', async () => {
    const user = userEvent.setup();
    let fail = false;
    const requestedStatuses: Array<string | undefined> = [];

    http.defaults.adapter = async (config) => {
      if (fail) {
        throw new AxiosError('Error', 'ERR_BAD_RESPONSE', config, undefined, {
          data: { error: 'no_club' },
          status: 403,
          statusText: 'Forbidden',
          headers: {},
          config: { headers: new AxiosHeaders() },
        });
      }
      requestedStatuses.push(config.params?.status);
      return {
        data: {
          items: [
            {
              id: 'sale-1',
              status: 'completed',
              listingId: 5,
              itemName: 'Match Shirt',
              images: [],
              finalPrice: 320,
              currency: 'eur',
              buyerUsername: 'ana',
              buyerEmail: 'ana@feup.pt',
              cancellationReason: null,
              paymentStatus: 'paid',
              auctionEndsAt: '2026-05-01T12:00:00Z',
              completedAt: '2026-05-01T13:00:00Z',
              cancelledAt: null,
              date: '2026-05-01T13:00:00Z',
            },
          ],
          total: 1,
          summary: { completedCount: 2, cancelledCount: 1, totalRevenue: 540 },
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    renderWithProviders(<Sales />);

    expect(await screen.findByText('Match Shirt')).toBeInTheDocument();
    expect(screen.getByText('€540.00')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Filter by sale status'), 'cancelled');
    await waitFor(() => {
      expect(requestedStatuses).toContain('cancelled');
    });

    fail = true;
    await user.selectOptions(screen.getByLabelText('Filter by sale status'), 'completed');
    expect(await screen.findByText('Couldn’t load your sales')).toBeInTheDocument();
    expect(screen.getByText('Your account has no club.')).toBeInTheDocument();
  });
});

describe('Overview page', () => {
  it('renders stat cards and recent orders', () => {
    render(<Overview />);

    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText('Total revenue')).toBeInTheDocument();
    expect(screen.getByText('$45,231')).toBeInTheDocument();
    expect(screen.getByText('Recent orders')).toBeInTheDocument();
    expect(screen.getByText('Olivia Martin')).toBeInTheDocument();
  });
});

describe('ImagePicker', () => {
  it('validates file types/sizes, adds valid files, and removes existing/new images', async () => {
    const onChange = mock();
    const { container, rerender } = render(
      <ImagePicker
        label="Item photos"
        existing={['/uploads/existing-1.png']}
        value={EMPTY_SELECTION}
        onChange={onChange}
      />
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    const badFile = new File(['hello'], 'doc.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [badFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Only PNG, JPEG or WebP images.');
    expect(onChange).not.toHaveBeenCalled();

    const oversizedFile = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [oversizedFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Each image can be at most 2 MB.');

    const validFile = new File(['img'], 'shirt.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [validFile] } });
    expect(onChange).toHaveBeenCalledWith({ removed: [], added: [validFile] });

    rerender(
      <ImagePicker
        label="Item photos"
        existing={['/uploads/existing-1.png']}
        value={{ removed: [], added: [validFile] }}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
    expect(onChange).toHaveBeenCalledWith({ removed: ['/uploads/existing-1.png'], added: [validFile] });

    fireEvent.click(screen.getByRole('button', { name: 'Remove new image' }));
    expect(onChange).toHaveBeenCalledWith({ removed: [], added: [] });
  });
});

describe('Dashboard route guards and layout chrome', () => {
  it('homePathFor maps roles to their landing path', () => {
    expect(homePathFor('ADMIN')).toBe('/dashboard');
    expect(homePathFor('CLUB')).toBe('/dashboard/listings');
    expect(homePathFor('BUYER')).toBe('/');
    expect(homePathFor(undefined)).toBe('/');
  });

  it('ProtectedRoute redirects unauthenticated users to /dashboard/login', () => {
    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard/secret" element={<h1>Secret</h1>} />
        </Route>
        <Route path="/dashboard/login" element={<h1>Login screen</h1>} />
      </Routes>,
      ['/dashboard/secret']
    );

    expect(screen.getByRole('heading', { name: 'Login screen' })).toBeInTheDocument();
  });

  it('RoleRoute allows permitted roles and redirects others', () => {
    saveSession({
      token: 'tok',
      user: { id: 1, username: 'club', email: 'c@feup.pt', country: 'PT', role: 'CLUB' },
    });

    renderWithProviders(
      <Routes>
        <Route element={<RoleRoute allow={['ADMIN']} />}>
          <Route path="/dashboard/users" element={<h1>Admin users</h1>} />
        </Route>
        <Route path="/dashboard/listings" element={<h1>Club home</h1>} />
      </Routes>,
      ['/dashboard/users']
    );

    expect(screen.getByRole('heading', { name: 'Club home' })).toBeInTheDocument();
  });

  it('Sidebar shows role-specific links and Topbar toggles theme and signs out', async () => {
    const user = userEvent.setup();
    saveSession({
      token: 'tok',
      user: { id: 1, username: 'admin', email: 'a@feup.pt', country: 'PT', role: 'ADMIN' },
    });

    const onClose = mock();
    const onMenuClick = mock();

    renderWithProviders(
      <>
        <Topbar onMenuClick={onMenuClick} />
        <Sidebar open={true} onClose={onClose} />
      </>
    );

    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByText('Charities')).toBeInTheDocument();
    expect(screen.queryByText('My listings')).toBeNull();
    expect(screen.getByText('admin')).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Toggle theme' }));
    expect(document.body.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(localStorage.getItem('auth')).toBeNull();
  });
});
