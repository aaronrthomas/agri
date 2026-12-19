export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/+$/, '');

const TOKEN_KEY = 'agritech_jwt_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { data } = await apiRequestWithMeta<T>(path, opts);
  return data;
}

export async function apiRequestWithMeta<T>(
  path: string,
  opts: RequestOptions = {}
): Promise<{ data: T; totalCount: number | null }> {
  const method = opts.method || 'GET';
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (opts.auth !== false) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Unable to reach server. Please ensure the backend API is running.');
  }

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const errObj = json as { error?: string; details?: unknown } | null;
    if (res.status === 401 && opts.auth !== false && path !== '/api/auth/login') {
      setToken(null);
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.dispatchEvent(new Event('agritech:unauthorized'));
      }
    }
    throw new ApiError(
      res.status,
      errObj?.error || `Request failed (${res.status})`,
      errObj?.details
    );
  }

  const totalHeader = res.headers.get('X-Total-Count');
  return {
    data: json as T,
    totalCount: totalHeader !== null ? Number(totalHeader) : null,
  };
}
