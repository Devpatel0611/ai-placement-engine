import { Router } from 'express';
import { dbGet, dbRun, dbAll, saveDb } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { generateJobFromPrompt } from '../services/ai.js';

const router = Router();
router.use(authenticateToken, requireRole('recruiter'));

// ── AI Job Creation ──────────────────────────────────────────────────────────────

router.post('/generate-job', async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
    const jobData = await generateJobFromPrompt(prompt);
    res.json({ job: jobData });
  } catch (e) {
    console.error('Generate job error:', e);
    res.status(500).json({ error: 'Failed to generate job from prompt' });
  }
});

router.post('/post-job', (req, res) => {
  try {
    const { title, description, skills_required, max_candidates, difficulty, deadline } = req.body;
    if (!title) return res.status(400).json({ error: 'Job title is required' });
    if (!max_candidates) return res.status(400).json({ error: 'Max candidates is required' });

    const result = dbRun(
      'INSERT INTO jobs (title, description, skills_required, max_candidates, difficulty, deadline, created_by) VALUES (?,?,?,?,?,?,?)',
      [title, description || '', JSON.stringify(skills_required || []), max_candidates || 10, difficulty || 'medium', deadline || null, req.user.id]
    );
    res.status(201).json({ message: 'Job posted', job_id: result.lastInsertRowid });
  } catch (e) {
    console.error('Post job error:', e);
    res.status(500).json({ error: 'Failed to post job' });
  }
});

// ── Dashboard with Insights ──────────────────────────────────────────────────────

router.get('/dashboard', (req, res) => {
  const jobs = dbAll('SELECT * FROM jobs WHERE created_by=? ORDER BY created_at DESC', [req.user.id]);

  let totalApplicants = 0, totalEvaluated = 0, totalShortlisted = 0;
  let allScores = [], allSkills = {};

  const jobStats = jobs.map(j => {
    const total = dbGet('SELECT COUNT(*) as c FROM applications WHERE job_id=?', [j.id])?.c || 0;
    const evaluated = dbGet("SELECT COUNT(*) as c FROM applications WHERE job_id=? AND status IN ('evaluated','shortlisted','waitlisted','rejected')", [j.id])?.c || 0;
    const shortlisted = dbGet("SELECT COUNT(*) as c FROM applications WHERE job_id=? AND status='shortlisted'", [j.id])?.c || 0;
    const avgScore = dbGet("SELECT AVG(final_score) as avg FROM applications WHERE job_id=? AND final_score > 0", [j.id])?.avg || 0;

    totalApplicants += total;
    totalEvaluated += evaluated;
    totalShortlisted += shortlisted;

    // Collect scores for overall analytics
    const scores = dbAll("SELECT final_score FROM applications WHERE job_id=? AND final_score > 0", [j.id]);
    scores.forEach(s => allScores.push(s.final_score));

    // Collect skill distribution
    const reqSkills = JSON.parse(j.skills_required || '[]');
    reqSkills.forEach(sk => { allSkills[sk] = (allSkills[sk] || 0) + 1; });

    return {
      ...j, skills_required: JSON.parse(j.skills_required || '[]'),
      total_applicants: total, evaluated_count: evaluated, shortlisted_count: shortlisted,
      avg_score: Math.round(avgScore * 10) / 10
    };
  });

  // Top candidates across all jobs
  const topCandidates = dbAll(`
    SELECT a.id, a.final_score, a.status, cp.name, j.title as job_title
    FROM applications a
    JOIN candidate_profiles cp ON cp.user_id = a.user_id
    JOIN jobs j ON j.id = a.job_id
    WHERE j.created_by = ? AND a.final_score > 0
    ORDER BY a.final_score DESC LIMIT 5
  `, [req.user.id]);

  // Skill distribution (top 10)
  const skillDistribution = Object.entries(allSkills)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([skill, count]) => ({ skill, count }));

  const overallAvg = allScores.length > 0 ? Math.round((allScores.reduce((a, b) => a + b, 0) / allScores.length) * 10) / 10 : 0;

  res.json({
    metrics: { total_jobs: jobs.length, total_applicants: totalApplicants, total_evaluated: totalEvaluated, total_shortlisted: totalShortlisted, average_score: overallAvg },
    jobs: jobStats,
    top_candidates: topCandidates,
    skill_distribution: skillDistribution
  });
});

// ── Job Detail with Applicants ───────────────────────────────────────────────────

router.get('/job/:id', (req, res) => {
  const job = dbGet('SELECT * FROM jobs WHERE id=? AND created_by=?', [parseInt(req.params.id), req.user.id]);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const { sort_by, filter_status } = req.query;

  let query = `
    SELECT a.*, cp.name, cp.resume_url, cp.skills,
      e.resume_score, e.interaction_score, e.assessment_score, e.feedback
    FROM applications a
    JOIN candidate_profiles cp ON cp.user_id = a.user_id
    LEFT JOIN evaluations e ON e.application_id = a.id
    WHERE a.job_id = ?
  `;
  const params = [job.id];

  if (filter_status) { query += ' AND a.status = ?'; params.push(filter_status); }

  if (sort_by === 'score_asc') query += ' ORDER BY a.final_score ASC';
  else if (sort_by === 'name') query += ' ORDER BY cp.name ASC';
  else query += ' ORDER BY a.final_score DESC';

  const applicants = dbAll(query, params);

  const avgScore = dbGet("SELECT AVG(final_score) as avg FROM applications WHERE job_id=? AND final_score > 0", [job.id])?.avg || 0;

  res.json({
    job: { ...job, skills_required: JSON.parse(job.skills_required || '[]') },
    applicants: applicants.map(a => ({
      ...a, skills: JSON.parse(a.skills || '[]'),
      feedback: a.feedback ? JSON.parse(a.feedback) : null
    })),
    stats: { avg_score: Math.round(avgScore * 10) / 10, total: applicants.length }
  });
});

// ── Candidate Detail ─────────────────────────────────────────────────────────────

router.get('/candidate/:appId', (req, res) => {
  const app = dbGet(`
    SELECT a.*, cp.name, cp.resume_url, cp.resume_text, cp.skills, cp.experience_summary,
      j.title as job_title, j.description as job_description, j.skills_required as job_skills,
      e.resume_score, e.interaction_score, e.assessment_score,
      e.final_score as eval_final_score, e.feedback
    FROM applications a
    JOIN candidate_profiles cp ON cp.user_id = a.user_id
    JOIN jobs j ON j.id = a.job_id
    LEFT JOIN evaluations e ON e.application_id = a.id
    WHERE a.id = ?
  `, [parseInt(req.params.appId)]);

  if (!app) return res.status(404).json({ error: 'Application not found' });
  const owns = dbGet('SELECT id FROM jobs WHERE id=? AND created_by=?', [app.job_id, req.user.id]);
  if (!owns) return res.status(403).json({ error: 'Access denied' });

  res.json({
    candidate: {
      ...app,
      chat_questions: JSON.parse(app.chat_questions || '[]'),
      chat_answers: JSON.parse(app.chat_answers || '[]'),
      assessment_questions: JSON.parse(app.assessment_questions || '[]'),
      assessment_answers: JSON.parse(app.assessment_answers || '[]'),
      skills: JSON.parse(app.skills || '[]'),
      job_skills: JSON.parse(app.job_skills || '[]'),
      feedback: app.feedback ? JSON.parse(app.feedback) : null
    }
  });
});

// ── Manual Status Update ─────────────────────────────────────────────────────────

router.put('/candidate/:appId/status', (req, res) => {
  try {
    const appId = parseInt(req.params.appId);
    const { status } = req.body;
    const allowed = ['shortlisted', 'rejected', 'waitlisted', 'evaluated'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${allowed.join(', ')}` });
    }

    // Ensure this application belongs to a job owned by this recruiter
    const app = dbGet(`
      SELECT a.id FROM applications a
      JOIN jobs j ON j.id = a.job_id
      WHERE a.id = ? AND j.created_by = ?
    `, [appId, req.user.id]);
    if (!app) return res.status(404).json({ error: 'Application not found' });

    dbRun('UPDATE applications SET status = ? WHERE id = ?', [status, appId]);
    res.json({ message: `Status updated to ${status}`, status });
  } catch (e) {
    console.error('Update status error:', e);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// ── Shortlisting ─────────────────────────────────────────────────────────────────

router.post('/shortlist/:jobId', (req, res) => {
  try {
    const jobId = parseInt(req.params.jobId);
    const job = dbGet('SELECT * FROM jobs WHERE id=? AND created_by=?', [jobId, req.user.id]);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const apps = dbAll("SELECT id, final_score FROM applications WHERE job_id=? AND status='evaluated' ORDER BY final_score DESC", [jobId]);
    if (apps.length === 0) return res.status(400).json({ error: 'No evaluated candidates to shortlist' });

    const max = job.max_candidates || 10;
    let shortlisted = 0, waitlisted = 0;

    apps.forEach((a, i) => {
      if (i < max) { dbRun('UPDATE applications SET status=? WHERE id=?', ['shortlisted', a.id]); shortlisted++; }
      else { dbRun('UPDATE applications SET status=? WHERE id=?', ['waitlisted', a.id]); waitlisted++; }
    });

    // Reject anyone still 'submitted' (not yet evaluated)
    dbRun("UPDATE applications SET status='rejected' WHERE job_id=? AND status='submitted'", [jobId]);
    saveDb();

    res.json({
      message: `Shortlisted ${shortlisted} out of ${apps.length} candidates`,
      shortlisted_count: shortlisted, waitlisted_count: waitlisted,
      cutoff_score: shortlisted > 0 ? apps[Math.min(shortlisted, apps.length) - 1].final_score : 0
    });
  } catch (e) {
    console.error('Shortlist error:', e);
    res.status(500).json({ error: 'Failed to generate shortlist' });
  }
});

export default router;