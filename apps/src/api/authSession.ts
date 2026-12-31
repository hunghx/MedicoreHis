import type { NavPage } from '../types';

const SESSION_KEY = 'medicore_session';
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export interface StoredSession {
  userId: string;
  activePage: NavPage;
  accessToken?: string;
  refreshToken?: string;
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

export async function refreshTokensWithBackend(): Promise<{
  accessToken: string;
  refreshToken: string;
} | null> {
  const session = loadSession();
  if (!session?.refreshToken) return null;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.accessToken || !data?.refreshToken) return null;
    saveSession({
      ...session,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    return { accessToken: data.accessToken, refreshToken: data.refreshToken };
  } catch {
    return null;
  }
}

export async function loginWithBackend(
  username: string,
  password: string
): Promise<{ accessToken: string; refreshToken: string } | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.accessToken || !data?.refreshToken) return null;
    return { accessToken: data.accessToken, refreshToken: data.refreshToken };
  } catch {
    return null;
  }
}

export async function logoutWithBackend(refreshToken?: string, accessToken?: string): Promise<void> {
  const session = loadSession();
  const resolvedRefresh = refreshToken ?? session?.refreshToken;
  const resolvedAccess = accessToken ?? session?.accessToken;
  if (!resolvedRefresh && !resolvedAccess) return;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (resolvedAccess) {
      headers.Authorization = `Bearer ${resolvedAccess}`;
    }
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ refreshToken: resolvedRefresh ?? null }),
    });
  } catch {
    // Ignore network errors on logout
  }
}

/**
 * Authenticated fetch wrapper with automatic Access Token refresh on 401.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const session = loadSession();
  const headers = new Headers(init.headers);
  if (session?.accessToken) {
    headers.set('Authorization', `Bearer ${session.accessToken}`);
  }
  const res = await fetch(`${API_BASE}${input}`, { ...init, headers });
  if (res.status !== 401) return res;

  const refreshed = await refreshTokensWithBackend();
  if (!refreshed) return res;

  headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
  return fetch(`${API_BASE}${input}`, { ...init, headers });
}
