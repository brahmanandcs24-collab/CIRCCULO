import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { api, setToken, setUnauthorizedHandler, TOKEN_KEY } from '../lib/api';
import type { User } from '../lib/types';

const ONBOARDED_KEY = 'circulo_onboarded';

interface AuthState {
  user: User | null;
  token: string | null;
  ready: boolean; // true once the stored session has been checked
  onboarded: boolean;
  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; password: string; role: 'customer' | 'owner'; phone?: string; city?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (u: User) => void;
  finishOnboarding: () => Promise<void>;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  ready: false,
  onboarded: false,

  hydrate: async () => {
    try {
      const [token, seen] = await Promise.all([
        SecureStore.getItemAsync(TOKEN_KEY),
        SecureStore.getItemAsync(ONBOARDED_KEY),
      ]);
      set({ onboarded: seen === '1' });
      if (token) {
        setToken(token);
        const { data } = await api.get<{ user: User }>('/auth/me');
        set({ user: data.user, token });
      }
    } catch {
      // Invalid token or API unreachable: continue logged out (interceptor clears 401s).
      if (!get().user) setToken(null);
    } finally {
      set({ ready: true });
    }
  },

  login: async (email, password) => {
    const { data } = await api.post<{ token: string; user: User }>('/auth/login', { email, password });
    await SecureStore.setItemAsync(TOKEN_KEY, data.token);
    setToken(data.token);
    set({ token: data.token, user: data.user });
  },

  register: async (input) => {
    const { data } = await api.post<{ token: string; user: User }>('/auth/register', input);
    await SecureStore.setItemAsync(TOKEN_KEY, data.token);
    setToken(data.token);
    set({ token: data.token, user: data.user });
  },

  logout: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
    setToken(null);
    set({ token: null, user: null });
  },

  refreshUser: async () => {
    const { data } = await api.get<{ user: User }>('/auth/me');
    set({ user: data.user });
  },

  setUser: (user) => set({ user }),

  finishOnboarding: async () => {
    await SecureStore.setItemAsync(ONBOARDED_KEY, '1').catch(() => undefined);
    set({ onboarded: true });
  },
}));

// A 401 from any request logs the user out of the UI as well.
setUnauthorizedHandler(() => useAuth.setState({ token: null, user: null }));
