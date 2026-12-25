# Implementation Assumptions & Placeholders

This document records the engineering decisions made for LearnFlow v1 where details were not specified or external credentials/runtimes were absent:

1. **Zero-Build Frontend (No Node.js Runtime Locally):**
   - `node` and `npm` were not installed in the local environment. To keep the product 100% runnable after every phase using Python 3.12, the React 18 + Tailwind CSS + Monaco Editor frontend is built using native ES modules + `htm` and served directly by FastAPI.
   - All 12 required screens, reusable components, and prototype navigation flows are implemented faithfully.

2. **Database Default (SQLite + PostgreSQL-Ready):**
   - `DATABASE_URL` defaults to `sqlite:///./learnflow.db` for immediate local execution and Alembic migrations, while remaining compatible with PostgreSQL via SQLAlchemy 2.0.

3. **YouTube Integration & Watch Tracking:**
   - When `YOUTUBE_API_KEY` is configured, `POST /api/courses/import` fetches live playlist metadata, video items, and ISO-8601 durations from YouTube Data API v3.
   - When `YOUTUBE_API_KEY` is omitted, clearly labeled sample playlists (`PL-learnflow-ds-algo`, `PL-learnflow-fastapi`) and a labeled sample preview fallback are provided.
   - Embedded YouTube IFrame playback does not expose reliable full watch verification; completion is tracked via explicit user actions (`Mark Completed`) and never faked.

4. **Grounded AI & Fallback Behavior:**
   - AI summaries, Q&A, and assessment generation strictly require lecture transcripts or learner notes. If neither is present, the backend returns HTTP `422` asking the learner to add notes rather than fabricating facts.
   - When `AI_API_KEY` is not configured, a clearly labeled `local-grounded-fallback` extractor generates summaries/questions directly from the available transcript/notes.

5. **Code Execution Sandbox:**
   - Learner Python code is executed outside the FastAPI process using `subprocess.run([sys.executable, "-I", "-B", ...])` in an isolated temporary directory with stripped environment variables and a strict timeout (`SANDBOX_TIMEOUT_SECONDS`).
   - JavaScript execution is disabled in the local sandbox because no Node.js runtime is installed. For multi-tenant production, wrap execution in Docker/gVisor/Firecracker.
