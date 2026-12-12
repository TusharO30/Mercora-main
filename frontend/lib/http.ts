'use client';
import { PUBLIC_API_URL } from './site';
import { useAuthStore } from '@/stores/authStore';

/** Browser-side API client (replaces axios: lighter, same behaviour, plus timeout + cancellation). */
export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: unknown) { super(message); this.name = 'ApiError'; }
}
interface Options { params?: Record<string, string | number | boolean | undefined>; body?: unknown; signal?: AbortSignal; timeoutMs?: number; headers?: Record<string, string> }

async function request<T>(method: string, path: string, o: Options = {}): Promise<T> {
  const url = new URL(path, PUBLIC_API_URL);
  for (const [k, v] of Object.entries(o.params ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { Accept: 'application/json', ...o.headers };
  const token = useAuthStore.getState().accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), o.timeoutMs ?? 10_000);
  o.signal?.addEventListener('abort', () => controller.abort(), { once: true });
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: o.body !== undefined ? JSON.stringify(o.body) : undefined, signal: controller.signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new ApiError(0, 'Request timed out. Please try again.');
    throw new ApiError(0, 'Network error. Check your connection and try again.');
  } finally { clearTimeout(timer); }

  const isJson = res.headers.get('content-type')?.includes('json');
  const data = res.status === 204 ? undefined : isJson ? await res.json().catch(() => undefined) : undefined;
  if (!res.ok) {
    if (res.status === 401) useAuthStore.getState().logout(); // a dead token ends the session instead of being re-sent
    const d = data as { message?: string; error?: string } | undefined;
    throw new ApiError(res.status, d?.message || d?.error || `Request failed (${res.status})`, data);
  }
  return data as T;
}
export const http = {
  get: <T>(p: string, o?: Options) => request<T>('GET', p, o),
  post: <T>(p: string, body?: unknown, o?: Options) => request<T>('POST', p, { ...o, body }),
  put: <T>(p: string, body?: unknown, o?: Options) => request<T>('PUT', p, { ...o, body }),
  delete: <T>(p: string, o?: Options) => request<T>('DELETE', p, o),
};
export default http;
