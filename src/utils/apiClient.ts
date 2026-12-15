import { getAccessToken } from './supabaseClient';

export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim();
  return raw.replace(/\/+$/, '');
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const baseUrl = getApiBaseUrl();
  const url = path.startsWith('http') ? path : `${baseUrl}${path}`;
  const token = await getAccessToken();

  const headers = new Headers(init.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  return fetch(url, {
    ...init,
    headers,
    credentials: 'include'
  });
}

export async function buildSseUrl(path: string): Promise<string> {
  const baseUrl = getApiBaseUrl();
  const full = path.startsWith('http') ? path : `${baseUrl}${path}`;
  const token = await getAccessToken();
  if (!token) return full;

  const sep = full.includes('?') ? '&' : '?';
  return `${full}${sep}token=${encodeURIComponent(token)}`;
}
