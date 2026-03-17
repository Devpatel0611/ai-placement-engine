import { api } from '../api.js';
import { showToast } from '../main.js';

export function renderLogin(container) {
  container.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <h1 class="auth-title">⚡ Welcome Back</h1>
        <p class="auth-subtitle">Sign in to AI Placement Engine</p>
        <form id="login-form">
          <div class="form-group">
            <label class="form-label">Email</label>
            <input type="email" class="form-input" id="login-email" placeholder="Enter your email" required />
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input type="password" class="form-input" id="login-password" placeholder="Enter your password" required />
          </div>
          <button type="submit" class="btn btn-primary btn-lg" style="width:100%" id="login-btn">Sign In</button>
        </form>
        <p style="text-align:center; margin-top:1.5rem; color:var(--text-secondary)">
          Don't have an account? <a href="#/signup">Sign up</a>
        </p>
      </div>
    </div>
  `;

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('login-btn');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div> Signing in...';

    try {
      const email = document.getElementById('login-email').value;
      const password = document.getElementById('login-password').value;
      const data = await api.login(email, password);
      api.setAuth(data.token, data.user);
      window.location.hash = data.user.role === 'candidate' ? '#/candidate/dashboard' : '#/recruiter/dashboard';
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  });
}
