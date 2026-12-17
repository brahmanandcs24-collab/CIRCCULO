import axios, { AxiosError } from 'axios';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api' });
const KEY = 'circulo_admin_token';

export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t: string | null) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));

api.interceptors.request.use((c) => {
  const t = getToken();
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});

let onAuthFail: () => void = () => undefined;
export const setAuthFailHandler = (fn: () => void) => { onAuthFail = fn; };
api.interceptors.response.use((r) => r, (e: AxiosError) => {
  if (e.response?.status === 401 || (e.response?.status === 403 && getToken() && /suspended/i.test(JSON.stringify(e.response.data)))) onAuthFail();
  return Promise.reject(e);
});

export const errMsg = (e: unknown) => {
  const err = e as AxiosError<{ message?: string }>;
  return err.response?.data?.message ?? (err.message === 'Network Error' ? 'Cannot reach the API server' : 'Something went wrong');
};
