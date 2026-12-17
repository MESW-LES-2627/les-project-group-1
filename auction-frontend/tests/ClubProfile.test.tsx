import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClubProfile } from '../src/components/ClubProfile';
import { renderWithRouter } from './setup/render';

const originalFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

describe('ClubProfile', () => {
  it('loads and displays an approved club with dashboard link and edits profile', async () => {
    const user = userEvent.setup();
    let putBody = '';

    globalThis.fetch = mock(async (_url, init) => {
      if (init?.method === 'PUT') {
        putBody = String(init.body ?? '');
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          name: 'SL Benfica',
          description: 'Historic Lisbon club',
          logoUrl: '',
          slug: 'sl-benfica',
          status: 'approved',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    renderWithRouter(<ClubProfile token="club-token" />);

    expect(screen.getByText('Loading club profile…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'SL Benfica' })).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Slug: /sl-benfica')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'MY AUCTIONS DASHBOARD' })).toHaveAttribute(
      'href',
      '/dashboard/listings'
    );

    await user.clear(screen.getByLabelText('Club Name'));
    await user.type(screen.getByLabelText('Club Name'), 'Benfica SAD');
    await user.click(screen.getByRole('button', { name: 'SAVE CLUB PROFILE' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Club profile saved successfully.');
    expect(JSON.parse(putBody)).toEqual({
      name: 'Benfica SAD',
      description: 'Historic Lisbon club',
      logoUrl: '',
    });
  });

  it('shows pending status without dashboard link and shows error when save fails', async () => {
    const user = userEvent.setup();
    globalThis.fetch = mock(async (_url, init) => {
      if (init?.method === 'PUT') {
        return new Response(JSON.stringify({ error: 'Name too short' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          name: 'SC Farense',
          description: 'Algarve',
          logoUrl: 'https://example.com/logo.svg',
          slug: 'sc-farense',
          status: 'pending',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    renderWithRouter(<ClubProfile token="club-token" />);

    expect(await screen.findByText('Pending Approval')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'MY AUCTIONS DASHBOARD' })).toBeNull();
    expect(screen.getByAltText('SC Farense logo')).toHaveAttribute('src', 'https://example.com/logo.svg');

    await user.click(screen.getByRole('button', { name: 'SAVE CLUB PROFILE' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Name too short');
  });

  it('shows an error alert if loading club profile fails', async () => {
    globalThis.fetch = mock(async () =>
      new Response(JSON.stringify({}), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as unknown as typeof fetch;

    renderWithRouter(<ClubProfile token="club-token" />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Failed to load club profile.');
    });
  });
});
