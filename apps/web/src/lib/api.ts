const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('gbf_access_token');
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('gbf_refresh_token');
}

export function setTokens(accessToken: string, refreshToken: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('gbf_access_token', accessToken);
  localStorage.setItem('gbf_refresh_token', refreshToken);
}

export function clearTokens(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('gbf_access_token');
  localStorage.removeItem('gbf_refresh_token');
}

async function refreshAccessToken(): Promise<string | null> {
  const rt = getRefreshToken();
  if (!rt) return null;
  try {
    const resp = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!resp.ok) {
      clearTokens();
      return null;
    }
    const json = await resp.json();
    if (json?.data?.tokens?.accessToken) {
      setTokens(json.data.tokens.accessToken, json.data.tokens.refreshToken);
      return json.data.tokens.accessToken;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<{ data: T; meta?: Record<string, unknown> }> {
  const token = getAccessToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (resp.status === 401 && retryOn401 && getRefreshToken()) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      return apiRequest<T>(path, options, false);
    }
  }

  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!resp.ok) {
      throw new ApiError(resp.status, 'HTTP_ERROR', `Request failed with status ${resp.status}`);
    }
    return { data: (await resp.blob()) as unknown as T };
  }

  const json = await resp.json();
  if (!resp.ok || json.success === false) {
    throw new ApiError(
      resp.status,
      json?.error?.code || 'API_ERROR',
      json?.error?.message || 'API request failed',
      json?.error?.details
    );
  }
  return { data: json.data as T, meta: json.meta };
}

export async function apiDownload(path: string, options: RequestInit = {}): Promise<Blob> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const resp = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!resp.ok) {
    throw new ApiError(resp.status, 'DOWNLOAD_ERROR', 'Failed to download file');
  }
  return resp.blob();
}
