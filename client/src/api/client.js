import axios from 'axios';

const TOKEN_KEY = 'opspilot_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/**
 * Normalises every failure into { status, code, message, details } so pages
 * never have to dig through axios error shapes.
 */
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status ?? 0;
    const apiError = err.response?.data?.error;
    const normalised = {
      status,
      code: apiError?.code || (status === 0 ? 'NETWORK_ERROR' : 'ERROR'),
      message:
        apiError?.message ||
        (status === 0 ? 'Cannot reach the server. It may be waking up — try again in a few seconds.' : 'Something went wrong'),
      details: apiError?.details || [],
    };
    if (status === 401 && tokenStore.get()) {
      tokenStore.clear();
      window.dispatchEvent(new Event('opspilot:logout'));
    }
    return Promise.reject(normalised);
  }
);

export default api;
