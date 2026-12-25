from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import CodingChallenge, Course, Lecture, Note, User
from app.modules.ai.service import (
    build_grounded_context,
    call_llm_json,
    call_llm_text,
    local_grounded_answer,
    local_grounded_summary,
)

router = APIRouter(prefix="/api/ai", tags=["ai"])


class LectureSummaryRequest(BaseModel):
    lecture_id: int


class AskLectureRequest(BaseModel):
    lecture_id: int
    question: str = Field(min_length=3, max_length=1000)


class CodeFeedbackRequest(BaseModel):
    challenge_id: int
    language: str
    code: str
    mode: str = Field(default="hint", pattern="^(hint|explain_error|review_complexity|solution)$")
    stderr: Optional[str] = ""


def _get_lecture_and_context(lecture_id: int, user_id: int, db: Session) -> tuple[Lecture, str, str]:
    lecture = (
        db.query(Lecture)
        .join(Course, Lecture.course_id == Course.id)
        .filter(Lecture.id == lecture_id, Course.user_id == user_id)
        .first()
    )
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    notes = (
        db.query(Note)
        .filter(Note.user_id == user_id, Note.lecture_id == lecture_id)
        .all()
    )
    context, source_label = build_grounded_context(
        lecture.transcript_text,
        lecture.transcript_source,
        [n.content for n in notes],
    )
    if not context:
        raise HTTPException(
            status_code=422,
            detail=(
                "Transcript and lecture notes are unavailable for this lecture. "
                "Please paste your notes or transcript in the Transcript/Notes tab so LearnFlow can ground its response without inventing facts."
            ),
        )
    return lecture, context, source_label


@router.post("/lecture-summary")
async def summarize_lecture(
    payload: LectureSummaryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lecture, context, source_label = _get_lecture_and_context(payload.lecture_id, current_user.id, db)

    try:
        data, model = await call_llm_json(
            "You are a concise technical tutor. Summarize ONLY using the provided lecture source. Return JSON with keys: summary (string), key_takeaways (array of 3-5 strings).",
            f"Lecture: {lecture.title}\nSource ({source_label}):\n{context}",
        )
        return {
            "summary": data.get("summary", ""),
            "key_takeaways": data.get("key_takeaways", []),
            "source_label": source_label,
            "provider_model": model,
        }
    except Exception:
        return local_grounded_summary(lecture.title, context, source_label)


@router.post("/ask-lecture")
async def ask_lecture(
    payload: AskLectureRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lecture, context, source_label = _get_lecture_and_context(payload.lecture_id, current_user.id, db)

    try:
        answer, model = await call_llm_text(
            "You are a helpful developer tutor. Answer strictly from the provided lecture content. If the source does not mention something, say so clearly instead of guessing.",
            f"Lecture: {lecture.title}\nSource ({source_label}):\n{context}\n\nQuestion: {payload.question}",
        )
        return {"answer": answer, "source_label": source_label, "provider_model": model}
    except Exception:
        return local_grounded_answer(payload.question, context, source_label)


@router.post("/code-feedback")
async def code_feedback(
    payload: CodeFeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    challenge = db.query(CodingChallenge).filter(CodingChallenge.id == payload.challenge_id).first()
    if not challenge:
        raise HTTPException(status_code=404, detail="Coding challenge not found")

    mode_instruction = {
        "hint": "Give a progressive hint without revealing the full corrected code.",
        "explain_error": "Explain the likely root cause of the error or failing behavior clearly.",
        "review_complexity": "Analyze the time and space complexity of the learner's approach and suggest optimizations.",
        "solution": "The learner explicitly requested corrected code. Provide a clean, well-explained corrected solution.",
    }[payload.mode]

    try:
        feedback, model = await call_llm_text(
            f"You are a senior software engineer mentoring a learner. {mode_instruction}",
            f"Problem: {challenge.title}\n{challenge.statement}\n\nLanguage: {payload.language}\nCode:\n{payload.code}\n\nStderr/Output:\n{payload.stderr or 'None'}",
        )
        return {"feedback": feedback, "mode": payload.mode, "provider_model": model}
    except Exception:
        # Honest fallback when AI_API_KEY is not configured
        if payload.mode == "explain_error" and payload.stderr:
            fb = f"Local feedback (AI_API_KEY not configured): Your code produced the following error:\n{payload.stderr}\nCheck syntax, variable names, and edge-case inputs."
        elif payload.mode == "review_complexity":
            fb = "Local feedback (AI_API_KEY not configured): Inspect nested loops (often O(n^2)) vs single-pass hash map/two-pointer approaches (often O(n))."
        elif payload.mode == "solution":
            fb = "Local feedback (AI_API_KEY not configured): Configure AI_API_KEY in .env for AI-generated corrected code, or review the problem hints and examples."
        else:
            hint_text = challenge.hints[0] if challenge.hints else "Break the problem into smaller helper steps and test with the first example."
            fb = f"Progressive Hint: {hint_text}"
        return {"feedback": fb, "mode": payload.mode, "provider_model": "local-fallback"}
