/**
 * Auth storage.
 *
 * SECURITY: the access token lives IN MEMORY (not localStorage) so an XSS payload
 * can't read it. Non-sensitive user data is in localStorage for reload UX. The
 * refresh token is an httpOnly cookie the JS never sees. After a reload the
 * access token is gone, so the app silently calls /auth/refresh to mint a new one.
 */
export interface StoredUser {
  id: number;
  email: string;
  stellarContractId?: string;
}

const USER_KEY = 'passkey_sdk_user';

let accessToken: string | null = null;

export const authStorage = {
  getToken(): string | null {
    return accessToken;
  },
  setToken(token: string): void {
    accessToken = token;
  },
  getUser(): StoredUser | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredUser;
    } catch {
      return null;
    }
  },
  setUser(user: StoredUser): void {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear(): void {
    accessToken = null;
    localStorage.removeItem(USER_KEY);
  },
  isAuthenticated(): boolean {
    return !!accessToken;
  },
  hasUser(): boolean {
    return !!localStorage.getItem(USER_KEY);
  },
};

export default authStorage;
