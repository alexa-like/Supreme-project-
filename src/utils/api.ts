const BACKEND_URL_STORAGE_KEY = 'sts_backend_url';

export function normalizeBackendUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

const ENV_API_BASE = normalizeBackendUrl(import.meta.env.VITE_API_BASE_URL ?? '');

export function hasBakedBackendUrl(): boolean {
  return Boolean(ENV_API_BASE);
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  if (typeof cap?.isNativePlatform === 'function') {
    return Boolean(cap.isNativePlatform());
  }
  return (
    window.location.protocol === 'capacitor:' ||
    (Boolean(cap) && window.location.hostname === 'localhost')
  );
}

export function getSavedBackendUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeBackendUrl(window.localStorage.getItem(BACKEND_URL_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function setSavedBackendUrl(url: string): string {
  const normalized = normalizeBackendUrl(url);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(BACKEND_URL_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(BACKEND_URL_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return normalized;
}

export function getApiBaseUrl(): string {
  const saved = getSavedBackendUrl();
  if (saved) return saved;
  return ENV_API_BASE;
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function mediaUrl(path: string): string {
  if (!path) return path;
  if (/^(?:https?:|data:|blob:)/i.test(path)) {
    return path;
  }
  if (path.startsWith('/uploads/')) {
    return apiUrl(path);
  }
  return path;
}

export async function testBackendHealth(candidateUrl: string): Promise<{
  ok: boolean;
  normalizedUrl: string;
  error?: string;
}> {
  const normalizedUrl = normalizeBackendUrl(candidateUrl);
  if (!normalizedUrl) {
    return { ok: false, normalizedUrl: '', error: 'Enter your live Vercel site URL.' };
  }
  try {
    const parsed = new URL(normalizedUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, normalizedUrl, error: 'URL must start with https://' };
    }
  } catch {
    return { ok: false, normalizedUrl, error: 'Enter a valid URL (e.g. https://your-site.vercel.app).' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`${normalizedUrl}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, normalizedUrl, error: `Server responded with HTTP ${res.status}.` };
    }
    const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    if (!data?.ok) {
      return { ok: false, normalizedUrl, error: 'URL did not return a valid Supreme Talented API response.' };
    }
    return { ok: true, normalizedUrl };
  } catch (err) {
    return {
      ok: false,
      normalizedUrl,
      error: err instanceof Error ? err.message : 'Unable to connect to this server URL.',
    };
  } finally {
    clearTimeout(timer);
  }
}

let fetchInterceptorInstalled = false;

export function installApiFetchInterceptor(): void {
  if (fetchInterceptorInstalled || typeof window === 'undefined') {
    return;
  }
  fetchInterceptorInstalled = true;

  try {
    const ownDesc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (ownDesc && ownDesc.configurable === false && !ownDesc.writable) {
      return;
    }

    const originalFetch = window.fetch.bind(window);
    const wrappedFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const base = getApiBaseUrl();
      if (!base) {
        return originalFetch(input, init);
      }

      if (typeof input === 'string' && (input.startsWith('/api') || input.startsWith('/uploads/'))) {
        return originalFetch(apiUrl(input), init);
      }

      if (input instanceof URL && (input.pathname.startsWith('/api') || input.pathname.startsWith('/uploads/'))) {
        return originalFetch(apiUrl(`${input.pathname}${input.search}`), init);
      }

      if (input instanceof Request) {
        try {
          const reqUrl = new URL(input.url);
          if (
            reqUrl.origin === window.location.origin &&
            (reqUrl.pathname.startsWith('/api') || reqUrl.pathname.startsWith('/uploads/'))
          ) {
            const rewritten = new Request(apiUrl(`${reqUrl.pathname}${reqUrl.search}`), input);
            return originalFetch(rewritten, init);
          }
        } catch {
          // Ignore invalid Request URL
        }
      }

      return originalFetch(input, init);
    };

    Object.defineProperty(window, 'fetch', {
      value: wrappedFetch,
      writable: true,
      configurable: true,
    });
  } catch {
    // Fallback: environments where window.fetch is read-only/getter-only still resolve via explicit apiUrl(...) calls
  }
}
