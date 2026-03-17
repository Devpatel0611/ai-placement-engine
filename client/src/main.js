import { api } from './api.js';
import { renderLogin } from './pages/login.js';
import { renderSignup } from './pages/signup.js';
import { renderCandidateDashboard } from './pages/candidateDashboard.js';
import { renderCandidateProfile } from './pages/candidateProfile.js';
import { renderCandidateInterview } from './pages/candidateInterview.js';
import { renderRecruiterDashboard } from './pages/recruiterDashboard.js';
import { renderRecruiterCreateJob } from './pages/recruiterCreateJob.js';
import { renderRecruiterJobDetail } from './pages/recruiterJobDetail.js';
import { renderRecruiterCandidateDetail } from './pages/recruiterCandidateDetail.js';

const app = document.getElementById('app');

export function showToast(msg, type = 'info') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

export function showLoading(el, msg = 'Loading...') {
  el.innerHTML = `<div class="loading-overlay"><div class="spinner"></div><span>${msg}</span></div>`;
}

function renderNavbar() {
  const u = api.getUser();
  if (!u) return '';
  const dash = u.role === 'candidate' ? '#/candidate/dashboard' : '#/recruiter/dashboard';
  return `<nav class="navbar">
    <a href="${dash}" class="navbar-brand"><span class="logo-icon">⚡</span> AI Placement Engine</a>
    <div class="navbar-actions">
      ${u.role === 'candidate' ? `<a href="#/candidate/profile" class="btn btn-ghost btn-sm">👤 Profile</a><a href="#/candidate/dashboard" class="btn btn-ghost btn-sm">📋 Dashboard</a>` : ''}
      ${u.role === 'recruiter' ? `<a href="#/recruiter/create-job" class="btn btn-ghost btn-sm">➕ Create Job</a><a href="#/recruiter/dashboard" class="btn btn-ghost btn-sm">📊 Dashboard</a>` : ''}
      <span class="navbar-user">${u.email} · ${u.role}</span>
      <button class="btn btn-ghost btn-sm" id="btn-logout">🚪 Logout</button>
    </div>
  </nav>`;
}

async function navigate() {
  const hash = window.location.hash || '#/login';
  const parts = hash.slice(2).split('/');
  const path = parts.join('/');
  const user = api.getUser();

  if (!user && path !== 'login' && path !== 'signup') { window.location.hash = '#/login'; return; }
  if (user && (path === 'login' || path === 'signup')) { window.location.hash = user.role === 'candidate' ? '#/candidate/dashboard' : '#/recruiter/dashboard'; return; }

  if (!user) {
    app.innerHTML = '';
    return path === 'signup' ? renderSignup(app) : renderLogin(app);
  }

  app.innerHTML = `${renderNavbar()}<main class="page-content fade-in" id="page-content"></main>`;
  const pc = document.getElementById('page-content');
  document.getElementById('btn-logout')?.addEventListener('click', () => { api.clearAuth(); window.location.hash = '#/login'; });

  try {
    if (path === 'candidate/dashboard') await renderCandidateDashboard(pc);
    else if (path === 'candidate/profile') await renderCandidateProfile(pc);
    else if (parts[0] === 'candidate' && parts[1] === 'interview') await renderCandidateInterview(pc, parts[2]);
    else if (parts[0] === 'candidate' && parts[1] === 'apply') await applyToJob(pc, parts[2]);
    else if (path === 'recruiter/dashboard') await renderRecruiterDashboard(pc);
    else if (path === 'recruiter/create-job') await renderRecruiterCreateJob(pc);
    else if (parts[0] === 'recruiter' && parts[1] === 'job') await renderRecruiterJobDetail(pc, parts[2]);
    else if (parts[0] === 'recruiter' && parts[1] === 'candidate') await renderRecruiterCandidateDetail(pc, parts[2]);
    else pc.innerHTML = `<div class="empty-state"><div class="icon">🔍</div><h3>Page not found</h3></div>`;
  } catch (e) {
    console.error('Navigation error:', e);
    pc.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>Error</h3><p>${e.message}</p></div>`;
  }
}

async function applyToJob(container, jobId) {
  showLoading(container, 'Starting AI interview session...');
  try {
    const d = await api.applyToJob(jobId);
    window.location.hash = `#/candidate/interview/${d.application_id}`;
  } catch (e) {
    if (e.message.includes('already')) { showToast('You already applied', 'error'); window.location.hash = '#/candidate/dashboard'; }
    else if (e.message.includes('profile') || e.message.includes('resume')) { showToast('Complete your profile first', 'error'); window.location.hash = '#/candidate/profile'; }
    else { showToast(e.message, 'error'); window.location.hash = '#/candidate/dashboard'; }
  }
}

window.addEventListener('hashchange', navigate);
window.addEventListener('load', navigate);
