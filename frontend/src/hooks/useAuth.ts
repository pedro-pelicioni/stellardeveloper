/**
 * useAuth — restores the session on mount and exposes the current user.
 *
 * After a reload the in-memory access token is gone, so if we still have a user
 * in localStorage we attempt a silent /auth/refresh using the httpOnly cookie.
 */
import { useEffect, useState } from 'react';
import { authStorage, type StoredUser } from '@/utils/authStorage';
import { passkeyClient } from '@/lib/passkey';

const API_URL = import.meta.env.VITE_API_URL || '/api';

export function useAuth() {
  const [user, setUser] = useState<StoredUser | null>(() => authStorage.getUser());
  const [isLoading, setIsLoading] = useState<boolean>(
    () => !authStorage.isAuthenticated() && authStorage.hasUser()
  );

  useEffect(() => {
    if (authStorage.isAuthenticated() || !authStorage.hasUser()) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && data?.success && data?.data?.token) {
          authStorage.setToken(data.data.token);
          setUser(authStorage.getUser());
        } else if (!cancelled) {
          authStorage.clear();
          setUser(null);
        }
      } catch {
        if (!cancelled) {
          authStorage.clear();
          setUser(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isAuthenticated = authStorage.isAuthenticated() || !!user;

  async function logout() {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(authStorage.getToken() ? { Authorization: `Bearer ${authStorage.getToken()}` } : {}) },
      });
    } catch {
      /* ignore — clear locally regardless */
    }
    authStorage.clear();
    passkeyClient.reset();
    setUser(null);
  }

  return { user, setUser, isAuthenticated, isLoading, logout };
}

export default useAuth;
