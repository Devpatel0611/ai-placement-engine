const API = '/api';
const getToken = () => localStorage.getItem('token');
const getUser = () => { const r = localStorage.getItem('user'); return r ? JSON.parse(r) : null; };
const setAuth = (t, u) => { localStorage.setItem('token', t); localStorage.setItem('user', JSON.stringify(u)); };
const clearAuth = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); };

async function req(path, opts = {}) {
  const h = { ...(opts.headers || {}) };
  const token = getToken();
  if (token) h['Authorization'] = `Bearer ${token}`;
  if (!(opts.body instanceof FormData)) h['Content-Type'] = 'application/json';
  const res = await fetch(`${API}${path}`, { ...opts, headers: h });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  getToken, getUser, setAuth, clearAuth,

  // Auth
  signup: (email, password, role) => req('/auth/signup', { method: 'POST', body: JSON.stringify({ email, password, role }) }),
  login: (email, password) => req('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),

  // Candidate
  getProfile: () => req('/candidate/profile'),
  saveProfile: (fd) => req('/candidate/profile', { method: 'POST', body: fd, headers: {} }),
  getJobs: () => req('/candidate/jobs'),
  getJob: (id) => req(`/candidate/job/${id}`),
  applyToJob: (jobId) => req(`/candidate/apply/${jobId}`, { method: 'POST', body: '{}' }),
  submitChatAnswer: (appId, answer) => req(`/candidate/chat-answer/${appId}`, { method: 'POST', body: JSON.stringify({ answer }) }),
  submitAssessment: (appId, answers) => req(`/candidate/submit-assessment/${appId}`, { method: 'POST', body: JSON.stringify({ answers }) }),
  getApplication: (appId) => req(`/candidate/application/${appId}`),
  getApplications: () => req('/candidate/applications'),

  // Recruiter
  generateJob: (prompt) => req('/recruiter/generate-job', { method: 'POST', body: JSON.stringify({ prompt }) }),
  postJob: (d) => req('/recruiter/post-job', { method: 'POST', body: JSON.stringify(d) }),
  getDashboard: () => req('/recruiter/dashboard'),
  getRecruiterJob: (id, params = '') => req(`/recruiter/job/${id}${params ? '?' + params : ''}`),
  getCandidateDetail: (appId) => req(`/recruiter/candidate/${appId}`),
  generateShortlist: (jobId) => req(`/recruiter/shortlist/${jobId}`, { method: 'POST', body: '{}' }),
  updateCandidateStatus: (appId, status) => req(`/recruiter/candidate/${appId}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
};