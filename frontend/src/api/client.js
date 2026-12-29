import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('edmo_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('edmo_token');
      localStorage.removeItem('edmo_user');
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (data) => api.post('/auth/login', data).then((r) => r.data),
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
};

export const campaignApi = {
  list: (params) => api.get('/campaigns', { params }).then((r) => r.data),
  get: (id) => api.get(`/campaigns/${id}`).then((r) => r.data),
  create: (data) => api.post('/campaigns', data).then((r) => r.data),
  update: (id, data) => api.put(`/campaigns/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/campaigns/${id}`).then((r) => r.data),
  generateRecs: (id) => api.post(`/campaigns/${id}/recommendations`).then((r) => r.data),
  updateRecs: (id, recommendations) =>
    api.put(`/campaigns/${id}/recommendations`, { recommendations }).then((r) => r.data),
  approvePlan: (id) => api.post(`/campaigns/${id}/approve-plan`).then((r) => r.data),
  listAssets: (id) => api.get(`/campaigns/${id}/assets`).then((r) => r.data),
  generateAssets: (id, provider = 'auto') =>
    api.post(`/campaigns/${id}/generate-assets`, { provider }).then((r) => r.data),
  launch: (id) => api.post(`/campaigns/${id}/launch`, { confirmed: true }).then((r) => r.data),
};

export const assetApi = {
  update: (id, data) => api.put(`/assets/${id}`, data).then((r) => r.data),
  regenerate: (id, provider = 'auto') =>
    api.post(`/assets/${id}/regenerate`, { provider }).then((r) => r.data),
  validate: (id, content) =>
    api.post(`/assets/${id}/validate`, content ? { content } : {}).then((r) => r.data),
  approve: (id) => api.post(`/assets/${id}/approve`).then((r) => r.data),
  reject: (id, reason) => api.post(`/assets/${id}/reject`, { reason }).then((r) => r.data),
};

export const analyticsApi = {
  overview: () => api.get('/analytics/overview').then((r) => r.data),
  campaigns: () => api.get('/analytics/campaigns').then((r) => r.data),
};

export const auditApi = {
  list: (params) => api.get('/audit-logs', { params }).then((r) => r.data),
};

export const systemApi = {
  team: () => api.get('/system/team').then((r) => r.data),
  settings: () => api.get('/system/settings').then((r) => r.data),
};
