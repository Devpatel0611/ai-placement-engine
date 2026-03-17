import dotenv from 'dotenv';
dotenv.config();

/*
 * ─────────────────────────────────────────────────────────────────
 *  AI Provider: GROQ  (100% Free — no credit card needed)
 *  Get your free key at: https://console.groq.com/keys
 *  Add to server/.env:   GROQ_API_KEY=gsk_...
 *
 *  Free limits: 30 requests/min, 14,400 req/day — plenty for dev
 *  Models used: llama-3.1-8b-instant (fast) + gemma2-9b-it (fallback)
 * ─────────────────────────────────────────────────────────────────
 */

const GROQ_URL      = 'https://api.groq.com/openai/v1/chat/completions';
const PRIMARY_MODEL  = process.env.AI_MODEL  || 'llama-3.1-8b-instant';
const FALLBACK_MODEL = process.env.AI_MODEL2 || 'gemma2-9b-it';

// ── Core API call ─────────────────────────────────────────────────────────────

async function callAI(prompt, { maxTokens = 1024, temperature = 0.4 } = {}) {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    throw new Error(
      'GROQ_API_KEY is not set.\n' +
      '  1. Go to https://console.groq.com/keys\n' +
      '  2. Sign up free (no credit card)\n' +
      '  3. Create a key and add it to server/.env as GROQ_API_KEY=gsk_...'
    );
  }

  const makeRequest = async (model) =>
    fetch(GROQ_URL, {
      method:  'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type':  'application/json',
      },
      body: JSON.stringify({
        model,
        messages:    [{ role: 'user', content: prompt }],
        max_tokens:  maxTokens,
        temperature,
      }),
    });

  let res = await makeRequest(PRIMARY_MODEL);

  if (!res.ok) {
    const status = res.status;
    console.warn(`[AI] ${PRIMARY_MODEL} failed (${status}), trying ${FALLBACK_MODEL}...`);
    res = await makeRequest(FALLBACK_MODEL);
  }

  if (!res.ok) {
    const errText = await res.text();
    // Parse Groq error for a helpful message
    try {
      const err = JSON.parse(errText);
      const msg = err?.error?.message || errText;
      if (res.status === 429) throw new Error(`Rate limit hit — wait a moment and retry. (${msg})`);
      if (res.status === 401) throw new Error(`Invalid GROQ_API_KEY. Check server/.env`);
      throw new Error(`Groq API error ${res.status}: ${msg}`);
    } catch (e) {
      throw e instanceof SyntaxError ? new Error(`Groq API error ${res.status}: ${errText.slice(0, 200)}`) : e;
    }
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? '';
}

// ── JSON helpers ──────────────────────────────────────────────────────────────

function cleanJson(text) {
  let s = text.trim();
  // Strip markdown code fences
  if (s.startsWith('```json')) s = s.slice(7);
  else if (s.startsWith('```'))   s = s.slice(3);
  if (s.endsWith('```')) s = s.slice(0, -3);
  // Trim anything after the last closing bracket
  const last = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (last !== -1) s = s.slice(0, last + 1);
  return s.trim();
}

function safeParseJson(text, fallback) {
  // First try direct parse
  try { return JSON.parse(cleanJson(text)); } catch {}

  // Try to extract JSON object from surrounding text
  const objMatch = text.match(/\{[\s\S]*\}/);
  if (objMatch) {
    try { return JSON.parse(cleanJson(objMatch[0])); } catch {}
  }

  // Try to extract JSON array from surrounding text
  const arrMatch = text.match(/\[[\s\S]*\]/);
  if (arrMatch) {
    try { return JSON.parse(cleanJson(arrMatch[0])); } catch {}
  }

  return fallback;
}

// ── Resume Parsing ────────────────────────────────────────────────────────────

export async function parseResume(resumeText) {
  const prompt = `You are a JSON API. Extract skills from this resume.

Output ONLY a raw JSON object. Do not write anything before or after the JSON.
Do not use markdown. Do not explain. Just output the JSON.

Required format:
{"skills":["skill1","skill2","skill3"],"experience_summary":"one sentence about the candidate"}

RESUME TEXT:
${resumeText.substring(0, 4000)}

JSON output:`;

  try {
    const raw = await callAI(prompt, { maxTokens: 700, temperature: 0.1 });
    console.log('[parseResume] raw:', raw.slice(0, 200));

    // Try to find JSON even if wrapped in text
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    const toParse   = jsonMatch ? jsonMatch[0] : raw;
    const parsed    = safeParseJson(toParse, null);

    if (parsed && Array.isArray(parsed.skills)) {
      return {
        skills:             parsed.skills.filter(s => typeof s === 'string'),
        experience_summary: String(parsed.experience_summary || parsed.summary || ''),
      };
    }

    // Model returned full resume structure — extract skills from known fields
    if (parsed && typeof parsed === 'object') {
      const candidates = [
        parsed.skills, parsed.technical_skills, parsed.key_skills,
        parsed.technologies, parsed.tools, parsed.frameworks, parsed.languages,
        parsed.competencies, parsed.core_competencies,
      ].filter(Boolean);

      let flat = [];
      for (const c of candidates) {
        if (Array.isArray(c))           flat.push(...c);
        else if (typeof c === 'object') flat.push(...Object.values(c).flat());
        else if (typeof c === 'string') flat.push(...c.split(/[,;]/));
      }
      flat = [...new Set(flat.map(s => String(s).trim()).filter(Boolean))];

      const summary =
        parsed.experience_summary || parsed.summary ||
        parsed.professional_summary || parsed.objective || '';

      if (flat.length > 0) return { skills: flat, experience_summary: String(summary) };
    }

    // Last resort: keyword scan
    console.warn('[parseResume] JSON parse failed — using keyword extraction');
    return extractSkillsFromText(resumeText);

  } catch (e) {
    console.error('[parseResume]', e.message);
    return extractSkillsFromText(resumeText);
  }
}

// Keyword fallback — zero API calls, always works
function extractSkillsFromText(text) {
  const known = [
    'Python','JavaScript','TypeScript','Java','C++','C#','Go','Rust','Ruby','PHP','Swift','Kotlin','R',
    'React','Vue','Angular','Next.js','Nuxt','Svelte','Node.js','Express','Django','Flask','FastAPI',
    'Spring','Laravel','Rails',
    'SQL','MySQL','PostgreSQL','MongoDB','Redis','SQLite','Oracle','Cassandra','DynamoDB','Firebase',
    'AWS','Azure','GCP','Docker','Kubernetes','Terraform','Ansible','Jenkins','GitHub Actions','CI/CD',
    'Machine Learning','Deep Learning','NLP','Computer Vision','TensorFlow','PyTorch','Keras',
    'scikit-learn','Pandas','NumPy','Matplotlib','OpenCV','NLTK','spaCy','LangChain','OpenAI',
    'HTML','CSS','Tailwind','Bootstrap','GraphQL','REST','Git','Linux','Bash',
    'Agile','Scrum','DevOps','Data Science','Excel','Power BI','Tableau','Spark','Hadoop','Flutter',
  ];
  const lower = text.toLowerCase();
  const found = known.filter(s => lower.includes(s.toLowerCase()));
  return { skills: found, experience_summary: '' };
}

// ── Job Generation ────────────────────────────────────────────────────────────

export async function generateJobFromPrompt(userPrompt) {
  const deadline = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

  const prompt = `You are an HR assistant. Convert this hiring request into a job posting.
Return ONLY valid JSON — no explanation, no markdown.

Request: "${userPrompt}"

{
  "title": "Job Title",
  "description": "Detailed 2-3 paragraph job description",
  "skills_required": ["skill1", "skill2", "skill3"],
  "max_candidates": 10,
  "difficulty": "medium",
  "deadline": "${deadline}"
}

Rules:
- difficulty must be: easy, medium, or hard
- max_candidates: use the number from the request, else 10`;

  try {
    const raw    = await callAI(prompt, { maxTokens: 1024, temperature: 0.5 });
    const parsed = safeParseJson(raw, null);
    if (parsed && parsed.title) return parsed;
    throw new Error('AI returned invalid job structure');
  } catch (e) {
    console.error('[generateJobFromPrompt]', e.message);
    throw new Error(`Failed to generate job: ${e.message}`);
  }
}

// ── Interview Question ────────────────────────────────────────────────────────

export async function generateChatQuestion(jobDesc, resumeText, previousQA = []) {
  const history = previousQA
    .map((qa, i) => `Q${i + 1}: ${qa.q}\nA${i + 1}: ${qa.a}`)
    .join('\n\n');
  const qNum = previousQA.length + 1;

  const prompt = `You are a senior technical interviewer for campus placements.

JOB: ${jobDesc}

CANDIDATE RESUME:
${(resumeText || 'Not available').substring(0, 2500)}
${history ? `\nPREVIOUS Q&A:\n${history}\n` : ''}
Generate interview question ${qNum} of 5.

Rules:
- Must relate to BOTH the job requirements AND something in the candidate's resume
- Difficulty: Q1-Q2 fundamentals → Q3 intermediate → Q4-Q5 advanced/scenario
- Do NOT repeat topics already covered above
- Return ONLY the question text — no numbering, no preamble`;

  try {
    const raw = await callAI(prompt, { maxTokens: 256, temperature: 0.7 });
    return raw.trim() || 'Describe a challenging technical problem you solved and your approach.';
  } catch (e) {
    console.error('[generateChatQuestion]', e.message);
    return 'Describe a challenging technical problem you solved and your approach.';
  }
}

// ── Assessment ────────────────────────────────────────────────────────────────

export async function generateAssessment(jobDesc, resumeText, skills) {
  const prompt = `Create a technical assessment for a candidate.
Return ONLY a valid JSON array — no explanation, no markdown.

JOB: ${jobDesc}
SKILLS: ${(skills || []).join(', ')}
RESUME: ${(resumeText || '').substring(0, 1500)}

Exactly 5 questions: 3 MCQ + 2 short-answer.

[
  {
    "type": "mcq",
    "question": "Question text?",
    "options": ["A) option", "B) option", "C) option", "D) option"],
    "correct_answer": "A"
  },
  {
    "type": "short_answer",
    "question": "Question text?",
    "expected_keywords": ["keyword1", "keyword2"]
  }
]

Requirements: test practical skills from the job, one clearly correct MCQ answer.`;

  const fallback = [
    { type:'mcq', question:'What is the time complexity of binary search?', options:['A) O(n)','B) O(log n)','C) O(n²)','D) O(1)'], correct_answer:'B' },
    { type:'mcq', question:'Which data structure follows LIFO?', options:['A) Queue','B) Array','C) Stack','D) Linked List'], correct_answer:'C' },
    { type:'mcq', question:'What does REST stand for?', options:['A) Representational State Transfer','B) Remote Execution Standard','C) Request State Transition','D) Resource State Transfer'], correct_answer:'A' },
    { type:'short_answer', question:'Explain the key differences between SQL and NoSQL databases.', expected_keywords:['schema','relational','flexible','scalability'] },
    { type:'short_answer', question:'What is the purpose of version control systems like Git?', expected_keywords:['tracking','collaboration','branches','history'] },
  ];

  try {
    const raw    = await callAI(prompt, { maxTokens: 1200, temperature: 0.4 });
    const parsed = safeParseJson(raw, null);
    if (Array.isArray(parsed) && parsed.length >= 3) return parsed;
    console.warn('[generateAssessment] bad response, using fallback');
    return fallback;
  } catch (e) {
    console.error('[generateAssessment]', e.message);
    return fallback;
  }
}

// ── Evaluation ────────────────────────────────────────────────────────────────

export async function evaluateCandidate(resumeText, chatQA, assessmentQA, jobDesc) {
  const chatSection = chatQA
    .map((qa, i) => `Q${i+1}: ${qa.q}\nA${i+1}: ${qa.a || '[No answer]'}`)
    .join('\n\n');

  const assessSection = assessmentQA
    .map((qa, i) => {
      if (qa.type === 'mcq') {
        const ok = qa.user_answer === qa.correct_answer;
        return `MCQ${i+1}: ${qa.question} | Correct: ${qa.correct_answer} | Given: ${qa.user_answer || 'blank'} — ${ok ? 'CORRECT' : 'WRONG'}`;
      }
      return `Short${i+1}: ${qa.question}\nAnswer: ${qa.user_answer || '[No answer]'}`;
    })
    .join('\n\n');

  const prompt = `You are a strict campus placement evaluator.
Return ONLY valid JSON — no explanation, no markdown.

JOB: ${jobDesc}

RESUME:
${(resumeText || '').substring(0, 2500)}

INTERVIEW (5 questions):
${chatSection || 'No data'}

ASSESSMENT (5 questions):
${assessSection || 'No data'}

Scoring (strict — 70+ only for genuinely strong performance):
- resume_score 0-100: skills match, projects, education
- interaction_score 0-100: answer depth, accuracy, communication
- assessment_score 0-100: MCQ correctness (each 20pts) + short-answer quality

{
  "resume_score": 0,
  "interaction_score": 0,
  "assessment_score": 0,
  "feedback": {
    "strengths": ["strength1", "strength2", "strength3"],
    "weaknesses": ["weakness1", "weakness2"],
    "summary": "3-4 sentence overall assessment",
    "why_selected_or_not": "1-2 sentence hire/no-hire justification",
    "recommendation": "hire"
  }
}

recommendation must be exactly one of: strong_hire, hire, maybe, no_hire`;

  try {
    const raw = await callAI(prompt, { maxTokens: 1024, temperature: 0.3 });
    const ev  = safeParseJson(raw, null);
    if (!ev || typeof ev.resume_score !== 'number') throw new Error('malformed JSON');
    ev.final_score = Math.round(
      ev.resume_score * 0.4 + ev.interaction_score * 0.4 + ev.assessment_score * 0.2
    );
    return ev;
  } catch (e) {
    console.error('[evaluateCandidate]', e.message);
    return {
      resume_score: 0, interaction_score: 0, assessment_score: 0, final_score: 0,
      feedback: {
        strengths: [], weaknesses: ['Evaluation failed'],
        summary: 'An error occurred during AI evaluation.',
        why_selected_or_not: 'Unable to evaluate at this time.',
        recommendation: 'no_hire',
      },
    };
  }
}