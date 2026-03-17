import { api } from '../api.js';
import { showToast, showLoading } from '../main.js';

const ST = {
  in_progress: '🔵 Interview', assessment: '🟡 Assessment', submitted: '⏳ Evaluating',
  evaluated: '📊 Evaluated', shortlisted: '✅ Shortlisted', rejected: '❌ Rejected', waitlisted: '⏸️ Waitlisted'
};

export async function renderRecruiterJobDetail(container, jobId) {
  showLoading(container, 'Loading job details...');
  try {
    await loadJobView(container, jobId, '', '');
  } catch (e) {
    container.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>${e.message}</h3></div>`;
  }
}

async function loadJobView(container, jobId, filterStatus, sortBy) {
  const params = new URLSearchParams();
  if (filterStatus) params.set('filter_status', filterStatus);
  if (sortBy)       params.set('sort_by', sortBy);

  const { job, applicants, stats } = await api.getRecruiterJob(jobId, params.toString());
  const skills    = job.skills_required || [];
  const evaluated = applicants.filter(a => a.status === 'evaluated');
  const hasSL     = applicants.some(a => a.status === 'shortlisted');
  const hasEval   = evaluated.length > 0;

  // Status summary counts
  const counts = {};
  applicants.forEach(a => { counts[a.status] = (counts[a.status] || 0) + 1; });

  container.innerHTML = `
    <div style="margin-bottom:var(--spacing-md)">
      <a href="#/recruiter/dashboard" class="btn btn-ghost btn-sm">← Dashboard</a>
    </div>

    <div class="page-header" style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:var(--spacing-md)">
      <div>
        <h1 class="page-title">${job.title}</h1>
        <p class="page-description">${(job.description || '').substring(0, 180)}${job.description?.length > 180 ? '…' : ''}</p>
      </div>
      <div class="action-row">
        <span class="badge badge-${job.difficulty}">${job.difficulty}</span>
        ${job.deadline ? `<span style="font-size:var(--font-xs);color:var(--text-muted)">📅 ${job.deadline}</span>` : ''}
      </div>
    </div>

    <!-- Stats row -->
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:var(--spacing-md);margin-bottom:var(--spacing-xl)">
      <div class="stat-card">
        <div class="stat-value">${stats.total}</div>
        <div class="stat-label">Total Applicants</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:var(--accent-info)">${applicants.filter(a=>['evaluated','shortlisted','waitlisted','rejected'].includes(a.status)).length}</div>
        <div class="stat-label">Evaluated</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:var(--accent-success)">${counts['shortlisted'] || 0}</div>
        <div class="stat-label">Shortlisted</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${job.max_candidates}</div>
        <div class="stat-label">Available Slots</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:${stats.avg_score >= 70 ? 'var(--accent-success)' : stats.avg_score >= 50 ? 'var(--accent-warning)' : 'var(--accent-danger)'}">${stats.avg_score || '—'}</div>
        <div class="stat-label">Avg Score</div>
      </div>
    </div>

    <!-- Details + Skills row -->
    <div class="detail-grid" style="margin-bottom:var(--spacing-xl)">
      <div class="card">
        <div class="card-title" style="margin-bottom:var(--spacing-sm)">Job Details</div>
        <p style="color:var(--text-secondary);font-size:var(--font-sm)">${job.description || 'No description provided.'}</p>
      </div>
      <div class="card">
        <div class="card-title" style="margin-bottom:var(--spacing-sm)">Required Skills</div>
        <div class="skills-list" style="margin-bottom:var(--spacing-md)">
          ${skills.length ? skills.map(s => `<span class="skill-tag">${s}</span>`).join('') : '<span style="color:var(--text-muted)">None specified</span>'}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:var(--spacing-sm)">
          ${Object.entries(counts).map(([s, n]) => `<span class="badge badge-${s}">${ST[s] || s}: ${n}</span>`).join('')}
        </div>
      </div>
    </div>

    <!-- Applicants section -->
    <div class="section-header">
      <div>
        <h2 class="section-title">Applicants</h2>
        <p class="section-subtitle">${applicants.length} candidate${applicants.length !== 1 ? 's' : ''}</p>
      </div>
      <div class="action-row" id="filter-row">
        <select class="form-select" id="filter-status" style="width:auto;padding:0.4rem 0.75rem;font-size:var(--font-sm)">
          <option value="" ${!filterStatus ? 'selected' : ''}>All Status</option>
          <option value="evaluated"  ${filterStatus==='evaluated'  ? 'selected' : ''}>Evaluated</option>
          <option value="shortlisted"${filterStatus==='shortlisted'? 'selected' : ''}>Shortlisted</option>
          <option value="waitlisted" ${filterStatus==='waitlisted' ? 'selected' : ''}>Waitlisted</option>
          <option value="rejected"   ${filterStatus==='rejected'   ? 'selected' : ''}>Rejected</option>
          <option value="in_progress"${filterStatus==='in_progress'? 'selected' : ''}>In Progress</option>
          <option value="assessment" ${filterStatus==='assessment' ? 'selected' : ''}>Assessment</option>
        </select>
        <select class="form-select" id="sort-by" style="width:auto;padding:0.4rem 0.75rem;font-size:var(--font-sm)">
          <option value="" ${!sortBy ? 'selected' : ''}>Score ↓</option>
          <option value="score_asc" ${sortBy==='score_asc' ? 'selected' : ''}>Score ↑</option>
          <option value="name"      ${sortBy==='name'      ? 'selected' : ''}>Name A-Z</option>
        </select>
        <button class="btn btn-secondary btn-sm" id="apply-filter">Apply</button>
        ${hasEval && !hasSL
          ? `<button class="btn btn-success" id="shortlist-btn">🏆 Auto-Shortlist Top ${job.max_candidates}</button>`
          : hasSL
          ? `<span class="badge badge-shortlisted" style="padding:0.5rem 1rem;font-size:var(--font-sm)">✅ Shortlist Generated</span><button class="btn btn-secondary btn-sm" id="redo-shortlist-btn">🔄 Re-generate</button>`
          : ''}
      </div>
    </div>

    ${applicants.length === 0
      ? `<div class="empty-state"><div class="icon">👥</div><h3>No applicants${filterStatus ? ` with status "${filterStatus}"` : ''}</h3>${filterStatus ? '<p>Try clearing the filter.</p>' : ''}</div>`
      : `<div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Candidate</th>
                <th>Status</th>
                <th>Resume</th>
                <th>Interview</th>
                <th>Assessment</th>
                <th>Final Score</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${applicants.map((a, i) => {
                const scoreColor = a.final_score >= 70 ? 'var(--accent-success)' : a.final_score >= 50 ? 'var(--accent-warning)' : a.final_score > 0 ? 'var(--accent-danger)' : 'var(--text-muted)';
                return `<tr data-app-id="${a.id}">
                  <td style="color:var(--text-muted)">${i + 1}</td>
                  <td>
                    <strong>${a.name || 'Unknown'}</strong>
                    <div class="skills-list" style="margin-top:4px">
                      ${(a.skills || []).slice(0, 3).map(s => `<span class="skill-tag">${s}</span>`).join('')}
                    </div>
                  </td>
                  <td><span class="badge badge-${a.status}">${ST[a.status] || a.status}</span></td>
                  <td>${a.resume_score != null ? `<div class="inline-bar-wrap"><div class="score-bar" style="width:80px"><div class="score-bar-fill" style="width:${a.resume_score}%"></div></div><span class="inline-bar-num">${a.resume_score}</span></div>` : '—'}</td>
                  <td>${a.interaction_score != null ? `<div class="inline-bar-wrap"><div class="score-bar" style="width:80px"><div class="score-bar-fill" style="width:${a.interaction_score}%"></div></div><span class="inline-bar-num">${a.interaction_score}</span></div>` : '—'}</td>
                  <td>${a.assessment_score != null ? `<div class="inline-bar-wrap"><div class="score-bar" style="width:80px"><div class="score-bar-fill" style="width:${a.assessment_score}%"></div></div><span class="inline-bar-num">${a.assessment_score}</span></div>` : '—'}</td>
                  <td><span style="font-size:var(--font-xl);font-weight:800;color:${scoreColor}">${a.final_score || '—'}</span></td>
                  <td>
                    <div class="action-row">
                      <a href="#/recruiter/candidate/${a.id}" class="btn btn-secondary btn-sm">View</a>
                      ${a.resume_url ? `<a href="${a.resume_url}" target="_blank" class="btn btn-ghost btn-sm">📄</a>` : ''}
                    </div>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`}
  `;

  // Filter / Sort
  document.getElementById('apply-filter')?.addEventListener('click', () => {
    const fs = document.getElementById('filter-status').value;
    const sb = document.getElementById('sort-by').value;
    showLoading(container, 'Filtering...');
    loadJobView(container, jobId, fs, sb).catch(e => showToast(e.message, 'error'));
  });

  // Auto-shortlist
  const shortlistBtn = document.getElementById('shortlist-btn') || document.getElementById('redo-shortlist-btn');
  shortlistBtn?.addEventListener('click', async () => {
    showShortlistConfirm(container, job, evaluated, jobId);
  });
}

function showShortlistConfirm(container, job, evaluated, jobId) {
  const top = [...evaluated].sort((a, b) => b.final_score - a.final_score);
  const n   = job.max_candidates || 5;
  const willShortlist = top.slice(0, n);
  const willWaitlist  = top.slice(n);
  const cutoff = willShortlist[willShortlist.length - 1]?.final_score || 0;

  const backdrop = document.createElement('div');
  backdrop.className = 'overlay-backdrop';
  backdrop.innerHTML = `
    <div class="dialog-box">
      <h3 style="margin-bottom:var(--spacing-md)">🏆 Confirm Auto-Shortlist</h3>
      <p style="color:var(--text-secondary);margin-bottom:var(--spacing-lg)">
        Top <strong style="color:var(--text-primary)">${Math.min(n, evaluated.length)}</strong> candidates will be shortlisted
        out of <strong style="color:var(--text-primary)">${evaluated.length}</strong> evaluated.
        ${willWaitlist.length > 0 ? `Remaining <strong style="color:var(--text-primary)">${willWaitlist.length}</strong> will be waitlisted.` : ''}
      </p>

      <div style="background:var(--bg-input);border-radius:var(--radius-md);padding:var(--spacing-md);margin-bottom:var(--spacing-md);max-height:220px;overflow-y:auto">
        ${willShortlist.map((c, i) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border-color)">
            <span style="font-size:var(--font-sm)">${i+1}. ${c.name}</span>
            <span style="color:var(--accent-success);font-weight:700;font-size:var(--font-sm)">${c.final_score} ✅</span>
          </div>`).join('')}
        ${willWaitlist.length > 0 ? willWaitlist.map(c => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border-color)">
            <span style="font-size:var(--font-sm);color:var(--text-muted)">${c.name}</span>
            <span style="color:var(--accent-warning);font-size:var(--font-sm)">${c.final_score} ⏸️</span>
          </div>`).join('') : ''}
      </div>
      ${cutoff > 0 ? `<p style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:var(--spacing-lg)">Cutoff score: ${cutoff}</p>` : ''}

      <div style="display:flex;gap:var(--spacing-sm);justify-content:flex-end">
        <button id="sl-cancel" class="btn btn-secondary">Cancel</button>
        <button id="sl-confirm" class="btn btn-success">Confirm Shortlist</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  backdrop.querySelector('#sl-cancel').addEventListener('click', () => backdrop.remove());
  backdrop.querySelector('#sl-confirm').addEventListener('click', async () => {
    const btn = backdrop.querySelector('#sl-confirm');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div> Processing...';
    try {
      const result = await api.generateShortlist(jobId);
      backdrop.remove();
      showToast(`✅ Shortlisted ${result.shortlisted_count} candidates!`, 'success');
      await loadJobView(container, jobId, '', '');
    } catch (e) {
      showToast(e.message, 'error');
      backdrop.remove();
    }
  });
}