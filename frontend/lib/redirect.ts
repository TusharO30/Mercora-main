/** Only same-site relative redirects. `?redirect=https://evil.example` or `//evil.example` would otherwise be an open redirect. */
export function safeRedirect(target: string | null | undefined, fallback = '/products'): string {
  if (!target) return fallback;
  if (!target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return fallback;
  return target;
}
