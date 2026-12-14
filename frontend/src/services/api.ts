import axios from 'axios';
const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const api = axios.create({ baseURL });
export const fileUrl = (name: string) => `${baseURL.replace(/\/api$/, '')}/uploads/${name}`;
api.interceptors.request.use(c => {
  const t = localStorage.getItem('token');
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});
api.interceptors.response.use(r => r, err => {
  if (err.response?.status === 401 && localStorage.getItem('token')) { localStorage.removeItem('token'); location.href = '/login'; }
  return Promise.reject(err);
});
export const errorText = (e: unknown) => (axios.isAxiosError(e) && e.response?.data?.message) || 'Cannot reach the server. Is the backend running?';
