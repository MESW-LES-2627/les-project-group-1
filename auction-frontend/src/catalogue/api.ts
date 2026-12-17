import { useEffect, useState } from 'react';
import { API_URL } from '../lib/api';

/**
 * Catalogue API helpers
 *
 * Uses the shared backend URL and provides a small hook to fetch JSON data
 * with loading and error state.
 */

interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: string;
}

// Fetches `path` from the backend and refetches whenever the path changes.
export function useApi<T>(path: string): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({ data: null, loading: true, error: '' });

  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true, error: '' }));

    fetch(`${API_URL}${path}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(response.status === 404 ? 'Not found' : `Request failed with status ${response.status}`);
        }
        return response.json() as Promise<T>;
      })
      .then((data) => setState({ data, loading: false, error: '' }))
      .catch((error: Error) => {
        if (error.name === 'AbortError') return;
        setState({ data: null, loading: false, error: error.message });
      });

    return () => controller.abort();
  }, [path]);

  return state;
}

// The logged-in club's approval status, fetched fresh from the API when a club is logged in.
// A missing status in an unexpected response falls back to the stored one (or "approved") so the
// backend remains the source of truth for permissions.
export function useClubStatus(token: string | undefined, fallback?: string) {
  const [state, setState] = useState<{ status: string | undefined; loading: boolean }>({
    status: fallback,
    loading: Boolean(token),
  });

  useEffect(() => {
    if (!token) {
      setState({ status: fallback, loading: false });
      return;
    }

    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true }));

    fetch(`${API_URL}/api/clubs/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { status?: string } | null) => {
        setState({ status: data?.status ?? fallback ?? 'approved', loading: false });
      })
      .catch((error: Error) => {
        if (error.name === 'AbortError') return;
        setState({ status: fallback ?? 'approved', loading: false });
      });

    return () => controller.abort();
  }, [token, fallback]);

  return state;
}