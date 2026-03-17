import { api } from '../api.js';
import { showToast, showLoading } from '../main.js';

export async function renderCandidateProfile(container) {
  showLoading(container, 'Loading profile...');
  try {
    const { profile } = await api.getProfile();

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">👤 My Profile</h1>
        <p class="page-description">Upload your resume — AI will extract your skills and personalise your interview.</p>
      </div>

      ${profile ? `
        <div class="card" style="margin-bottom:var(--spacing-xl);border-color:var(--accent-success)">
          <div class="card-header">
            <div>
              <div class="card-title">${profile.name}</div>
              <div class="card-subtitle">Profile complete</div>
            </div>
            <span class="badge badge-shortlisted">✓ Ready to Apply</span>
          </div>

          ${profile.experience_summary ? `
            <div style="margin-top:var(--spacing-md);padding:var(--spacing-md);background:var(--bg-input);border-radius:var(--radius-md)">
              <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:4px">AI Summary</div>
              <p style="color:var(--text-secondary);font-size:var(--font-sm);line-height:1.7">${profile.experience_summary}</p>
            </div>` : ''}

          ${profile.skills?.length ? `
            <div style="margin-top:var(--spacing-md)">
              <div style="font-size:var(--font-xs);color:var(--text-muted);margin-bottom:var(--spacing-sm)">
                AI-Extracted Skills (${profile.skills.length})
              </div>
              <div class="skills-list">
                ${profile.skills.map(s => `<span class="skill-tag">${s}</span>`).join('')}
              </div>
            </div>` : ''}

          <div style="margin-top:var(--spacing-md)">
            <a href="${profile.resume_url}" target="_blank" class="btn btn-secondary btn-sm">📄 View Resume PDF</a>
          </div>
        </div>` : `
        <div class="card" style="margin-bottom:var(--spacing-xl);text-align:center;padding:var(--spacing-2xl)">
          <div style="font-size:3rem;margin-bottom:var(--spacing-md)">📋</div>
          <h3 style="margin-bottom:var(--spacing-sm)">No Profile Yet</h3>
          <p style="color:var(--text-secondary)">Fill out the form below to get started. A complete profile is required to apply for jobs.</p>
        </div>`}

      <!-- Upload form -->
      <div class="card">
        <div class="card-title" style="margin-bottom:var(--spacing-lg)">
          ${profile ? '🔄 Update Profile' : '✅ Create Profile'}
        </div>

        <form id="profile-form">
          <div class="form-group">
            <label class="form-label">Full Name *</label>
            <input type="text" class="form-input" id="p-name" value="${profile?.name || ''}" placeholder="Enter your full name" required />
          </div>

          <div class="form-group">
            <label class="form-label">Resume PDF ${profile ? '(leave empty to keep current)' : '*'}</label>
            <div style="border:2px dashed var(--border-light);border-radius:var(--radius-md);padding:var(--spacing-xl);text-align:center;cursor:pointer;transition:all var(--transition-fast)" id="drop-zone">
              <div style="font-size:2rem;margin-bottom:var(--spacing-sm)">📄</div>
              <p style="color:var(--text-secondary);font-size:var(--font-sm)">Drag &amp; drop your PDF here, or click to browse</p>
              <p style="color:var(--text-muted);font-size:var(--font-xs);margin-top:4px">PDF only · Max 10 MB</p>
              <input type="file" class="form-file-input" id="p-resume" accept=".pdf" style="display:none" ${profile ? '' : 'required'} />
            </div>
            <div id="file-name" style="margin-top:var(--spacing-sm);font-size:var(--font-sm);color:var(--accent-success);display:none"></div>
          </div>

          <div style="background:var(--bg-input);border-radius:var(--radius-md);padding:var(--spacing-md);margin-bottom:var(--spacing-lg)">
            <h4 style="color:var(--accent-primary-hover);font-size:var(--font-sm);margin-bottom:var(--spacing-sm)">🤖 What happens after upload?</h4>
            <ul style="font-size:var(--font-xs);color:var(--text-muted);padding-left:1.2rem;line-height:1.9">
              <li>AI reads your resume text</li>
              <li>Skills are automatically extracted</li>
              <li>A summary is generated</li>
              <li>Interview questions are tailored to your background</li>
            </ul>
          </div>

          <button type="submit" class="btn btn-primary btn-lg" id="p-btn" style="width:100%">
            ${profile ? '🔄 Update Profile' : '✅ Create Profile'}
          </button>
        </form>
      </div>
    `;

    // File drag-and-drop + click
    const dropZone  = document.getElementById('drop-zone');
    const fileInput = document.getElementById('p-resume');
    const fileName  = document.getElementById('file-name');

    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.style.borderColor = 'var(--accent-primary)'; });
    dropZone.addEventListener('dragleave', () => { dropZone.style.borderColor = 'var(--border-light)'; });
    dropZone.addEventListener('drop', e => {
      e.preventDefault();
      dropZone.style.borderColor = 'var(--border-light)';
      const file = e.dataTransfer.files[0];
      if (file) {
        const dt = new DataTransfer();
        dt.items.add(file);
        fileInput.files = dt.files;
        showFileName(file.name);
      }
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files[0]) showFileName(fileInput.files[0].name);
    });

    function showFileName(name) {
      fileName.textContent = `✓ Selected: ${name}`;
      fileName.style.display = 'block';
      dropZone.style.borderColor = 'var(--accent-success)';
    }

    document.getElementById('profile-form').addEventListener('submit', async e => {
      e.preventDefault();
      const btn  = document.getElementById('p-btn');
      const name = document.getElementById('p-name').value.trim();
      const file = fileInput.files[0];

      if (!name) { showToast('Name is required', 'error'); return; }
      if (!profile && !file) { showToast('Resume PDF is required', 'error'); return; }

      btn.disabled = true;
      btn.innerHTML = '<div class="spinner"></div> Parsing resume with AI…';

      try {
        const fd = new FormData();
        fd.append('name', name);
        if (file) fd.append('resume', file);
        const result = await api.saveProfile(fd);

        const skills = result.profile?.skills || [];
        showToast(`Profile saved! ${skills.length} skills extracted. ✅`, 'success');
        await renderCandidateProfile(container);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = profile ? '🔄 Update Profile' : '✅ Create Profile';
      }
    });
  } catch (e) {
    container.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>${e.message}</h3></div>`;
  }
}