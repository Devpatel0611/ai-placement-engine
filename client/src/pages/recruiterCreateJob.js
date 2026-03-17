import { api } from '../api.js';
import { showToast, showLoading } from '../main.js';

export async function renderRecruiterCreateJob(container) {
  container.innerHTML = `
    <div class="page-header">
      <h1 class="page-title">🤖 Create Job with AI</h1>
      <p class="page-description">Describe your hiring need in plain English. AI will generate a structured job posting for you to review.</p>
    </div>

    <div class="card">
      <div class="card-title" style="margin-bottom:var(--spacing-md)">Describe Your Hiring Need</div>
      <div class="form-group">
        <textarea class="form-textarea" id="job-prompt" rows="4" placeholder="Example: Looking for 10 Senior Frontend Developers experienced in React and WebGL. Medium difficulty, high bar for technical excellence."></textarea>
      </div>
      <button class="btn btn-primary btn-lg" id="generate-btn">🤖 Generate Job Posting</button>
    </div>

    <div id="job-preview-section" style="display:none">
      <div class="job-preview" style="margin-top:var(--spacing-xl)">
        <div class="section-header">
          <h2 class="section-title">📋 Review & Refine</h2>
          <div style="display:flex; gap:var(--spacing-sm)">
            <button class="btn btn-secondary" id="regenerate-btn">🔄 Regenerate</button>
            <button class="btn btn-success btn-lg" id="post-btn">✅ Post This Job</button>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Job Title</label>
          <input type="text" class="form-input" id="job-title" />
        </div>
        <div class="form-group">
          <label class="form-label">Detailed Description</label>
          <textarea class="form-textarea" id="job-description" rows="6"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Required Skills (comma separated)</label>
          <input type="text" class="form-input" id="job-skills" />
        </div>
        
        <div class="detail-grid">
          <div class="form-group">
            <label class="form-label">Max Candidates (Slots)</label>
            <input type="number" class="form-input" id="job-max" min="1" value="10" />
            <p style="color:var(--text-muted); font-size:var(--font-xs); margin-top:0.25rem">Used for auto-shortlisting</p>
          </div>
          <div class="form-group">
            <label class="form-label">Assessment Difficulty</label>
            <select class="form-select" id="job-difficulty">
              <option value="easy">Easy (Fundamentals)</option>
              <option value="medium">Medium (Standard)</option>
              <option value="hard">Hard (Advanced)</option>
            </select>
          </div>
        </div>
        
        <div class="form-group">
          <label class="form-label">Application Deadline</label>
          <input type="date" class="form-input" id="job-deadline" />
        </div>
      </div>
    </div>
  `;

  async function handleGenerate() {
    const promptValue = document.getElementById('job-prompt').value.trim();
    if (!promptValue) { showToast('Please enter your hiring requirements', 'error'); return; }

    const btn = document.getElementById('generate-btn');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div> AI is analyzing and generating...';

    try {
      const { job } = await api.generateJob(promptValue);

      document.getElementById('job-title').value = job.title || '';
      document.getElementById('job-description').value = job.description || '';
      document.getElementById('job-skills').value = (job.skills_required || []).join(', ');
      document.getElementById('job-max').value = job.max_candidates || 10;
      document.getElementById('job-difficulty').value = job.difficulty || 'medium';
      document.getElementById('job-deadline').value = job.deadline || '';

      document.getElementById('job-preview-section').style.display = 'block';
      document.getElementById('job-preview-section').scrollIntoView({ behavior: 'smooth' });

      btn.disabled = false;
      btn.innerHTML = '🤖 Generate Job Posting';
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
      btn.innerHTML = '🤖 Generate Job Posting';
    }
  }

  document.getElementById('generate-btn').addEventListener('click', handleGenerate);
  document.getElementById('regenerate-btn').addEventListener('click', handleGenerate);

  document.getElementById('post-btn').addEventListener('click', async () => {
    const btn = document.getElementById('post-btn');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div> Publishing...';

    try {
      const jobData = {
        title: document.getElementById('job-title').value,
        description: document.getElementById('job-description').value,
        skills_required: document.getElementById('job-skills').value.split(',').map(s => s.trim()).filter(Boolean),
        max_candidates: parseInt(document.getElementById('job-max').value) || 10,
        difficulty: document.getElementById('job-difficulty').value,
        deadline: document.getElementById('job-deadline').value
      };

      if (!jobData.title) { showToast('Job title is required', 'error'); btn.disabled = false; btn.innerHTML = '✅ Post This Job'; return; }

      await api.postJob(jobData);
      showToast('Job posted successfully! 🚀', 'success');
      window.location.hash = '#/recruiter/dashboard';
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
      btn.innerHTML = '✅ Post This Job';
    }
  });
}
