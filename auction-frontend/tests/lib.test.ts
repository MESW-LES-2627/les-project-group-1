import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import { API_URL } from '../src/lib/api';
import { assetUrl } from '../src/lib/assets';
import { clearSession, loadSession, saveSession, type Session } from '../src/lib/auth-storage';
import { getErrorMessage, http } from '../src/lib/http';
import { cn, flagEmoji } from '../src/lib/utils';
import { getClubErrorMessage } from '../src/dashboard/lib/club-errors';
import { resizeToAvatar } from '../src/profile/image';

const sampleSession: Session = {
  token: 'jwt-123',
  user: {
    id: 1,
    username: 'ana',
    email: 'ana@feup.pt',
    country: 'PT',
    role: 'BUYER',
  },
};

describe('auth-storage', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('saves, loads, and clears a session', () => {
    expect(loadSession()).toBeNull();

    saveSession(sampleSession);
    expect(loadSession()).toEqual(sampleSession);

    clearSession();
    expect(loadSession()).toBeNull();
  });

  it('returns null when stored auth JSON is invalid', () => {
    localStorage.setItem('auth', '{invalid-json');
    expect(loadSession()).toBeNull();
  });
});

describe('assetUrl', () => {
  it('prefixes /uploads/ paths with API_URL', () => {
    expect(assetUrl('/uploads/logos/club.png')).toBe(`${API_URL}/uploads/logos/club.png`);
  });

  it('leaves frontend /images/ paths unchanged and handles empty values', () => {
    expect(assetUrl('/images/hero.svg')).toBe('/images/hero.svg');
    expect(assetUrl(null)).toBeUndefined();
    expect(assetUrl(undefined)).toBeUndefined();
    expect(assetUrl('')).toBeUndefined();
  });
});

describe('lib/utils', () => {
  it('merges tailwind classes with cn', () => {
    const isHidden = false;
    expect(cn('px-2 py-1', 'px-4', isHidden && 'hidden')).toBe('py-1 px-4');
  });

  it('renders country flag emojis and fallback', () => {
    expect(flagEmoji('pt')).toBe('🇵🇹');
    expect(flagEmoji('')).toBe('🏳️');
    expect(flagEmoji('USA')).toBe('🏳️');
  });
});

describe('http client and getErrorMessage', () => {
  const originalAdapter = http.defaults.adapter;
  const originalAssign = window.location.assign;

  beforeEach(() => localStorage.clear());

  afterEach(() => {
    http.defaults.adapter = originalAdapter;
    window.location.assign = originalAssign;
    localStorage.clear();
  });

  it('extracts readable messages from Axios errors and falls back for unknown errors', () => {
    const serverError = new AxiosError(
      'Bad Request',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        data: { message: 'Email already taken' },
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: { headers: new AxiosHeaders() },
      }
    );
    expect(getErrorMessage(serverError)).toBe('Email already taken');

    const emptyServerError = new AxiosError(
      'Server Error',
      'ERR_BAD_RESPONSE',
      undefined,
      undefined,
      {
        data: {},
        status: 500,
        statusText: 'Internal Server Error',
        headers: {},
        config: { headers: new AxiosHeaders() },
      }
    );
    expect(getErrorMessage(emptyServerError, 'Custom fallback')).toBe('Custom fallback');

    const networkError = new AxiosError('Network Error', 'ERR_NETWORK');
    expect(getErrorMessage(networkError)).toBe("Can't reach the server.");

    expect(getErrorMessage(new Error('boom'), 'Fallback text')).toBe('Fallback text');
  });

  it('attaches Authorization header when a session exists', async () => {
    saveSession(sampleSession);
    let capturedAuth: unknown;
    http.defaults.adapter = async (config) => {
      capturedAuth = config.headers?.Authorization;
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    await http.get('/users/me');
    expect(capturedAuth).toBe('Bearer jwt-123');
  });

  it('clears session and redirects on 401 for non-login requests, but keeps session on /auth/login', async () => {
    const assignMock = mock();
    window.location.assign = assignMock as unknown as typeof window.location.assign;

    saveSession(sampleSession);
    http.defaults.adapter = async (config) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        {
          data: { message: 'Invalid credentials' },
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
        }
      );
    };

    await expect(http.post('/auth/login', { email: 'a@b.pt', password: 'x' })).rejects.toThrow();
    expect(loadSession()).toEqual(sampleSession);
    expect(assignMock).not.toHaveBeenCalled();

    await expect(http.get('/admin/users')).rejects.toThrow();
    expect(loadSession()).toBeNull();
    expect(assignMock).toHaveBeenCalledWith('/login');
  });
});

describe('getClubErrorMessage', () => {
  const axiosErrorWith = (data: unknown, status = 400) =>
    new AxiosError('Error', 'ERR_BAD_REQUEST', undefined, undefined, {
      data,
      status,
      statusText: 'Bad Request',
      headers: {},
      config: { headers: new AxiosHeaders() },
    });

  it('formats incomplete_listing missing fields', () => {
    const err = axiosErrorWith({
      error: 'incomplete_listing',
      missing: ['startingPrice', 'auctionEndsAt', 'images'],
    });
    expect(getClubErrorMessage(err)).toBe(
      'To submit for verification, add a starting price, an auction end date in the future, at least one photo.'
    );
  });

  it('maps known club error codes and passes through sentence errors', () => {
    expect(getClubErrorMessage(axiosErrorWith({ error: 'title_taken' }))).toBe(
      'A listing with this title already exists. Choose another title.'
    );
    expect(getClubErrorMessage(axiosErrorWith({ error: 'Custom sentence from server.' }))).toBe(
      'Custom sentence from server.'
    );
  });

  it('falls back to getErrorMessage for non-club errors', () => {
    expect(getClubErrorMessage(new Error('other'), 'Default fallback')).toBe('Default fallback');
    expect(axios.isAxiosError(new Error('other'))).toBe(false);
  });
});

describe('resizeToAvatar', () => {
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;

  afterEach(() => {
    globalThis.createImageBitmap = originalCreateImageBitmap;
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    HTMLCanvasElement.prototype.toDataURL = originalToDataURL;
  });

  it('center-crops the image onto a square canvas and exports JPEG data URL', async () => {
    const close = mock();
    const fillRect = mock();
    const drawImage = mock();
    const bitmap = { width: 400, height: 200, close };

    globalThis.createImageBitmap = mock(async () => bitmap as unknown as ImageBitmap);
    HTMLCanvasElement.prototype.getContext = mock(
      () => ({ fillStyle: '', fillRect, drawImage }) as unknown as RenderingContext
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.toDataURL = mock(() => 'data:image/jpeg;base64,resized');

    const file = new File(['abc'], 'avatar.png', { type: 'image/png' });
    const result = await resizeToAvatar(file, 128);

    expect(result).toBe('data:image/jpeg;base64,resized');
    expect(fillRect).toHaveBeenCalledWith(0, 0, 128, 128);
    expect(drawImage).toHaveBeenCalledWith(bitmap, 100, 0, 200, 200, 0, 0, 128, 128);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('closes the bitmap and throws when 2d canvas context is unavailable', async () => {
    const close = mock();
    globalThis.createImageBitmap = mock(async () => ({ width: 100, height: 100, close }) as unknown as ImageBitmap);
    HTMLCanvasElement.prototype.getContext = mock(() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    const file = new File(['abc'], 'avatar.png', { type: 'image/png' });
    await expect(resizeToAvatar(file)).rejects.toThrow('canvas_unavailable');
    expect(close).toHaveBeenCalledTimes(1);
  });
});
