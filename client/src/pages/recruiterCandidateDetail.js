import { api } from '../api.js';
import { showToast, showLoading } from '../main.js';

const ST = {
  submitted:'⏳ Evaluating', evaluated:'📊 Evaluated', shortlisted:'✅ Shortlisted',
  rejected:'❌ Rejected', waitlisted:'⏸️ Waitlisted', in_progress:'🔵 In Progress', assessment:'🟡 Assessment'
};

export async function renderRecruiterCandidateDetail(container, appId) {
  showLoading(container, 'Loading candidate profile...');
  try {
    const { candidate: c } = await api.getCandidateDetail(appId);
    renderDetail(container, c);
  } catch(e) {
    container.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>${e.message}</h3></div>`;
  }
}

function renderDetail(container, c) {
  const chatQs = c.chat_questions || [], chatAs = c.chat_answers || [];
  const assQs  = c.assessment_questions || [], assAs = c.assessment_answers || [];
  const fb = c.feedback || {};
  const skills = c.skills || [], jobSkills = c.job_skills || [];
  const skillsLower = skills.map(s => s.toLowerCase());
  const finalScore = c.final_score || c.eval_final_score || 0;

  const recMap = { strong_hire: 'rec-strong_hire', hire: 'rec-hire', maybe: 'rec-maybe', no_hire: 'rec-no_hire' };
  const recLabel = { strong_hire: '🟢 Strong Hire', hire: '🔵 Hire', maybe: '🟡 Maybe', no_hire: '🔴 No Hire' };

  const scoreColor = (s) => s >= 70 ? 'var(--accent-success)' : s >= 50 ? 'var(--accent-warning)' : 'var(--accent-danger)';

  container.innerHTML = `
    <div style="margin-bottom:var(--spacing-md)">
      <a href="#/recruiter/job/${c.job_id}" class="btn btn-ghost btn-sm">← Back to Job</a>
    </div>

    <!-- Header -->
    <div class="page-header" style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:var(--spacing-md)">
      <div>
        <h1 class="page-title">${c.name || 'Candidate'}</h1>
        <p class="page-description">${c.job_title} · <span class="badge badge-${c.status}">${ST[c.status] || c.status}</span></p>
      </div>
      <!-- Action Buttons -->
      <div class="action-row" id="action-btns">
        ${['evaluated','shortlisted','waitlisted'].includes(c.status) ? `<button class="btn btn-success" data-action="shortlist">✅ Shortlist</button>` : ''}
        ${['evaluated','shortlisted','waitlisted'].includes(c.status) ? `<button class="btn btn-secondary" data-action="waitlist">⏸️ Waitlist</button>` : ''}
        ${['evaluated','shortlisted','waitlisted'].includes(c.status) ? `<button class="btn btn-danger" data-action="reject">❌ Reject</button>` : ''}
        ${c.resume_url ? `<a href="${c.resume_url}" target="_blank" class="btn btn-secondary">📄 Download Resume</a>` : ''}
      </div>
    </div>

    <!-- Score Cards -->
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:var(--spacing-md);margin-bottom:var(--spacing-xl)">
      ${[
        { label: 'Resume Score',     val: c.resume_score || 0,     weight: '40%' },
        { label: 'Interview Score',  val: c.interaction_score || 0, weight: '40%' },
        { label: 'Assessment Score', val: c.assessment_score || 0,  weight: '20%' },
        { label: 'Final Score',      val: finalScore,               weight: 'Weighted', highlight: true },
      ].map(s => `
        <div class="stat-card" style="${s.highlight ? 'border-color:var(--accent-primary);background:linear-gradient(135deg,rgba(99,102,241,.1),rgba(139,92,246,.1))' : ''}">
          <div style="font-size:2rem;font-weight:800;color:${scoreColor(s.val)}">${s.val}</div>
          <div style="font-size:var(--font-xs);color:var(--text-secondary)">${s.label}</div>
          <div style="margin-top:6px">
            <div class="score-bar"><div class="score-bar-fill" style="width:${s.val}%;background:${scoreColor(s.val)}"></div></div>
          </div>
          <div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:4px">${s.weight}</div>
        </div>
      `).join('')}
    </div>

    <div class="detail-grid">
      <!-- LEFT COLUMN -->
      <div>

        <!-- AI Insight Panel -->
        ${fb.summary ? `
          <div class="insight-panel" style="margin-bottom:var(--spacing-lg)">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:var(--spacing-md)">
              <h3 style="color:var(--text-primary)">🤖 AI Evaluation Insight</h3>
              ${fb.recommendation ? `<span class="${recMap[fb.recommendation] || 'rec-no_hire'}">${recLabel[fb.recommendation] || fb.recommendation}</span>` : ''}
            </div>
            <p style="color:var(--text-secondary);margin-bottom:var(--spacing-md);line-height:1.7">${fb.summary}</p>
            ${fb.why_selected_or_not ? `
              <div style="background:var(--bg-input);border-radius:var(--radius-md);padding:var(--spacing-md);margin-bottom:var(--spacing-md);font-size:var(--font-sm)">
                <strong>Justification:</strong> <span style="color:var(--text-secondary)">${fb.why_selected_or_not}</span>
              </div>` : ''}
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--spacing-md)">
              ${fb.strengths?.length ? `
                <div>
                  <h4 style="color:var(--accent-success);margin-bottom:var(--spacing-sm);font-size:var(--font-sm)">💪 Strengths</h4>
                  ${fb.strengths.map(s => `<div class="strength-item">${s}</div>`).join('')}
                </div>` : ''}
              ${fb.weaknesses?.length ? `
                <div>
                  <h4 style="color:var(--accent-warning);margin-bottom:var(--spacing-sm);font-size:var(--font-sm)">📌 Areas to Improve</h4>
                  ${fb.weaknesses.map(w => `<div class="weakness-item">${w}</div>`).join('')}
                </div>` : ''}
            </div>
          </div>` : ''}

        <!-- Skills Match -->
        <div class="card" style="margin-bottom:var(--spacing-lg)">
          <div class="card-title" style="margin-bottom:var(--spacing-md)">📄 Profile & Skills</div>
          ${c.experience_summary ? `<p style="color:var(--text-secondary);font-size:var(--font-sm);margin-bottom:var(--spacing-md);font-style:italic">${c.experience_summary}</p>` : ''}

          <div style="margin-bottom:var(--spacing-md)">
            <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:6px">Candidate Skills (${skills.length})</div>
            <div class="skills-list">${skills.length ? skills.map(s => `<span class="skill-tag">${s}</span>`).join('') : '<span style="color:var(--text-muted)">None extracted</span>'}</div>
          </div>

          ${jobSkills.length ? `
            <div>
              <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:6px">Job Requirements vs Candidate</div>
              <div class="skills-list">
                ${jobSkills.map(s => {
                  const has = skillsLower.includes(s.toLowerCase());
                  return `<span class="skill-tag ${has ? 'skill-match' : 'skill-missing'}">${s}${has ? ' ✓' : ' ✗'}</span>`;
                }).join('')}
              </div>
              <div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:6px">
                ${jobSkills.filter(s => skillsLower.includes(s.toLowerCase())).length} / ${jobSkills.length} skills matched
              </div>
            </div>` : ''}

          ${c.resume_text ? `
            <details style="margin-top:var(--spacing-md)">
              <summary style="cursor:pointer;color:var(--text-secondary);font-size:var(--font-sm)">📋 View raw resume text</summary>
              <pre style="margin-top:0.5rem;padding:1rem;background:var(--bg-input);border-radius:var(--radius-md);font-size:0.7rem;white-space:pre-wrap;max-height:250px;overflow-y:auto;color:var(--text-secondary)">${c.resume_text.substring(0, 2500)}</pre>
            </details>` : ''}
        </div>

        <!-- Assessment Answers -->
        ${assQs.length > 0 ? `
          <div class="card">
            <div class="card-title" style="margin-bottom:var(--spacing-md)">📝 Technical Assessment Answers</div>
            ${assQs.map((q, i) => {
              const isCorrect = q.type === 'mcq' && assAs[i] === q.correct_answer;
              const isWrong   = q.type === 'mcq' && assAs[i] && assAs[i] !== q.correct_answer;
              return `<div class="qa-item">
                <div class="question">
                  Q${i+1}
                  <span class="badge ${q.type === 'mcq' ? 'badge-applied' : 'badge-evaluated'}" style="font-size:0.6rem;margin-left:6px">${q.type === 'mcq' ? 'MCQ' : 'Short'}</span>
                  <span style="margin-left:6px">${q.question}</span>
                </div>
                ${q.type === 'mcq'
                  ? `<div class="answer">
                      Answered: <strong class="${isCorrect ? 'answer-correct' : isWrong ? 'answer-wrong' : ''}">${assAs[i] || '—'}</strong>
                      ${isCorrect ? '✓ Correct' : isWrong ? `✗ Wrong (correct: ${q.correct_answer})` : ''}
                    </div>`
                  : `<div class="answer-box" style="margin-top:var(--spacing-sm)">${assAs[i] || '<em style="color:var(--text-muted)">No answer provided</em>'}</div>`
                }
              </div>`;
            }).join('')}
          </div>` : ''}

      </div>

      <!-- RIGHT COLUMN: Interview Transcript -->
      <div>
        <div class="card" style="position:sticky;top:100px">
          <div class="card-title" style="margin-bottom:var(--spacing-md)">💬 Interview Transcript</div>
          ${chatQs.length === 0
            ? '<p style="color:var(--text-muted)">Interview not yet completed.</p>'
            : chatQs.map((q, i) => `
                <div style="margin-bottom:var(--spacing-lg);padding-bottom:var(--spacing-lg);border-bottom:1px solid var(--border-color)">
                  <div style="display:flex;gap:var(--spacing-sm);margin-bottom:var(--spacing-sm)">
                    <span style="background:var(--accent-primary);color:white;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:0.7rem;font-weight:700;flex-shrink:0">Q${i+1}</span>
                    <p style="font-weight:600;color:var(--accent-primary-hover);line-height:1.5">${q}</p>
                  </div>
                  <div class="answer-box">${chatAs[i] || '<em style="color:var(--text-muted)">No answer provided</em>'}</div>
                </div>`
              ).join('')}
        </div>
      </div>
    </div>
  `;

  // Action button handlers
  container.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      const statusMap = { shortlist: 'shortlisted', waitlist: 'waitlisted', reject: 'rejected' };
      const status = statusMap[action];

      const labels = { shortlisted: '✅ Shortlisted', waitlisted: '⏸️ Waitlisted', rejected: '❌ Rejected' };
      const confirmed = confirm(`Mark this candidate as "${labels[status]}"?`);
      if (!confirmed) return;

      btn.disabled = true;
      btn.innerHTML = '<div class="spinner"></div>';

      try {
        await api.updateCandidateStatus(c.id, status);
        showToast(`Candidate marked as ${status}`, 'success');
        // Re-fetch and re-render
        const { candidate: updated } = await api.getCandidateDetail(c.id);
        renderDetail(container, updated);
      } catch (e) {
        showToast(e.message, 'error');
        btn.disabled = false;
        btn.textContent = btn.textContent || action;
      }
    });
  });
}