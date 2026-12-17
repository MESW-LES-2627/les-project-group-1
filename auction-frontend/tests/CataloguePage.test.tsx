import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { cleanup, screen } from '@testing-library/react';
import { CataloguePage } from '../src/catalogue/CataloguePage';
import { renderWithRouter } from './setup/render';

const originalFetch = globalThis.fetch;
let clubStatus = 'approved';

beforeEach(() => {
  localStorage.clear();
  clubStatus = 'approved';
  localStorage.setItem('bidderEmail', 'club@feup.pt');
  localStorage.setItem('bidderUsername', 'club');
  localStorage.setItem('bidderToken', 'club-token');
  localStorage.setItem('bidderRole', 'CLUB');
  localStorage.setItem('bidderClubStatus', clubStatus);

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.endsWith('/api/clubs/me')
      ? { name: 'Test FC', status: clubStatus }
      : url.endsWith('/api/categories')
        ? []
        : [];
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

describe('CataloguePage: new auction button', () => {
  it('shows the button to an approved club', async () => {
    renderWithRouter(<CataloguePage />);

    expect(await screen.findByRole('link', { name: '+ NEW AUCTION' })).toHaveAttribute('href', '/listings/new');
  });

  it('hides the button from a club that has not been approved', async () => {
    clubStatus = 'pending';
    localStorage.setItem('bidderClubStatus', 'pending');
    renderWithRouter(<CataloguePage />);

    await screen.findByText('Memorabilia');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('link', { name: '+ NEW AUCTION' })).toBeNull();
  });
});
