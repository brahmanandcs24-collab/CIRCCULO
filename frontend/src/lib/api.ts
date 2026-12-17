import axios, { AxiosError } from 'axios';
import * as SecureStore from 'expo-secure-store';

// Android emulator reaches the host machine at 10.0.2.2; physical devices need your LAN IP.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:5000/api';

export const TOKEN_KEY = 'circulo_token';

export const api = axios.create({ baseURL: API_URL, timeout: 20000 });

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

let memoryToken: string | null = null;
export const setToken = (t: string | null) => { memoryToken = t; };

api.interceptors.request.use((config) => {
  if (memoryToken) config.headers.Authorization = `Bearer ${memoryToken}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    // Expired/revoked token or suspended account: drop the session.
    if (error.response?.status === 401 && memoryToken) {
      memoryToken = null;
      await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
      onUnauthorized?.();
    }
    return Promise.reject(error);
  }
);

/** Turn any thrown error into a readable message. */
export function errorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const err = e as AxiosError<{ message?: string }>;
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === 'ECONNABORTED') return 'The server took too long to respond.';
  if (err?.message === 'Network Error') return `Cannot reach the server at ${API_URL}. Check your connection and API URL.`;
  return fallback;
}

/** Upload local image URIs to Cloudinary through the API; returns hosted URLs. */
export async function uploadImages(uris: string[], kind: 'product' | 'avatar' = 'product'): Promise<string[]> {
  const form = new FormData();
  uris.forEach((uri, i) => {
    const ext = (uri.split('.').pop() || 'jpg').toLowerCase().replace('jpeg', 'jpg');
    const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    // React Native's FormData accepts { uri, name, type } file descriptors.
    form.append('images', { uri, name: `photo-${Date.now()}-${i}.${ext}`, type } as unknown as Blob);
  });
  const res = await api.post<{ urls: string[] }>(`/uploads?kind=${kind}`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
    transformRequest: (d) => d,
  });
  return res.data.urls;
}
