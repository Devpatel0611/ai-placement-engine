import { api } from '../api.js';
import { showToast } from '../main.js';

export function renderSignup(container) {
  let selectedRole = 'candidate';

  container.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <h1 class="auth-title">🚀 Get Started</h1>
        <p class="auth-subtitle">Create your AI Placement Engine account</p>
        <form id="signup-form">
          <div class="form-group">
            <label class="form-label">I am a...</label>
            <div class="role-selector">
              <div class="role-option active" data-role="candidate" id="role-candidate">
                <div class="role-icon">🎓</div>
                <div class="role-name">Candidate</div>
              </div>
              <div class="role-option" data-role="recruiter" id="role-recruiter">
                <div class="role-icon">💼</div>
                <div class="role-name">Recruiter</div>
              </div>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Email</label>
            <input type="email" class="form-input" id="signup-email" placeholder="Enter your email" required />
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input type="password" class="form-input" id="signup-password" placeholder="Create a password (min 6 chars)" minlength="6" required />
          </div>
          <button type="submit" class="btn btn-primary btn-lg" style="width:100%" id="signup-btn">Create Account</button>
        </form>
        <p style="text-align:center; margin-top:1.5rem; color:var(--text-secondary)">
          Already have an account? <a href="#/login">Sign in</a>
        </p>
      </div>
    </div>
  `;

  // Role selection
  document.querySelectorAll('.role-option').forEach(el => {
    el.addEventListener('click', () => {
      document.querySelectorAll('.role-option').forEach(r => r.classList.remove('active'));
      el.classList.add('active');
      selectedRole = el.dataset.role;
    });
  });

  document.getElementById('signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('signup-btn');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div> Creating account...';

    try {
      const email = document.getElementById('signup-email').value;
      const password = document.getElementById('signup-password').value;
      const data = await api.signup(email, password, selectedRole);
      api.setAuth(data.token, data.user);
      window.location.hash = data.user.role === 'candidate' ? '#/candidate/profile' : '#/recruiter/dashboard';
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Create Account';
    }
  });
}
