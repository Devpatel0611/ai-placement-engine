import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dbGet, dbRun, dbAll } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { parseResume, generateChatQuestion, generateAssessment, evaluateCandidate } from '../services/ai.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, `resume_${req.user.id}_${Date.now()}.pdf`)
});
const upload = multer({ storage, fileFilter: (req, file, cb) => {
  if (file.mimetype === 'application/pdf') cb(null, true);
  else cb(new Error('Only PDF files allowed'), false);
}, limits: { fileSize: 10 * 1024 * 1024 } });

const router = Router();
router.use(authenticateToken, requireRole('candidate'));

// ── Profile ─────────────────────────────────────────────────────────────────────

router.post('/profile', upload.single('resume'), async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });
    if (!req.file) return res.status(400).json({ error: 'Resume PDF is required' });

    const resumeUrl = `/uploads/${req.file.filename}`;
    let resumeText = '';
    try {
      const pdfParse = (await import('pdf-parse')).default;
      const pdfData = await pdfParse(fs.readFileSync(req.file.path));
      resumeText = pdfData.text || '';
    } catch (e) {
      console.error('PDF parse error:', e.message);
    }

    // AI parsing
    let skills = [], experienceSummary = '';
    if (resumeText) {
      const parsed = await parseResume(resumeText);
      skills = parsed.skills || [];
      experienceSummary = parsed.experience_summary || '';
    }

    const existing = dbGet('SELECT id FROM candidate_profiles WHERE user_id = ?', [req.user.id]);
    if (existing) {
      dbRun('UPDATE candidate_profiles SET name=?, resume_url=?, resume_text=?, skills=?, experience_summary=? WHERE user_id=?',
        [name, resumeUrl, resumeText, JSON.stringify(skills), experienceSummary, req.user.id]);
    } else {
      dbRun('INSERT INTO candidate_profiles (user_id, name, resume_url, resume_text, skills, experience_summary) VALUES (?, ?, ?, ?, ?, ?)',
        [req.user.id, name, resumeUrl, resumeText, JSON.stringify(skills), experienceSummary]);
    }

    res.json({ message: 'Profile saved', profile: { name, resume_url: resumeUrl, skills, experience_summary: experienceSummary } });
  } catch (e) {
    console.error('Profile error:', e);
    res.status(500).json({ error: 'Failed to save profile' });
  }
});

router.get('/profile', (req, res) => {
  const p = dbGet('SELECT * FROM candidate_profiles WHERE user_id = ?', [req.user.id]);
  if (!p) return res.json({ profile: null });
  res.json({ profile: { ...p, skills: JSON.parse(p.skills || '[]') } });
});

// ── Jobs ─────────────────────────────────────────────────────────────────────────

router.get('/jobs', (req, res) => {
  const jobs = dbAll(`SELECT j.*, u.email as recruiter_email FROM jobs j JOIN users u ON j.created_by = u.id ORDER BY j.created_at DESC`);
  res.json({ jobs: jobs.map(j => {
    const cnt = dbGet('SELECT COUNT(*) as c FROM applications WHERE job_id = ?', [j.id]);
    return { ...j, skills_required: JSON.parse(j.skills_required || '[]'), applicant_count: cnt?.c || 0 };
  })});
});

router.get('/job/:id', (req, res) => {
  const job = dbGet('SELECT j.*, u.email as recruiter_email FROM jobs j JOIN users u ON j.created_by = u.id WHERE j.id=?', [parseInt(req.params.id)]);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  const app = dbGet('SELECT id, status FROM applications WHERE user_id=? AND job_id=?', [req.user.id, job.id]);
  res.json({ job: { ...job, skills_required: JSON.parse(job.skills_required || '[]') }, application: app || null });
});

// ── Application Flow ─────────────────────────────────────────────────────────────

// Step 1: Start application → get first chat question
router.post('/apply/:jobId', async (req, res) => {
  try {
    const jobId = parseInt(req.params.jobId);
    const job = dbGet('SELECT * FROM jobs WHERE id=?', [jobId]);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const existing = dbGet('SELECT id, status FROM applications WHERE user_id=? AND job_id=?', [req.user.id, jobId]);
    if (existing) return res.json({ application_id: existing.id, status: existing.status, message: 'Application already exists' });

    const profile = dbGet('SELECT * FROM candidate_profiles WHERE user_id=?', [req.user.id]);
    if (!profile || !profile.resume_text) return res.status(400).json({ error: 'Complete your profile with a resume first' });

    const result = dbRun('INSERT INTO applications (user_id, job_id, status) VALUES (?, ?, ?)', [req.user.id, jobId, 'in_progress']);
    const q = await generateChatQuestion(job.description || job.title, profile.resume_text, []);
    dbRun('UPDATE applications SET chat_questions=? WHERE id=?', [JSON.stringify([q]), result.lastInsertRowid]);

    res.json({ application_id: result.lastInsertRowid, question: q, question_number: 1, total_questions: 5, phase: 'chat' });
  } catch (e) {
    console.error('Apply error:', e);
    res.status(500).json({ error: 'Failed to apply' });
  }
});

// Step 2: Submit chat answer → get next question or transition to assessment
router.post('/chat-answer/:appId', async (req, res) => {
  try {
    const appId = parseInt(req.params.appId);
    const { answer } = req.body;
    if (!answer) return res.status(400).json({ error: 'Answer is required' });

    const app = dbGet('SELECT * FROM applications WHERE id=? AND user_id=?', [appId, req.user.id]);
    if (!app) return res.status(404).json({ error: 'Application not found' });
    if (app.status !== 'in_progress') return res.status(400).json({ error: 'Chat phase already completed' });

    const questions = JSON.parse(app.chat_questions || '[]');
    const answers = JSON.parse(app.chat_answers || '[]');
    answers.push(answer);

    if (answers.length >= 5) {
      // Chat complete → transition to assessment phase
      dbRun('UPDATE applications SET chat_answers=?, status=? WHERE id=?', [JSON.stringify(answers), 'assessment', appId]);

      // Generate assessment questions
      const job = dbGet('SELECT * FROM jobs WHERE id=?', [app.job_id]);
      const profile = dbGet('SELECT * FROM candidate_profiles WHERE user_id=?', [req.user.id]);
      const skills = JSON.parse(profile?.skills || '[]');
      const assessmentQs = await generateAssessment(job?.description || job?.title || '', profile?.resume_text || '', skills);
      dbRun('UPDATE applications SET assessment_questions=? WHERE id=?', [JSON.stringify(assessmentQs), appId]);

      return res.json({ phase: 'assessment', assessment_questions: assessmentQs, message: 'Chat completed! Now complete the technical assessment.' });
    }

    // More chat questions
    const previousQA = questions.map((q, i) => ({ q, a: answers[i] || '' }));
    const job = dbGet('SELECT * FROM jobs WHERE id=?', [app.job_id]);
    const profile = dbGet('SELECT * FROM candidate_profiles WHERE user_id=?', [req.user.id]);
    const nextQ = await generateChatQuestion(job?.description || '', profile?.resume_text || '', previousQA);
    questions.push(nextQ);

    dbRun('UPDATE applications SET chat_questions=?, chat_answers=? WHERE id=?', [JSON.stringify(questions), JSON.stringify(answers), appId]);
    res.json({ phase: 'chat', question: nextQ, question_number: questions.length, total_questions: 5 });
  } catch (e) {
    console.error('Chat answer error:', e);
    res.status(500).json({ error: 'Failed to process answer' });
  }
});

// Step 3: Submit assessment answers → run evaluation
router.post('/submit-assessment/:appId', async (req, res) => {
  try {
    const appId = parseInt(req.params.appId);
    const { answers } = req.body;  // Array of answers matching assessment_questions order
    if (!answers || !Array.isArray(answers)) return res.status(400).json({ error: 'Answers array is required' });

    const app = dbGet('SELECT * FROM applications WHERE id=? AND user_id=?', [appId, req.user.id]);
    if (!app) return res.status(404).json({ error: 'Application not found' });
    if (app.status !== 'assessment') return res.status(400).json({ error: 'Not in assessment phase' });

    const assessmentQs = JSON.parse(app.assessment_questions || '[]');
    // Merge answers into questions
    const assessmentQA = assessmentQs.map((q, i) => ({ ...q, user_answer: answers[i] || '' }));

    dbRun('UPDATE applications SET assessment_answers=?, status=? WHERE id=?', [JSON.stringify(answers), 'submitted', appId]);

    // Run full evaluation pipeline
    const job = dbGet('SELECT * FROM jobs WHERE id=?', [app.job_id]);
    const profile = dbGet('SELECT * FROM candidate_profiles WHERE user_id=?', [req.user.id]);
    const chatQs = JSON.parse(app.chat_questions || '[]');
    const chatAs = JSON.parse(app.chat_answers || '[]');
    const chatQA = chatQs.map((q, i) => ({ q, a: chatAs[i] || '' }));

    const evaluation = await evaluateCandidate(
      profile?.resume_text || '', chatQA, assessmentQA, job?.description || job?.title || ''
    );

    dbRun(`INSERT INTO evaluations (application_id, resume_score, interaction_score, assessment_score, final_score, feedback) VALUES (?,?,?,?,?,?)`,
      [appId, evaluation.resume_score, evaluation.interaction_score, evaluation.assessment_score, evaluation.final_score, JSON.stringify(evaluation.feedback)]);
    dbRun('UPDATE applications SET final_score=?, status=? WHERE id=?', [evaluation.final_score, 'evaluated', appId]);

    res.json({
      message: 'Application submitted and evaluated!',
      scores: { resume_score: evaluation.resume_score, interaction_score: evaluation.interaction_score, assessment_score: evaluation.assessment_score, final_score: evaluation.final_score },
      feedback: evaluation.feedback
    });
  } catch (e) {
    console.error('Submit assessment error:', e);
    res.status(500).json({ error: 'Failed to submit assessment' });
  }
});

// Get application state (for resuming)
router.get('/application/:appId', (req, res) => {
  const app = dbGet('SELECT * FROM applications WHERE id=? AND user_id=?', [parseInt(req.params.appId), req.user.id]);
  if (!app) return res.status(404).json({ error: 'Application not found' });

  const job = dbGet('SELECT title, description FROM jobs WHERE id=?', [app.job_id]);
  const ev = dbGet('SELECT * FROM evaluations WHERE application_id=?', [app.id]);

  res.json({
    application: {
      ...app,
      job_title: job?.title,
      chat_questions: JSON.parse(app.chat_questions || '[]'),
      chat_answers: JSON.parse(app.chat_answers || '[]'),
      assessment_questions: JSON.parse(app.assessment_questions || '[]'),
      assessment_answers: JSON.parse(app.assessment_answers || '[]'),
    },
    evaluation: ev ? { ...ev, feedback: JSON.parse(ev.feedback || '{}') } : null
  });
});

// ── Applications List ────────────────────────────────────────────────────────────

router.get('/applications', (req, res) => {
  const apps = dbAll(`
    SELECT a.*, j.title as job_title, j.skills_required,
      e.resume_score, e.interaction_score, e.assessment_score, e.feedback
    FROM applications a JOIN jobs j ON a.job_id = j.id
    LEFT JOIN evaluations e ON e.application_id = a.id
    WHERE a.user_id = ? ORDER BY a.created_at DESC
  `, [req.user.id]);

  res.json({ applications: apps.map(a => ({
    ...a, skills_required: JSON.parse(a.skills_required || '[]'),
    feedback: a.feedback ? JSON.parse(a.feedback) : null
  }))});
});

export default router;
