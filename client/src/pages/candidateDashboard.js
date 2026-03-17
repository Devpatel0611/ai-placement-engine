
import { api } from '../api.js';
import { showLoading } from '../main.js';

const STATUS = {
  in_progress: { label: '🔵 In Interview',  cls: 'badge-in_progress', progress: 20 },
  assessment:  { label: '🟡 Assessment',     cls: 'badge-assessment',  progress: 60 },
  submitted:   { label: '⏳ Being Evaluated',cls: 'badge-submitted',   progress: 80 },
  evaluated:   { label: '📊 Evaluated',      cls: 'badge-evaluated',   progress: 100 },
  shortlisted: { label: '✅ Shortlisted',    cls: 'badge-shortlisted', progress: 100 },
  rejected:    { label: '❌ Rejected',       cls: 'badge-rejected',    progress: 100 },
  waitlisted:  { label: '⏸️ Waitlisted',     cls: 'badge-waitlisted',  progress: 100 },
};

export async function renderCandidateDashboard(container) {
  showLoading(container, 'Loading dashboard...');
  try {
    const [{ jobs }, { applications }, { profile }] = await Promise.all([
      api.getJobs(), api.getApplications(), api.getProfile()
    ]);

    const appliedIds  = new Set(applications.map(a => a.job_id));
    const active      = applications.filter(a => ['in_progress','assessment','submitted'].includes(a.status));
    const completed   = applications.filter(a => !['in_progress','assessment','submitted'].includes(a.status));
    const shortlisted = applications.filter(a => a.status === 'shortlisted').length;
    const bestScore   = Math.max(0, ...applications.filter(a => a.final_score > 0).map(a => a.final_score));

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">🎓 Candidate Dashboard</h1>
        <p class="page-description">Track your applications and AI-powered interview progress.</p>
      </div>

      <!-- Profile warning -->
      ${!profile ? `
        <div class="card" style="margin-bottom:var(--spacing-xl);border-color:var(--accent-warning);background:linear-gradient(135deg,rgba(245,158,11,.08),rgba(239,68,68,.05))">
          <div style="display:flex;align-items:center;gap:var(--spacing-md);flex-wrap:wrap">
            <span style="font-size:2rem">⚠️</span>
            <div style="flex:1">
              <strong style="color:var(--accent-warning)">Complete Your Profile to Apply</strong>
              <p style="color:var(--text-secondary);font-size:var(--font-sm);margin-top:4px">Upload your resume so AI can personalise your interview questions and evaluate you accurately.</p>
            </div>
            <a href="#/candidate/profile" class="btn btn-primary">Complete Profile →</a>
          </div>
        </div>` : ''}

      <!-- Stats -->
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:var(--spacing-md);margin-bottom:var(--spacing-xl)">
        <div class="metric-card">
          <div class="metric-icon blue">🏢</div>
          <div><div class="metric-value">${jobs.length}</div><div class="metric-label">Open Jobs</div></div>
        </div>
        <div class="metric-card">
          <div class="metric-icon purple">📋</div>
          <div><div class="metric-value">${applications.length}</div><div class="metric-label">Applied</div></div>
        </div>
        <div class="metric-card">
          <div class="metric-icon yellow">⚡</div>
          <div><div class="metric-value">${active.length}</div><div class="metric-label">In Progress</div></div>
        </div>
        <div class="metric-card">
          <div class="metric-icon green">✅</div>
          <div><div class="metric-value">${shortlisted}</div><div class="metric-label">Shortlisted</div></div>
        </div>
        ${bestScore > 0 ? `
          <div class="metric-card">
            <div class="metric-icon" style="background:linear-gradient(135deg,rgba(99,102,241,.2),rgba(139,92,246,.2))">🏆</div>
            <div><div class="metric-value" style="color:var(--accent-primary-hover)">${bestScore}</div><div class="metric-label">Best Score</div></div>
          </div>` : ''}
      </div>

      <!-- Active Applications -->
      ${active.length > 0 ? `
        <div class="section-header"><div>
          <h2 class="section-title">🔴 Continue Applications</h2>
          <p class="section-subtitle">Pick up where you left off</p>
        </div></div>
        <div class="jobs-grid" style="margin-bottom:var(--spacing-2xl)">
          ${active.map(a => {
            const st = STATUS[a.status] || {};
            return `
              <div class="card" style="border-color:var(--accent-warning)">
                <div class="card-header">
                  <div>
                    <div class="card-title">${a.job_title}</div>
                    <span class="badge ${st.cls}">${st.label}</span>
                  </div>
                </div>
                <div style="margin:var(--spacing-md) 0">
                  <div style="display:flex;justify-content:space-between;font-size:var(--font-xs);color:var(--text-muted);margin-bottom:6px">
                    <span>${st.label}</span><span>${st.progress}%</span>
                  </div>
                  <div class="score-bar"><div class="score-bar-fill" style="width:${st.progress}%"></div></div>
                </div>
                <a href="#/candidate/interview/${a.id}" class="btn btn-primary btn-sm" style="width:100%">
                  ${a.status === 'assessment' ? '📝 Go to Assessment' : a.status === 'submitted' ? '⏳ View Status' : '▶ Continue Interview'}
                </a>
              </div>`;
          }).join('')}
        </div>` : ''}

      <!-- Completed Applications -->
      ${completed.length > 0 ? `
        <div class="section-header"><div>
          <h2 class="section-title">📋 My Applications</h2>
          <p class="section-subtitle">${completed.length} completed</p>
        </div></div>
        <div class="table-wrapper" style="margin-bottom:var(--spacing-2xl)">
          <table>
            <thead><tr><th>Job</th><th>Status</th><th>Resume</th><th>Interview</th><th>Assessment</th><th>Final</th><th></th></tr></thead>
            <tbody>
              ${completed.map(a => {
                const sc = a.final_score;
                const scColor = sc >= 70 ? 'var(--accent-success)' : sc >= 50 ? 'var(--accent-warning)' : sc > 0 ? 'var(--accent-danger)' : 'var(--text-muted)';
                return `<tr>
                  <td><strong>${a.job_title}</strong></td>
                  <td><span class="badge badge-${a.status}">${STATUS[a.status]?.label || a.status}</span></td>
                  <td>${a.resume_score != null ? `<span style="font-weight:600">${a.resume_score}</span>` : '—'}</td>
                  <td>${a.interaction_score != null ? `<span style="font-weight:600">${a.interaction_score}</span>` : '—'}</td>
                  <td>${a.assessment_score != null ? `<span style="font-weight:600">${a.assessment_score}</span>` : '—'}</td>
                  <td><span style="font-size:var(--font-lg);font-weight:800;color:${scColor}">${sc || '—'}</span></td>
                  <td><a href="#/candidate/interview/${a.id}" class="btn btn-ghost btn-sm">View Results →</a></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>` : ''}

      <!-- Available Jobs -->
      <div class="section-header">
        <div>
          <h2 class="section-title">🏢 Available Jobs</h2>
          <p class="section-subtitle">${jobs.length} open position${jobs.length !== 1 ? 's' : ''}</p>
        </div>
        ${profile ? `<span class="badge badge-shortlisted">✓ Profile Ready</span>` : ''}
      </div>

      ${jobs.length === 0
        ? `<div class="empty-state"><div class="icon">📭</div><h3>No jobs available yet</h3><p>Check back soon — recruiters are posting new roles.</p></div>`
        : `<div class="jobs-grid">
            ${jobs.map(j => {
              const applied = appliedIds.has(j.id);
              const skillsArr = j.skills_required || [];
              return `
                <div class="card job-card">
                  <div class="card-header">
                    <div>
                      <div class="card-title">${j.title}</div>
                      <div class="card-subtitle" style="margin-top:4px">${j.description ? j.description.substring(0, 90) + '…' : 'No description'}</div>
                    </div>
                    <span class="badge badge-${j.difficulty}">${j.difficulty}</span>
                  </div>
                  ${skillsArr.length ? `
                    <div class="skills-list" style="margin-top:var(--spacing-sm)">
                      ${skillsArr.slice(0, 5).map(s => `<span class="skill-tag">${s}</span>`).join('')}
                      ${skillsArr.length > 5 ? `<span class="skill-tag">+${skillsArr.length - 5}</span>` : ''}
                    </div>` : ''}
                  <div class="job-meta">
                    <span>👥 ${j.applicant_count} applied</span>
                    <span>🎯 ${j.max_candidates} slots</span>
                    ${j.deadline ? `<span>📅 ${j.deadline}</span>` : ''}
                  </div>
                  <div style="margin-top:var(--spacing-md)">
                    ${applied
                      ? `<button class="btn btn-secondary btn-sm" disabled style="width:100%">✓ Applied</button>`
                      : `<button class="btn btn-primary btn-sm apply-btn" data-id="${j.id}" style="width:100%"
                            ${!profile ? 'disabled title="Complete your profile first"' : ''}>
                            ${profile ? '⚡ Apply Now' : '🔒 Profile Required'}
                         </button>`}
                  </div>
                </div>`;
            }).join('')}
          </div>`}
    `;

    container.querySelectorAll('.apply-btn:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => {
        window.location.hash = `#/candidate/apply/${btn.dataset.id}`;
      });
    });

  } catch (e) {
    container.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>Failed to load dashboard</h3><p>${e.message}</p></div>`;
  }
}