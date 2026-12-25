# LearnFlow

A personal AI-powered learning platform that turns YouTube playlists into structured courses, interactive practice, isolated coding challenges, and spaced-repetition revision.

**Core experience:** `Watch → Practice → Code → Revise`

---

## Architecture & Stack

- **Backend:** Python 3.12 + FastAPI + SQLAlchemy 2.0 + Alembic (`backend/`)
- **Database:** SQLite by default (`learnflow.db`) for zero-config local execution; PostgreSQL-ready via `DATABASE_URL`
- **Frontend:** Responsive React 18 + Tailwind CSS + Monaco Editor (zero-build ES modules served by FastAPI from `frontend/`)
- **Design System:** Warm editorial palette (`#F7F7F5` canvas, `#FFFFFF` surfaces, `#202321` text, `#69716B` muted, `#526B56` sage accent, `#E2E5E0` borders, `#F0F3EF` soft surface)

> **Design Deliverable Note:** Direct native Figma (`.fig`) file creation was unavailable in this environment; all 12 screens, reusable components, and prototype flows are implemented directly as a faithful, responsive frontend code implementation.

---

## Repository Structure

```text
LearnFlow/
├── .env.example
├── README.md
├── docs/
│   └── assumptions.md
├── backend/
│   ├── alembic.ini
│   ├── alembic/
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py
│   │   ├── core/            # config, database, JWT/bcrypt security
│   │   ├── models/          # all 18 SQLAlchemy entities
│   │   └── modules/         # auth, courses, progress, notes, ai, assessments, coding, revision, analytics
│   └── tests/
│       └── test_learnflow_flows.py
└── frontend/
    ├── index.html
    └── src/
        ├── App.js
        ├── styles/app.css
        ├── lib/api.js
        ├── components/      # reusable UI + MonacoEditor wrapper
        └── pages/           # Onboarding, Dashboard, Courses, CourseDetail, LectureRoom, Practice, Coding, Revision, Analytics, Settings
```

---

## Environment Variables

Copy `.env.example` to `.env` (in `LearnFlow/` or `backend/`) and configure as needed:

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `SECRET_KEY` | Yes (prod) | dev key | JWT signing secret |
| `DATABASE_URL` | No | `sqlite:///./learnflow.db` | SQLite or PostgreSQL connection string |
| `YOUTUBE_API_KEY` | No | `""` | YouTube Data API v3 key for live playlist import |
| `AI_API_BASE_URL` | No | `https://api.groq.com/openai/v1` | OpenAI-compatible AI endpoint |
| `AI_API_KEY` | No | `""` | API key for Groq / OpenAI-compatible LLM |
| `AI_MODEL` | No | `llama-3.3-70b-versatile` | Model name for grounded AI features |
| `SANDBOX_TIMEOUT_SECONDS` | No | `5` | Subprocess timeout for learner Python code |

---

## Local Setup & Run Commands

### One-Click Launch (Windows)

Double-click **`start_learnflow.bat`** in the repository root. It automatically applies database migrations, opens `http://127.0.0.1:8000` in your browser, and starts the LearnFlow server.

### 1. Create / Activate Virtual Environment & Install Dependencies

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 2. Run Database Migrations

```powershell
cd backend
.\.venv\Scripts\alembic.exe upgrade head
```

### 3. Start the Application

```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

Open **http://127.0.0.1:8000** in your browser.

### 4. Run Automated Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
