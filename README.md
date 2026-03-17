# AI Placement Engine

An AI-powered campus placement platform where candidates go through automated interviews and recruiters get smart shortlisting .


---


**Candidate Side**
- Upload resume → AI extracts skills automatically
- Apply to jobs → AI chat interview (5 questions)
- Technical assessment (3 MCQ + 2 short answer)
- View scores and AI feedback

**Recruiter Side**
- Create job postings using plain English (AI generates description)
- Analytics dashboard with charts and metrics
- View complete candidate profiles with scores
- One-click auto-shortlist top N candidates

---

##  Tech Stack

| Layer      | Technology                        |
|------------|-----------------------------------|
| Frontend   | Vanilla JS + Vite                 |
| Backend    | Node.js + Express                 |
| Database   | SQL.js (SQLite in-process)        |
| AI         | Groq API (free) — llama-3.1-8b   |
| Auth       | JWT + bcrypt                      |
| File Upload| Multer + pdf-parse                |

---

## Prerequisites

Make sure you have these installed:

- **Node.js** v18 or higher → https://nodejs.org
- **npm** (comes with Node.js)

Check your versions:
```bash
node --version   # should show v18+
npm --version    # should show 9+
```

---

##  Getting Free Groq API Key

Groq is completely free — no credit card required.

1. Go to **https://console.groq.com/keys**
2. Click **Sign Up** → create a free account
3. After login, click **Create API Key**
4. Give it any name (e.g. `placement-engine`)
5. Copy the key — it starts with `gsk_...`

> **Free limits:** 30 requests/min · 14,400 requests/day — more than enough for development and testing.

---

## Project Setup

### 1. Extract the project

You should have this structure:
```
Agentic_HR_Tool/
├── client/         ← Frontend (Vite)
└── server/         ← Backend (Express)
```

### 2. Configure environment variables

Open `server/.env` and paste your Groq API key:

```env
PORT=3000
JWT_SECRET=ai-placement-engine-secret-key-change-in-production
GROQ_API_KEY=gsk_your_actual_key_here
```

### 3. Install server dependencies

```bash
cd server
npm install
```

### 4. Install client dependencies

```bash
cd ../client
npm install
```

---

##  Running the App

You need **two terminals** open at the same time.

### Terminal 1 — Start the Backend

```bash
cd server
node server.js
```

Expected output:
```
 Database initialized
 AI Placement Engine server running on http://localhost:3000
```

### Terminal 2 — Start the Frontend

```bash
cd client
npm run dev
```

Expected output:
```
  VITE v5.x.x  ready in xxx ms
  ➜  Local:   http://localhost:5173/
```

### Open in Browser

Navigate to: **http://localhost:5173**

---

##  How to Use

### As a Candidate

1. Open `http://localhost:5173`
2. Click **Sign Up** → select **Candidate** → create account
3. Go to **Profile** → enter your name → upload your resume (PDF only)
4. Wait ~5 seconds for AI to extract your skills
5. Go to **Dashboard** → click **Apply Now** on any job
6. Complete the **AI Chat Interview** (5 personalised questions)
7. Complete the **Technical Assessment** (3 MCQ + 2 short answer)
8. View your **scores and AI feedback** on the results page

### As a Recruiter

1. Click **Sign Up** → select **Recruiter** → create account
2. Click **Create New Job** → describe your need in plain English
   - Example: *"Need 5 senior React developers with Node.js experience, medium difficulty"*
3. Review the AI-generated job posting → click **Post This Job**
4. Go to **Dashboard** → see real-time analytics and applicants
5. Click any job → view all candidates sorted by score
6. Click **Auto-Shortlist** → top N candidates are selected automatically
7. Click any candidate → see full profile, interview transcript, and AI insights

---

## 📂Folder Structure

```
Agentic_HR_Tool/
│
├── server/
│   ├── server.js                 ← Express app entry point
│   ├── db.js                     ← SQLite database + schema
│   ├── .env                      ← API keys (edit this!)
│   ├── package.json
│   ├── middleware/
│   │   └── auth.js               ← JWT authentication middleware
│   ├── routes/
│   │   ├── auth.js               ← POST /api/auth/login, /signup
│   │   ├── candidate.js          ← /api/candidate/*
│   │   └── recruiter.js          ← /api/recruiter/*
│   ├── services/
│   │   └── ai.js                 ← All Groq AI calls (edit models here)
│   └── uploads/                  ← Resume PDFs stored here
│
└── client/
    ├── index.html
    ├── vite.config.js
    └── src/
        ├── main.js               ← Router + navigation
        ├── api.js                ← API calls to backend
        ├── index.css             ← All styles
        └── pages/
            ├── login.js
            ├── signup.js
            ├── candidateDashboard.js
            ├── candidateProfile.js
            ├── candidateInterview.js
            ├── recruiterDashboard.js
            ├── recruiterCreateJob.js
            ├── recruiterJobDetail.js
            └── recruiterCandidateDetail.js
```


##  AI Models (Groq Free)

| Function             | Model Used               |
|----------------------|--------------------------|
| Resume parsing       | `llama-3.1-8b-instant`   |
| Job generation       | `llama-3.1-8b-instant`   |
| Interview questions  | `llama-3.1-8b-instant`   |
| Assessment questions | `llama-3.1-8b-instant`   |
| Candidate evaluation | `llama-3.1-8b-instant`   |
| Fallback model       | `gemma2-9b-it`           |


## Scoring Formula

```
Final Score = (Resume × 40%) + (Interview × 40%) + (Assessment × 20%)
```

| Score Range | Recommendation  |
|-------------|-----------------|
| 80 – 100    | Strong Hire  |
| 60 – 79     |  Hire         |
| 40 – 59     |  Maybe        |
| 0 – 39      |  No Hire      |

---

## Troubleshooting


### Port 3000 already in use
```bash
npx kill-port 3000
node server.js
```

### Reset the database (start fresh)
```bash
cd server
del placement.db      # Windows
node server.js
```
