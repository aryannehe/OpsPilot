import api from './client';

const data = (p) => p.then((r) => r.data);

export const authApi = {
  login: (body) => data(api.post('/auth/login', body)),
  register: (body) => data(api.post('/auth/register', body)),
  me: () => data(api.get('/auth/me')),
};

export const incidentApi = {
  list: (params) => data(api.get('/incidents', { params })),
  get: (id) => data(api.get(`/incidents/${id}`)),
  create: (body) => data(api.post('/incidents', body)),
  update: (id, body) => data(api.patch(`/incidents/${id}`, body)),
  remove: (id) => data(api.delete(`/incidents/${id}`)),
  assign: (id, assigneeId) => data(api.patch(`/incidents/${id}/assign`, { assigneeId })),
  setStatus: (id, body) => data(api.patch(`/incidents/${id}/status`, body)),
  comments: (id) => data(api.get(`/incidents/${id}/comments`)),
  addComment: (id, body) => data(api.post(`/incidents/${id}/comments`, { body })),
  activity: (id) => data(api.get(`/incidents/${id}/activity`)),
};

export const dashboardApi = { stats: () => data(api.get('/dashboard/stats')) };

export const kbApi = {
  search: (params) => data(api.get('/knowledge-base', { params })),
  similar: (text) => data(api.get('/knowledge-base/similar', { params: { text } })),
};

export const userApi = {
  list: () => data(api.get('/users')),
  directory: () => data(api.get('/users/directory')),
  setRole: (id, role) => data(api.patch(`/users/${id}/role`, { role })),
};
