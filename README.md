# ⚡ ResumeIQ — AI-Powered Resume & Job Match Analyzer

An intelligent ATS-style resume analyzer built with **LangGraph**, **Gemini API**, **Flask**, and a modern HTML/CSS/JS frontend.

## 🗂 Project Structure

```
resume_parser/
├── app.py                  # Flask API server
├── requirements.txt        # Python dependencies
├── .env                    # Your API keys (gitignored)
├── .env.example            # Template
├── agent/
│   ├── __init__.py
│   └── graph.py            # LangGraph 4-node pipeline
├── utils/
│   ├── __init__.py
│   └── parser.py           # PDF / DOCX / TXT extractor
└── frontend/
    ├── index.html          # Main UI
    ├── style.css           # Dark glassmorphism theme
    └── app.js              # API calls, rendering, tabs
```

## 🚀 Quick Start

### 1. Add your API key
```bash
# Edit .env and add your Gemini API key
echo "GEMINI_API_KEY=your_key_here" > .env
```
Get a free key at: https://aistudio.google.com/apikey

### 2. Start the backend
```bash
source venv/bin/activate
python3 app.py
# → Running on http://localhost:8000
```

### 3. Open the frontend
Open `frontend/index.html` in your browser (double-click or drag into browser).

---

## 🤖 LangGraph Pipeline

The analysis runs as a **4-node state machine**:

```
[extract_resume_data]
        ↓
[parse_job_requirements]
        ↓
[analyze_match]
        ↓
[generate_feedback]  →  END
```

| Node | What it does |
|------|-------------|
| `extract_resume_data` | Parses name, skills, experience, education, projects, certs from resume text |
| `parse_job_requirements` | Extracts required/preferred skills, responsibilities, ATS keywords from JD |
| `analyze_match` | Computes 0–100 match score, matching/missing/partial skills, ATS keyword gaps |
| `generate_feedback` | Generates markdown career coach feedback + 30-60-90 day action plan |

---

## 📊 What You Get

- **Match Score** (0–100%) with animated ring
- **Skills breakdown**: Matching ✅ · Missing ❌ · Needs Strengthening ⚡ · Bonus 🌟
- **ATS Keyword Analysis**: found vs missing keywords
- **Candidate Profile**: extracted education, experience, projects, certifications
- **AI Feedback**: personalized action plan from a Gemini-powered career coach

---

## 🔧 API Endpoint

```
POST /api/analyze
Content-Type: multipart/form-data

Fields:
  resume          — PDF, DOCX, or TXT file (max 10MB)
  job_description — Full job description text (min 50 chars)

Response:
{
  "success": true,
  "resume_data": { ... },
  "job_requirements": { ... },
  "analysis": {
    "match_score": 78,
    "matching_skills": [...],
    "missing_skills": [...],
    ...
  },
  "feedback": "## 📊 Overall Assessment\n..."
}
```

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML · CSS (Glassmorphism) · Vanilla JS |
| Backend | Python · Flask · flask-cors |
| AI Orchestration | LangGraph (StateGraph) |
| LLM | Gemini 1.5 Flash via langchain-google-genai |
| Resume Parsing | pdfplumber · PyPDF2 · python-docx |
