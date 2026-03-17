import { api } from '../api.js';
import { showToast, showLoading } from '../main.js';

export async function renderCandidateInterview(container, appId) {
  showLoading(container, 'Loading interview session...');
  try {
    const { application: app, evaluation } = await api.getApplication(appId);
    if (!app) {
      container.innerHTML = `<div class="empty-state"><div class="icon">❌</div><h3>Application not found</h3></div>`;
      return;
    }
    if (app.status === 'in_progress')  renderChatPhase(container, app);
    else if (app.status === 'assessment') renderAssessmentPhase(container, app);
    else renderResults(container, app, evaluation);
  } catch (e) {
    container.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>${e.message}</h3></div>`;
  }
}

// ── Shared stepper ────────────────────────────────────────────────────────────

function stepper(phase) {
  const steps = [
    { key: 'chat',       label: 'AI Interview' },
    { key: 'assessment', label: 'Assessment'   },
    { key: 'results',    label: 'Results'      },
  ];
  const order = { chat: 0, assessment: 1, results: 2 };
  const cur   = order[phase] ?? 0;

  return `<div class="stepper" style="margin-bottom:var(--spacing-2xl);position:relative;padding-bottom:28px">
    ${steps.map((s, i) => {
      const cls = i < cur ? 'done' : i === cur ? 'active' : '';
      return `
        <div class="stepper-step ${cls}" style="flex:${i < steps.length - 1 ? '1' : '0'}">
          <div style="position:relative">
            <div class="stepper-circle">${i < cur ? '✓' : i + 1}</div>
            <span class="stepper-label">${s.label}</span>
          </div>
          ${i < steps.length - 1 ? `<div class="stepper-line"></div>` : ''}
        </div>`;
    }).join('')}
  </div>`;
}

// ── Phase 1: AI Chat ──────────────────────────────────────────────────────────

function renderChatPhase(container, app) {
  const qs  = app.chat_questions || [];
  const as  = app.chat_answers   || [];
  const cur = as.length; // index of current question (0-based)

  container.innerHTML = `
    <div class="interview-layout">

      <!-- Sidebar -->
      <div class="interview-sidebar">
        <div class="card" style="margin-bottom:var(--spacing-md)">
          <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:4px">Applying for</div>
          <strong style="font-size:var(--font-base)">${app.job_title}</strong>
        </div>

        ${stepper('chat')}

        <div class="card">
          <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:var(--spacing-sm)">Progress</div>
          <div class="chat-progress" style="justify-content:center;margin-bottom:6px">
            ${Array.from({length: 5}, (_, i) => `<div class="chat-progress-dot ${i < as.length ? 'done' : i === as.length ? 'active' : ''}"></div>`).join('')}
          </div>
          <p style="text-align:center;font-size:var(--font-xs);color:var(--text-muted)">Question ${cur + 1} of 5</p>
          <div style="margin-top:var(--spacing-md)">
            <div class="score-bar" style="height:6px"><div class="score-bar-fill" style="width:${(cur / 5) * 100}%"></div></div>
          </div>
        </div>

        <div class="card" style="margin-top:var(--spacing-md)">
          <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:var(--spacing-sm)">💡 Tips</div>
          <ul style="font-size:var(--font-xs);color:var(--text-muted);padding-left:1.2rem;line-height:1.8">
            <li>Be specific with examples</li>
            <li>Mention technologies used</li>
            <li>Structure: problem → approach → result</li>
          </ul>
        </div>
      </div>

      <!-- Chat area -->
      <div class="chat-container" style="flex:1">
        <div class="chat-header">
          <div>
            <strong style="font-size:var(--font-lg)">🤖 AI Technical Interview</strong>
            <div style="color:var(--text-secondary);font-size:var(--font-sm);margin-top:2px">
              Answer thoughtfully — responses are evaluated by AI
            </div>
          </div>
          <div class="chat-progress">
            ${Array.from({length: 5}, (_, i) => `<div class="chat-progress-dot ${i < as.length ? 'done' : i === as.length ? 'active' : ''}"></div>`).join('')}
          </div>
        </div>

        <div class="chat-messages" id="chat-msgs">
          <div class="chat-bubble ai">
            <div class="sender">🤖 AI Interviewer</div>
            Welcome! I will ask you 5 technical questions tailored to this role and your resume. Take your time and answer thoroughly.
          </div>
          ${qs.map((q, i) => `
            <div class="chat-bubble ai"><div class="sender">🤖 Question ${i + 1}</div>${q}</div>
            ${as[i] ? `<div class="chat-bubble user"><div class="sender">You</div>${as[i]}</div>` : ''}
          `).join('')}
        </div>

        <div class="chat-input-area" id="chat-input">
          <textarea class="form-textarea" id="chat-ans" placeholder="Type your answer here… (Shift+Enter for new line)" rows="3"></textarea>
          <button class="btn btn-primary" id="chat-send">${cur >= 4 ? '✅ Submit Final Answer' : '📤 Send Answer'}</button>
        </div>
      </div>
    </div>
  `;

  const msgs = document.getElementById('chat-msgs');
  msgs.scrollTop = msgs.scrollHeight;

  const sendHandler = async () => {
    const ans = document.getElementById('chat-ans').value.trim();
    if (!ans) { showToast('Please type an answer before sending', 'error'); return; }

    const btn = document.getElementById('chat-send');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div> Sending...';

    // Optimistic UI update
    msgs.innerHTML += `<div class="chat-bubble user"><div class="sender">You</div>${ans}</div>`;
    document.getElementById('chat-ans').value = '';
    msgs.scrollTop = msgs.scrollHeight;

    try {
      const d = await api.submitChatAnswer(app.id, ans);

      if (d.phase === 'assessment') {
        msgs.innerHTML += `<div class="chat-bubble ai">
          <div class="sender">🤖 AI Interviewer</div>
          Excellent! You have completed all 5 interview questions. ✅<br><br>
          <strong>Next Step:</strong> Please proceed to the Technical Assessment.
        </div>`;
        msgs.scrollTop = msgs.scrollHeight;

        document.getElementById('chat-input').innerHTML = `
          <div style="text-align:center;width:100%;padding:var(--spacing-lg)">
            <div style="color:var(--accent-success);font-weight:700;font-size:var(--font-lg);margin-bottom:var(--spacing-md)">
              ✅ Chat Interview Complete!
            </div>
            <p style="color:var(--text-secondary);margin-bottom:var(--spacing-md)">
              ${d.assessment_questions?.length || 5} technical questions await you.
            </p>
            <button class="btn btn-primary btn-lg" id="go-assess">📝 Start Technical Assessment →</button>
          </div>
        `;
        document.getElementById('go-assess').addEventListener('click', () => renderCandidateInterview(container, app.id));

      } else {
        msgs.innerHTML += `<div class="chat-bubble ai"><div class="sender">🤖 Question ${d.question_number}</div>${d.question}</div>`;
        msgs.scrollTop = msgs.scrollHeight;
        btn.disabled = false;
        btn.textContent = d.question_number >= 5 ? '✅ Submit Final Answer' : '📤 Send Answer';

        // Update progress dots
        document.querySelectorAll('.chat-progress-dot').forEach((dot, i) => {
          dot.className = `chat-progress-dot ${i < d.question_number - 1 ? 'done' : i === d.question_number - 1 ? 'active' : ''}`;
        });
      }
    } catch (e) {
      showToast(e.message, 'error');
      btn.disabled = false;
      btn.textContent = cur >= 4 ? '✅ Submit Final Answer' : '📤 Send Answer';
    }
  };

  document.getElementById('chat-send').addEventListener('click', sendHandler);
  document.getElementById('chat-ans').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendHandler(); }
  });
  document.getElementById('chat-ans').focus();
}

// ── Phase 2: Technical Assessment ────────────────────────────────────────────

function renderAssessmentPhase(container, app) {
  const qs = app.assessment_questions || [];

  container.innerHTML = `
    <div class="interview-layout">

      <!-- Sidebar -->
      <div class="interview-sidebar">
        <div class="card" style="margin-bottom:var(--spacing-md)">
          <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:4px">Applying for</div>
          <strong>${app.job_title}</strong>
        </div>

        ${stepper('assessment')}

        <div class="card">
          <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:var(--spacing-sm)">Instructions</div>
          <ul style="font-size:var(--font-xs);color:var(--text-muted);padding-left:1.2rem;line-height:1.9">
            <li>Answer all ${qs.length} questions</li>
            <li>MCQs: select one best option</li>
            <li>Short answers: be precise</li>
            <li>You cannot go back after submitting</li>
          </ul>
        </div>

        <div id="assess-progress-sidebar" class="card" style="margin-top:var(--spacing-md)">
          <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:6px">Answered</div>
          <div style="font-size:var(--font-2xl);font-weight:800" id="answered-count">0</div>
          <div style="font-size:var(--font-xs);color:var(--text-muted)">/ ${qs.length}</div>
          <div class="score-bar" style="margin-top:var(--spacing-sm);height:6px">
            <div class="score-bar-fill" id="assess-progress-bar" style="width:0%"></div>
          </div>
        </div>
      </div>

      <!-- Questions -->
      <div style="flex:1">
        <div class="page-header">
          <h1 class="page-title">📝 Technical Assessment</h1>
          <p class="page-description">${qs.length} questions · Based on the role and your profile</p>
        </div>

        <form id="assess-form">
          ${qs.map((q, i) => {
            if (q.type === 'mcq') {
              return `
                <div class="card" style="margin-bottom:var(--spacing-md)" data-q="${i}">
                  <div style="display:flex;justify-content:space-between;margin-bottom:var(--spacing-md)">
                    <span style="font-weight:700;color:var(--text-muted)">Question ${i + 1}</span>
                    <span class="badge badge-applied">MCQ</span>
                  </div>
                  <p style="font-weight:600;margin-bottom:var(--spacing-md);line-height:1.6">${q.question}</p>
                  <div class="mcq-options">
                    ${(q.options || []).map((opt, oi) => `
                      <label class="mcq-option">
                        <input type="radio" name="q${i}" value="${opt.charAt(0)}" />
                        <span>${opt}</span>
                      </label>`).join('')}
                  </div>
                </div>`;
            } else {
              return `
                <div class="card" style="margin-bottom:var(--spacing-md)" data-q="${i}">
                  <div style="display:flex;justify-content:space-between;margin-bottom:var(--spacing-md)">
                    <span style="font-weight:700;color:var(--text-muted)">Question ${i + 1}</span>
                    <span class="badge badge-evaluated">Short Answer</span>
                  </div>
                  <p style="font-weight:600;margin-bottom:var(--spacing-md);line-height:1.6">${q.question}</p>
                  <textarea class="form-textarea" name="q${i}" rows="4" placeholder="Type your answer…"></textarea>
                </div>`;
            }
          }).join('')}

          <div style="text-align:center;margin-top:var(--spacing-xl);padding-bottom:var(--spacing-2xl)">
            <button type="submit" class="btn btn-success btn-lg" id="submit-assess">
              📤 Submit Assessment
            </button>
            <p style="color:var(--text-muted);font-size:var(--font-xs);margin-top:var(--spacing-sm)">
              Make sure you have answered all questions before submitting.
            </p>
          </div>
        </form>
      </div>
    </div>
  `;

  // Live progress tracking
  const updateProgress = () => {
    let answered = 0;
    qs.forEach((q, i) => {
      if (q.type === 'mcq') {
        if (document.querySelector(`input[name="q${i}"]:checked`)) answered++;
      } else {
        const ta = document.querySelector(`textarea[name="q${i}"]`);
        if (ta && ta.value.trim()) answered++;
      }
    });
    document.getElementById('answered-count').textContent = answered;
    document.getElementById('assess-progress-bar').style.width = `${(answered / qs.length) * 100}%`;
  };

  document.getElementById('assess-form').addEventListener('input', updateProgress);

  document.getElementById('assess-form').addEventListener('submit', async e => {
    e.preventDefault();

    // Validate all answered
    const unanswered = [];
    qs.forEach((q, i) => {
      if (q.type === 'mcq') {
        if (!document.querySelector(`input[name="q${i}"]:checked`)) unanswered.push(i + 1);
      } else {
        const ta = document.querySelector(`textarea[name="q${i}"]`);
        if (!ta || !ta.value.trim()) unanswered.push(i + 1);
      }
    });
    if (unanswered.length > 0) {
      showToast(`Please answer questions: ${unanswered.join(', ')}`, 'error');
      // Scroll to first unanswered
      document.querySelector(`[data-q="${unanswered[0] - 1}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const btn = document.getElementById('submit-assess');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div> Evaluating with AI… this may take 30-60 seconds';

    const answers = qs.map((q, i) => {
      if (q.type === 'mcq') {
        const sel = document.querySelector(`input[name="q${i}"]:checked`);
        return sel ? sel.value : '';
      }
      return document.querySelector(`textarea[name="q${i}"]`)?.value || '';
    });

    try {
      await api.submitAssessment(app.id, answers);
      showToast('Assessment submitted! AI is evaluating your application… 🎉', 'success');
      await renderCandidateInterview(container, app.id);
    } catch (e) {
      showToast(e.message, 'error');
      btn.disabled = false;
      btn.textContent = '📤 Submit Assessment';
    }
  });
}

// ── Phase 3: Results ──────────────────────────────────────────────────────────

function renderResults(container, app, evaluation) {
  const fb = evaluation?.feedback || {};
  const fs = evaluation?.final_score ?? app.final_score ?? 0;
  const recMap   = { strong_hire: 'rec-strong_hire', hire: 'rec-hire', maybe: 'rec-maybe', no_hire: 'rec-no_hire' };
  const recLabel = { strong_hire: '🟢 Strong Hire', hire: '🔵 Hire', maybe: '🟡 Maybe', no_hire: '🔴 No Hire' };
  const statusIcon = { evaluated: '📊', shortlisted: '✅', rejected: '❌', waitlisted: '⏸️', submitted: '⏳' };
  const scoreColor = s => s >= 70 ? 'var(--accent-success)' : s >= 50 ? 'var(--accent-warning)' : 'var(--accent-danger)';

  container.innerHTML = `
    <div style="margin-bottom:var(--spacing-md)">
      <a href="#/candidate/dashboard" class="btn btn-ghost btn-sm">← Dashboard</a>
    </div>

    <div class="page-header">
      <h1 class="page-title">${statusIcon[app.status] || '📋'} Application Results</h1>
      <p class="page-description">
        ${app.job_title} &nbsp;·&nbsp;
        <span class="badge badge-${app.status}">${app.status}</span>
      </p>
    </div>

    <div class="interview-layout">

      <!-- Sidebar -->
      <div class="interview-sidebar">
        ${stepper('results')}

        ${evaluation ? `
          <div class="score-panel" style="margin-top:var(--spacing-md)">
            <div style="font-size:var(--font-xs);color:var(--text-secondary);margin-bottom:var(--spacing-sm)">Final Score</div>
            <div class="big-score">${fs}</div>
            <div style="color:var(--text-muted);font-size:var(--font-xs);margin-top:8px">/ 100 points</div>
            ${fb.recommendation ? `
              <div style="margin-top:var(--spacing-md)">
                <span class="${recMap[fb.recommendation] || 'rec-no_hire'}">${recLabel[fb.recommendation] || fb.recommendation}</span>
              </div>` : ''}
          </div>` : ''}
      </div>

      <!-- Main content -->
      <div style="flex:1">

        ${evaluation ? `
          <!-- Score breakdown -->
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:var(--spacing-md);margin-bottom:var(--spacing-xl)">
            ${[
              { label: 'Resume Score',     val: evaluation.resume_score,     pct: 40 },
              { label: 'Interview Score',  val: evaluation.interaction_score, pct: 40 },
              { label: 'Assessment Score', val: evaluation.assessment_score,  pct: 20 },
            ].map(s => `
              <div class="stat-card">
                <div style="font-size:1.8rem;font-weight:800;color:${scoreColor(s.val)}">${s.val}</div>
                <div style="font-size:var(--font-xs);color:var(--text-secondary)">${s.label}</div>
                <div class="score-bar" style="margin-top:6px">
                  <div class="score-bar-fill" style="width:${s.val}%;background:${scoreColor(s.val)}"></div>
                </div>
                <div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:4px">Weight: ${s.pct}%</div>
              </div>`).join('')}
          </div>

          <!-- AI Feedback -->
          ${fb.summary ? `
            <div class="card" style="margin-bottom:var(--spacing-lg)">
              <div class="card-title" style="margin-bottom:var(--spacing-md)">🤖 AI Feedback</div>
              <p style="color:var(--text-secondary);line-height:1.7;margin-bottom:var(--spacing-md)">${fb.summary}</p>
              ${fb.why_selected_or_not ? `
                <div style="background:var(--bg-input);border-radius:var(--radius-md);padding:var(--spacing-md);margin-bottom:var(--spacing-md);font-size:var(--font-sm)">
                  <strong>Justification:</strong> <span style="color:var(--text-secondary)">${fb.why_selected_or_not}</span>
                </div>` : ''}
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--spacing-lg)">
                ${fb.strengths?.length ? `
                  <div>
                    <h4 style="color:var(--accent-success);margin-bottom:var(--spacing-sm)">💪 Strengths</h4>
                    ${fb.strengths.map(s => `<div class="strength-item">${s}</div>`).join('')}
                  </div>` : ''}
                ${fb.weaknesses?.length ? `
                  <div>
                    <h4 style="color:var(--accent-warning);margin-bottom:var(--spacing-sm)">📌 Areas to Improve</h4>
                    ${fb.weaknesses.map(w => `<div class="weakness-item">${w}</div>`).join('')}
                  </div>` : ''}
              </div>
            </div>` : ''}
        ` : `
          <div class="card" style="text-align:center;padding:var(--spacing-2xl)">
            <div style="font-size:3rem;margin-bottom:var(--spacing-md)">⏳</div>
            <h3>Being Evaluated</h3>
            <p style="color:var(--text-muted)">AI is processing your application. Check back shortly.</p>
          </div>`}

        <!-- Interview recap -->
        <div class="card" style="margin-bottom:var(--spacing-lg)">
          <details>
            <summary style="cursor:pointer;font-weight:600;color:var(--text-secondary);padding:var(--spacing-sm) 0">
              💬 View Interview Transcript (${(app.chat_questions || []).length} Q&A)
            </summary>
            <div style="margin-top:var(--spacing-md)">
              ${(app.chat_questions || []).map((q, i) => `
                <div class="qa-item">
                  <div class="question">Q${i+1}: ${q}</div>
                  <div class="answer">${(app.chat_answers || [])[i] || '<em style="color:var(--text-muted)">No answer</em>'}</div>
                </div>`).join('')}
            </div>
          </details>
        </div>

        ${(app.assessment_questions || []).length > 0 ? `
          <div class="card">
            <details>
              <summary style="cursor:pointer;font-weight:600;color:var(--text-secondary);padding:var(--spacing-sm) 0">
                📝 View Assessment Answers (${app.assessment_questions.length} questions)
              </summary>
              <div style="margin-top:var(--spacing-md)">
                ${app.assessment_questions.map((q, i) => {
                  const ans  = (app.assessment_answers || [])[i] || '';
                  const correct = q.type === 'mcq' && ans === q.correct_answer;
                  const wrong   = q.type === 'mcq' && ans && ans !== q.correct_answer;
                  return `<div class="qa-item">
                    <div class="question">
                      Q${i+1} <span class="badge ${q.type === 'mcq' ? 'badge-applied' : 'badge-evaluated'}" style="font-size:0.6rem;margin-left:4px">${q.type === 'mcq' ? 'MCQ' : 'Short'}</span>
                      ${q.question}
                    </div>
                    ${q.type === 'mcq'
                      ? `<div class="answer">Your answer: <strong class="${correct ? 'answer-correct' : wrong ? 'answer-wrong' : ''}">${ans || '—'}</strong>
                          ${correct ? ' ✓ Correct' : wrong ? ` ✗ (correct: ${q.correct_answer})` : ''}</div>`
                      : `<div class="answer-box">${ans || '<em style="color:var(--text-muted)">No answer</em>'}</div>`}
                  </div>`;
                }).join('')}
              </div>
            </details>
          </div>` : ''}
      </div>
    </div>
  `;
}