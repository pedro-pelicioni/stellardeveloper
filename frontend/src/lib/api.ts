import { authStorage } from '@/utils/authStorage';

const API_URL = import.meta.env.VITE_API_URL || '/api';

// Single in-flight refresh shared across concurrent 401s.
let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data?.success && data?.data?.token) {
      authStorage.setToken(data.data.token);
      return data.data.token;
    }
    return null;
  } catch {
    return null;
  }
}

function getRefreshedToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

function redirectToLogin(): void {
  authStorage.clear();
  if (window.location.pathname !== '/login') window.location.href = '/login';
}

class ApiClient {
  private baseUrl = API_URL;

  private authHeader(): Record<string, string> {
    const token = authStorage.getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  private async fetchWithRefresh(url: string, options: RequestInit): Promise<Response> {
    const response = await fetch(url, { ...options, credentials: 'include' });
    if (response.status === 401 && !url.includes('/auth/refresh')) {
      const newToken = await getRefreshedToken();
      if (newToken) {
        const headers = { ...(options.headers as Record<string, string>), Authorization: `Bearer ${newToken}` };
        return fetch(url, { ...options, headers, credentials: 'include' });
      }
      redirectToLogin();
      throw new Error('Session expired');
    }
    return response;
  }

  async get(endpoint: string) {
    const response = await this.fetchWithRefresh(`${this.baseUrl}${endpoint}`, {
      headers: { 'Content-Type': 'application/json', ...this.authHeader() },
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || response.statusText);
    return response.json();
  }

  async post(endpoint: string, data: unknown) {
    const response = await this.fetchWithRefresh(`${this.baseUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...this.authHeader() },
      body: JSON.stringify(data),
    });
    if (response.status === 204) return null;
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || response.statusText);
    return body;
  }
}

export const api = new ApiClient();
