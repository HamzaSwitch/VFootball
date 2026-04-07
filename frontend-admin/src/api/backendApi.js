import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5001';
const API_KEY = process.env.REACT_APP_BACKEND_ADMIN_API_KEY;

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': API_KEY
  }
});

// Add JWT token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('backendAdminToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle errors globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('backendAdminToken');
      window.location.href = '/';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (password) => api.post('/api/v1/auth/admin/login', { password }),
  verify: (token) => api.post('/api/v1/auth/verify', { token }),
  status: () => api.get('/api/v1/auth/status')
};

// Admin API
export const adminAPI = {
  getSystemStats: () => api.get('/api/admin/system/stats'),
  getProviders: () => api.get('/api/admin/providers'),
  toggleProvider: (id, enabled) => api.put(`/api/admin/providers/${id}`, { enabled }),
  updateProvider: (id, data) => api.put(`/api/admin/providers/${id}`, data),
  addProvider: (provider) => api.post('/api/admin/providers', provider),
  removeProvider: (id) => api.delete(`/api/admin/providers/${id}`),
  checkHealth: () => api.get('/api/admin/providers/health'),
  checkProviderHealth: (id) => api.get(`/api/admin/providers/${id}/health`),
  clearCache: () => api.post('/api/admin/cache/clear'),
  indexEPG: () => api.post('/api/admin/index-epg'),
  getEPGStatus: () => api.get('/api/admin/epg-status'),
  refreshMatches: () => api.post('/api/admin/refresh-matches'),
  stopAllStreams: () => api.post('/api/admin/stop-all-streams'),
  restart: () => api.post('/api/admin/restart'),
  testFFmpeg: () => api.post('/api/admin/test-ffmpeg'),
  getLogs: (lines = 50) => api.get(`/api/admin/logs?lines=${lines}`),
  getDiskUsage: () => api.get('/api/admin/disk-usage')
};

export default api;
