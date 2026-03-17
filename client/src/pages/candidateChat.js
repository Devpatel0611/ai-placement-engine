import { api } from '../api.js';
import { showToast, showLoading } from '../main.js';

export async function renderCandidateChat(container, appId) {
  showLoading(container, 'Loading interview...');

  try {
    // Get application details
    const { applications } = await api.getApplications();
    const app = applications.find(a => a.id === parseInt(appId));

    if (!app) {
      container.innerHTML = `<div class="empty-state"><div class="icon">❌</div><h3>Application not found</h3></div>`;
      return;
    }

    if (app.status !== 'in_progress') {
      // Interview already completed, show results
      renderCompletedInterview(container, app);
      return;
    }

    const questions = JSON.parse(app.questions || '[]');
    const answers = JSON.parse(app.answers || '[]');
    const totalQuestions = 5;
    const currentQ = answers.length + 1;

    container.innerHTML = `
      <div class="chat-container">
        <div class="chat-header">
          <div>
            <strong style="font-size:var(--font-lg)">🤖 AI Technical Interview</strong>
            <div style="color:var(--text-secondary); font-size:var(--font-sm); margin-top:2px">${app.job_title}</div>
          </div>
          <div style="display:flex; align-items:center; gap:var(--spacing-md)">
            <div class="chat-progress" id="chat-progress">
              ${Array.from({ length: totalQuestions }, (_, i) => `
                <div class="chat-progress-dot ${i < answers.length ? 'done' : i === answers.length ? 'active' : ''}" title="Question ${i + 1}"></div>
              `).join('')}
            </div>
            <span style="color:var(--text-secondary); font-size:var(--font-sm)">Q${currentQ}/${totalQuestions}</span>
          </div>
        </div>

        <div class="chat-messages" id="chat-messages">
          <div class="chat-bubble ai">
            <div class="sender">🤖 AI Interviewer</div>
            Welcome! I'll be conducting your technical interview for the <strong>${app.job_title}</strong> position. 
            I'll ask you ${totalQuestions} questions based on the job requirements and your resume. 
            Take your time and answer thoroughly.
          </div>

          ${questions.map((q, i) => {
            let html = `<div class="chat-bubble ai"><div class="sender">🤖 Question ${i + 1}</div>${q}</div>`;
            if (answers[i]) {
              html += `<div class="chat-bubble user"><div class="sender">You</div>${answers[i]}</div>`;
            }
            return html;
          }).join('')}
        </div>

        <div class="chat-input-area" id="chat-input-area">
          <textarea class="form-textarea" id="chat-answer" placeholder="Type your answer here... Be thorough and specific." rows="2"></textarea>
          <button class="btn btn-primary" id="chat-send">
            ${currentQ >= totalQuestions ? '✅ Submit Final Answer' : '📤 Send'}
          </button>
        </div>
      </div>
    `;

    // Scroll to bottom
    const messagesDiv = document.getElementById('chat-messages');
    messagesDiv.scrollTop = messagesDiv.scrollHeight;

    // Handle answer submission
    document.getElementById('chat-send').addEventListener('click', handleSend);
    document.getElementById('chat-answer').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });

    async function handleSend() {
      const answerInput = document.getElementById('chat-answer');
      const answer = answerInput.value.trim();
      if (!answer) return;

      const sendBtn = document.getElementById('chat-send');
      sendBtn.disabled = true;
      sendBtn.innerHTML = '<div class="spinner"></div>';

      // Add user bubble
      const userBubble = document.createElement('div');
      userBubble.className = 'chat-bubble user';
      userBubble.innerHTML = `<div class="sender">You</div>${answer}`;
      messagesDiv.appendChild(userBubble);

      answerInput.value = '';
      messagesDiv.scrollTop = messagesDiv.scrollHeight;

      try {
        const data = await api.submitAnswer(appId, answer);

        if (data.completed) {
          // Interview done - show completion
          const doneBubble = document.createElement('div');
          doneBubble.className = 'chat-bubble ai';
          doneBubble.innerHTML = `
            <div class="sender">🤖 AI Interviewer</div>
            <p>Thank you for completing the interview! 🎉</p>
            <p style="margin-top:0.5rem">Your responses have been evaluated:</p>
            <div style="margin-top:1rem">
              <p>📄 Resume Score: <strong>${data.scores.resume_score}/100</strong></p>
              <p>💬 Interview Score: <strong>${data.scores.interaction_score}/100</strong></p>
              <p>🧠 Assessment Score: <strong>${data.scores.assessment_score}/100</strong></p>
              <p style="font-size:var(--font-lg); margin-top:0.75rem">⭐ Final Score: <strong style="color:var(--accent-primary-hover)">${data.scores.final_score}/100</strong></p>
            </div>
          `;
          messagesDiv.appendChild(doneBubble);

          // Hide input, show dashboard link
          document.getElementById('chat-input-area').innerHTML = `
            <div style="text-align:center; width:100%; padding:var(--spacing-md)">
              <p style="color:var(--accent-success); font-weight:600; margin-bottom:var(--spacing-md)">✅ Interview Completed & Evaluated</p>
              <a href="#/candidate/dashboard" class="btn btn-primary">← Back to Dashboard</a>
            </div>
          `;
        } else {
          // Show next question
          const aiBubble = document.createElement('div');
          aiBubble.className = 'chat-bubble ai';
          aiBubble.innerHTML = `<div class="sender">🤖 Question ${data.question_number}</div>${data.question}`;
          messagesDiv.appendChild(aiBubble);

          sendBtn.disabled = false;
          sendBtn.innerHTML = data.question_number >= totalQuestions ? '✅ Submit Final Answer' : '📤 Send';

          // Update progress dots
          const dots = document.querySelectorAll('.chat-progress-dot');
          dots.forEach((dot, i) => {
            dot.className = `chat-progress-dot ${i < data.question_number - 1 ? 'done' : i === data.question_number - 1 ? 'active' : ''}`;
          });
        }

        messagesDiv.scrollTop = messagesDiv.scrollHeight;
      } catch (err) {
        showToast(err.message, 'error');
        sendBtn.disabled = false;
        sendBtn.textContent = '📤 Send';
      }
    }

  } catch (err) {
    container.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>Error</h3><p>${err.message}</p></div>`;
  }
}

function renderCompletedInterview(container, app) {
  container.innerHTML = `
    <div class="page-header">
      <h1 class="page-title">📋 Interview Results</h1>
      <p class="page-description">${app.job_title}</p>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-value">${app.resume_score || 0}</div>
        <div class="stat-label">Resume Score</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${app.interaction_score || 0}</div>
        <div class="stat-label">Interview Score</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${app.assessment_score || 0}</div>
        <div class="stat-label">Assessment Score</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${app.final_score || 0}</div>
        <div class="stat-label">Final Score</div>
      </div>
    </div>

    ${app.feedback ? `
      <div class="card" style="margin-bottom:var(--spacing-lg)">
        <div class="card-title" style="margin-bottom:var(--spacing-md)">AI Feedback</div>
        <p style="color:var(--text-secondary); margin-bottom:var(--spacing-md)">${app.feedback.overall || ''}</p>
        ${app.feedback.strengths?.length ? `
          <h4 style="color:var(--accent-success); margin-bottom:0.5rem">💪 Strengths</h4>
          <ul style="color:var(--text-secondary); margin-bottom:1rem; padding-left:1.5rem">
            ${app.feedback.strengths.map(s => `<li>${s}</li>`).join('')}
          </ul>
        ` : ''}
        ${app.feedback.weaknesses?.length ? `
          <h4 style="color:var(--accent-warning); margin-bottom:0.5rem">📌 Areas for Improvement</h4>
          <ul style="color:var(--text-secondary); padding-left:1.5rem">
            ${app.feedback.weaknesses.map(w => `<li>${w}</li>`).join('')}
          </ul>
        ` : ''}
      </div>
    ` : ''}

    <a href="#/candidate/dashboard" class="btn btn-secondary">← Back to Dashboard</a>
  `;
}
