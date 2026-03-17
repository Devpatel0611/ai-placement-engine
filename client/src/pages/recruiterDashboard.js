import { api } from '../api.js';
import { showLoading } from '../main.js';

export async function renderRecruiterDashboard(container) {
  showLoading(container, 'Loading dashboard analytics...');
  try {
    const { metrics, jobs, top_candidates, skill_distribution } = await api.getDashboard();

    // Collect all scores from top_candidates for distribution histogram
    const allScores = top_candidates.map(c => c.final_score).filter(s => s > 0);
    const buckets = [0, 0, 0, 0, 0]; // 0-20, 21-40, 41-60, 61-80, 81-100
    allScores.forEach(s => { const idx = Math.min(Math.floor((s - 1) / 20), 4); buckets[Math.max(0, idx)]++; });
    const maxBucket = Math.max(...buckets, 1);

    const avgColor = metrics.average_score >= 70 ? 'var(--accent-success)' : metrics.average_score >= 50 ? 'var(--accent-warning)' : 'var(--accent-danger)';

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">💼 Recruiter Dashboard</h1>
        <p class="page-description">AI-powered hiring analytics for your pipeline.</p>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:var(--spacing-md);margin-bottom:var(--spacing-xl)">
        <div class="metric-card">
          <div class="metric-icon blue">🏢</div>
          <div><div class="metric-value">${metrics.total_jobs}</div><div class="metric-label">Active Jobs</div></div>
        </div>
        <div class="metric-card">
          <div class="metric-icon purple">👥</div>
          <div><div class="metric-value">${metrics.total_applicants}</div><div class="metric-label">Total Applicants</div></div>
        </div>
        <div class="metric-card">
          <div class="metric-icon yellow">📊</div>
          <div><div class="metric-value">${metrics.total_evaluated}</div><div class="metric-label">Evaluated</div></div>
        </div>
        <div class="metric-card">
          <div class="metric-icon green">✅</div>
          <div><div class="metric-value">${metrics.total_shortlisted}</div><div class="metric-label">Shortlisted</div></div>
        </div>
      </div>

      <div class="detail-grid" style="margin-bottom:var(--spacing-xl)">
        <div class="card">
          <div class="card-title" style="margin-bottom:var(--spacing-lg)">🛠️ Top Skills in Demand</div>
          ${skill_distribution.length === 0
            ? '<p style="color:var(--text-muted);font-size:var(--font-sm)">Post jobs to see skill analytics.</p>'
            : `<div class="chart-bar-container">${skill_distribution.slice(0,8).map(s => {
                const pct = Math.round((s.count / (skill_distribution[0]?.count || 1)) * 100);
                return `<div class="chart-row">
                  <span class="chart-label">${s.skill}</span>
                  <div class="chart-track"><div class="chart-fill" style="width:${pct}%"></div></div>
                  <span class="chart-count">${s.count}</span>
                </div>`;
              }).join('')}</div>`}
        </div>

        <div class="card">
          <div class="card-title" style="margin-bottom:var(--spacing-md)">📈 Score Overview</div>
          <div style="display:flex;align-items:center;gap:var(--spacing-xl);margin-bottom:var(--spacing-lg)">
            <div style="text-align:center">
              <div style="font-size:3.2rem;font-weight:900;color:${avgColor};line-height:1">${metrics.average_score}</div>
              <div style="color:var(--text-muted);font-size:var(--font-xs);margin-top:4px">Avg Score</div>
            </div>
            <div style="flex:1">
              <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:var(--spacing-sm)">Score Distribution</div>
              <div class="histogram">
                ${buckets.map((v, i) => {
                  const h = Math.max(4, Math.round((v / maxBucket) * 68));
                  const bg = i <= 1 ? 'linear-gradient(180deg,#ef4444,#dc2626)' : i === 2 ? 'linear-gradient(180deg,#f59e0b,#d97706)' : 'linear-gradient(180deg,#10b981,#059669)';
                  return `<div class="histogram-bar-wrap">
                    <div class="histogram-bar-count">${v > 0 ? v : ''}</div>
                    <div class="histogram-bar" style="height:${h}px;background:${bg}"></div>
                  </div>`;
                }).join('')}
              </div>
              <div class="histogram-labels">
                ${['0-20','21-40','41-60','61-80','81+'].map(l => `<div class="histogram-label">${l}</div>`).join('')}
              </div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${[
              { label: 'Applied',    val: metrics.total_applicants,  color: 'var(--accent-primary)' },
              { label: 'Evaluated',  val: metrics.total_evaluated,   color: 'var(--accent-info)' },
              { label: 'Shortlisted',val: metrics.total_shortlisted, color: 'var(--accent-success)' },
            ].map(f => {
              const pct = metrics.total_applicants > 0 ? Math.round((f.val / metrics.total_applicants) * 100) : 0;
              return `<div style="display:flex;align-items:center;gap:var(--spacing-sm)">
                <span style="font-size:var(--font-xs);color:var(--text-muted);width:72px">${f.label}</span>
                <div style="flex:1;background:var(--bg-input);border-radius:var(--radius-full);height:6px">
                  <div style="width:${pct}%;height:100%;border-radius:var(--radius-full);background:${f.color}"></div>
                </div>
                <span style="font-size:var(--font-xs);color:var(--text-secondary);min-width:24px;text-align:right">${f.val}</span>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:var(--spacing-xl)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--spacing-lg)">
          <div class="card-title">🏆 Top Candidates</div>
          <span style="font-size:var(--font-xs);color:var(--text-muted)">Sorted by final score</span>
        </div>
        ${top_candidates.length === 0
          ? '<p style="color:var(--text-muted);text-align:center;padding:var(--spacing-xl)">No evaluated candidates yet. They will appear here once they complete the full interview flow.</p>'
          : `<div style="display:flex;flex-direction:column;gap:0.5rem">
            ${top_candidates.map((c, i) => {
              const medal = ['🥇','🥈','🥉'][i] || `#${i+1}`;
              const sc = c.final_score >= 70 ? 'var(--accent-success)' : c.final_score >= 50 ? 'var(--accent-warning)' : 'var(--accent-danger)';
              return `<div style="display:flex;align-items:center;gap:var(--spacing-md);padding:var(--spacing-md);background:var(--bg-input);border-radius:var(--radius-md);border:1px solid var(--border-color)">
                <span style="font-size:1.3rem;min-width:2rem;text-align:center">${medal}</span>
                <div style="flex:1"><strong>${c.name}</strong><div style="font-size:var(--font-xs);color:var(--text-muted)">${c.job_title}</div></div>
                <div style="text-align:center;min-width:70px">
                  <div style="font-size:var(--font-xl);font-weight:800;color:${sc}">${c.final_score}</div>
                  <div style="font-size:var(--font-xs);color:var(--text-muted)">/ 100</div>
                </div>
                <span class="badge badge-${c.status}">${c.status}</span>
                <a href="#/recruiter/candidate/${c.id}" class="btn btn-secondary btn-sm">View →</a>
              </div>`;
            }).join('')}
          </div>`}
      </div>

      <div class="section-header">
        <div><h2 class="section-title">Your Job Postings</h2><p class="section-subtitle">${jobs.length} job${jobs.length !== 1 ? 's' : ''}</p></div>
        <a href="#/recruiter/create-job" class="btn btn-primary">➕ Create New Job</a>
      </div>

      ${jobs.length === 0
        ? `<div class="empty-state"><div class="icon">📝</div><h3>No jobs yet</h3><p>Create your first AI-powered job posting.</p><a href="#/recruiter/create-job" class="btn btn-primary" style="margin-top:1rem">Create Job</a></div>`
        : `<div class="table-wrapper"><table>
            <thead><tr><th>Job</th><th>Skills</th><th>Applicants</th><th>Evaluated</th><th>Shortlisted</th><th>Avg Score</th><th>Deadline</th><th></th></tr></thead>
            <tbody>
              ${jobs.map(j => `<tr>
                <td><strong>${j.title}</strong><div style="display:flex;gap:4px;margin-top:4px"><span class="badge badge-${j.difficulty}">${j.difficulty}</span><span style="font-size:var(--font-xs);color:var(--text-muted)">Max ${j.max_candidates}</span></div></td>
                <td><div class="skills-list">${(j.skills_required||[]).slice(0,3).map(s=>`<span class="skill-tag">${s}</span>`).join('')}${j.skills_required?.length>3?`<span class="skill-tag">+${j.skills_required.length-3}</span>`:''}</div></td>
                <td><strong>${j.total_applicants}</strong></td>
                <td>${j.evaluated_count>0?`<span style="color:var(--accent-info);font-weight:600">${j.evaluated_count}</span>`:'—'}</td>
                <td>${j.shortlisted_count>0?`<span class="badge badge-shortlisted">${j.shortlisted_count}</span>`:'—'}</td>
                <td>${j.avg_score>0?`<span style="font-weight:700;color:${j.avg_score>=70?'var(--accent-success)':j.avg_score>=50?'var(--accent-warning)':'var(--accent-danger)'}">${j.avg_score}</span>`:'—'}</td>
                <td style="color:var(--text-muted);font-size:var(--font-xs)">${j.deadline||'—'}</td>
                <td><a href="#/recruiter/job/${j.id}" class="btn btn-secondary btn-sm">View →</a></td>
              </tr>`).join('')}
            </tbody>
          </table></div>`}
    `;
  } catch (e) {
    container.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>Failed to load dashboard</h3><p>${e.message}</p></div>`;
  }
}