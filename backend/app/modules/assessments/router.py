from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import (
    Assessment,
    AssessmentAttempt,
    Course,
    Lecture,
    Note,
    Question,
    RevisionItem,
    Topic,
    User,
)
from app.modules.ai.service import (
    build_grounded_context,
    call_llm_json,
    local_grounded_questions,
)

router = APIRouter(prefix="/api/assessments", tags=["assessments"])


class GenerateAssessmentRequest(BaseModel):
    lecture_id: int
    difficulty: str = Field(default="medium", pattern="^(easy|medium|hard)$")
    question_count: int = Field(default=4, ge=1, le=10)


class SubmitAssessmentRequest(BaseModel):
    answers: dict[str, str]


def serialize_assessment(assessment: Assessment, include_answers: bool = False) -> dict:
    return {
        "id": assessment.id,
        "lecture_id": assessment.lecture_id,
        "title": assessment.title,
        "difficulty": assessment.difficulty,
        "grounding_source": assessment.grounding_source,
        "provider_model": assessment.provider_model,
        "created_at": assessment.created_at.isoformat(),
        "questions": [
            {
                "id": q.id,
                "topic_name": q.topic_name,
                "question_type": q.question_type,
                "difficulty": q.difficulty,
                "prompt": q.prompt,
                "options": q.options,
                "is_saved": q.is_saved,
                "position": q.position,
                **(
                    {"correct_answer": q.correct_answer, "explanation": q.explanation}
                    if include_answers
                    else {}
                ),
            }
            for q in sorted(assessment.questions, key=lambda x: x.position)
        ],
    }


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_assessment(
    payload: GenerateAssessmentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lecture = (
        db.query(Lecture)
        .join(Course, Lecture.course_id == Course.id)
        .filter(Lecture.id == payload.lecture_id, Course.user_id == current_user.id)
        .first()
    )
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    notes = db.query(Note).filter(Note.user_id == current_user.id, Note.lecture_id == lecture.id).all()
    context, source_label = build_grounded_context(
        lecture.transcript_text,
        lecture.transcript_source,
        [n.content for n in notes],
    )
    if not context:
        raise HTTPException(
            status_code=422,
            detail=(
                "Cannot generate a grounded assessment because this lecture has no transcript or learner notes yet. "
                "Add notes or paste a transcript in the Lecture Room first."
            ),
        )

    questions_data = None
    model_used = "local-grounded-fallback"
    try:
        llm_res, model_used = await call_llm_json(
            (
                "Generate lecture-grounded assessment questions strictly from the provided content. "
                "Return JSON: {\"questions\": [{\"topic_name\": str, \"question_type\": \"mcq\"|\"short_answer\"|\"conceptual\", "
                "\"prompt\": str, \"options\": [4 strings] or null, \"correct_answer\": str, \"explanation\": str}]}"
            ),
            f"Lecture: {lecture.title}\nDifficulty: {payload.difficulty}\nCount: {payload.question_count}\nSource ({source_label}):\n{context}",
        )
        raw_qs = llm_res.get("questions", [])
        if isinstance(raw_qs, list) and len(raw_qs) > 0:
            questions_data = raw_qs[: payload.question_count]
    except Exception:
        questions_data = None

    if not questions_data:
        questions_data = local_grounded_questions(
            lecture.title, context, source_label, payload.difficulty, payload.question_count
        )

    assessment = Assessment(
        user_id=current_user.id,
        lecture_id=lecture.id,
        title=f"{lecture.title} — {payload.difficulty.capitalize()} Practice",
        difficulty=payload.difficulty,
        grounding_source=source_label,
        provider_model=model_used,
    )
    db.add(assessment)
    db.flush()

    for idx, q in enumerate(questions_data, start=1):
        db.add(
            Question(
                assessment_id=assessment.id,
                topic_name=str(q.get("topic_name") or lecture.title)[:120],
                question_type=q.get("question_type", "mcq"),
                difficulty=payload.difficulty,
                prompt=str(q.get("prompt", "")),
                options=q.get("options"),
                correct_answer=str(q.get("correct_answer", "")),
                explanation=str(q.get("explanation", "")),
                position=idx,
            )
        )

    db.commit()
    db.refresh(assessment)
    return serialize_assessment(assessment, include_answers=False)


@router.get("")
def list_assessments(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Assessment)
        .filter(Assessment.user_id == current_user.id)
        .order_by(Assessment.created_at.desc())
        .all()
    )
    out = []
    for a in rows:
        attempts = (
            db.query(AssessmentAttempt)
            .filter(AssessmentAttempt.assessment_id == a.id, AssessmentAttempt.user_id == current_user.id)
            .order_by(AssessmentAttempt.submitted_at.desc())
            .all()
        )
        out.append(
            {
                "id": a.id,
                "lecture_id": a.lecture_id,
                "title": a.title,
                "difficulty": a.difficulty,
                "grounding_source": a.grounding_source,
                "provider_model": a.provider_model,
                "question_count": len(a.questions),
                "attempts_count": len(attempts),
                "best_score": max((att.score_percent for att in attempts), default=None),
                "latest_score": attempts[0].score_percent if attempts else None,
                "created_at": a.created_at.isoformat(),
            }
        )
    return out


@router.get("/{assessment_id}")
def get_assessment(
    assessment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assessment = (
        db.query(Assessment)
        .filter(Assessment.id == assessment_id, Assessment.user_id == current_user.id)
        .first()
    )
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found")

    attempts = (
        db.query(AssessmentAttempt)
        .filter(AssessmentAttempt.assessment_id == assessment.id, AssessmentAttempt.user_id == current_user.id)
        .order_by(AssessmentAttempt.submitted_at.desc())
        .all()
    )
    data = serialize_assessment(assessment, include_answers=len(attempts) > 0)
    data["attempts"] = [
        {
            "id": att.id,
            "score_percent": att.score_percent,
            "is_first_attempt": att.is_first_attempt,
            "results_detail": att.results_detail,
            "submitted_at": att.submitted_at.isoformat(),
        }
        for att in attempts
    ]
    return data


@router.post("/{assessment_id}/submit")
def submit_assessment(
    assessment_id: int,
    payload: SubmitAssessmentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assessment = (
        db.query(Assessment)
        .filter(Assessment.id == assessment_id, Assessment.user_id == current_user.id)
        .first()
    )
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found")

    prior_count = (
        db.query(AssessmentAttempt)
        .filter(AssessmentAttempt.assessment_id == assessment.id, AssessmentAttempt.user_id == current_user.id)
        .count()
    )
    is_first = prior_count == 0

    results_detail = []
    correct_total = 0
    now = datetime.now(timezone.utc)
    today = now.date()

    for q in sorted(assessment.questions, key=lambda x: x.position):
        user_ans = (payload.answers.get(str(q.id)) or "").strip()
        if q.question_type == "mcq":
            is_correct = user_ans.lower() == q.correct_answer.strip().lower()
        else:
            # Keyword overlap check for short_answer / conceptual questions
            expected_tokens = {w.lower() for w in q.correct_answer.split() if len(w) > 4}
            user_tokens = {w.lower() for w in user_ans.split() if len(w) > 3}
            overlap = len(expected_tokens & user_tokens)
            is_correct = bool(user_ans) and (
                user_ans.lower() in q.correct_answer.lower()
                or overlap >= max(1, min(3, len(expected_tokens) // 3))
            )

        if is_correct:
            correct_total += 1

        results_detail.append(
            {
                "question_id": q.id,
                "topic_name": q.topic_name,
                "prompt": q.prompt,
                "question_type": q.question_type,
                "user_answer": user_ans,
                "correct_answer": q.correct_answer,
                "is_correct": is_correct,
                "explanation": q.explanation,
            }
        )

        # Update Topic mastery & Revision queue
        topic = (
            db.query(Topic)
            .filter(Topic.user_id == current_user.id, Topic.name == q.topic_name)
            .first()
        )
        if not topic:
            topic = Topic(
                user_id=current_user.id,
                name=q.topic_name,
                lecture_id=assessment.lecture_id,
                mastery_score=0.5,
            )
            db.add(topic)
            db.flush()

        topic.attempts_count += 1
        if is_correct:
            topic.correct_count += 1
            topic.mastery_score = min(1.0, round(topic.mastery_score + 0.12, 2))
        else:
            topic.mastery_score = max(0.1, round(topic.mastery_score - 0.18, 2))
        topic.last_reviewed_at = now

        if not is_correct:
            existing_rev = (
                db.query(RevisionItem)
                .filter(
                    RevisionItem.user_id == current_user.id,
                    RevisionItem.topic_id == topic.id,
                    RevisionItem.status == "due",
                )
                .first()
            )
            if not existing_rev:
                db.add(
                    RevisionItem(
                        user_id=current_user.id,
                        topic_id=topic.id,
                        lecture_id=assessment.lecture_id,
                        title=q.topic_name,
                        reason="Incorrect quiz answer",
                        quick_prompt=q.prompt,
                        quick_answer=q.explanation,
                        priority="high",
                        due_date=today,
                        status="due",
                    )
                )

    total_q = len(assessment.questions) or 1
    score_percent = round((correct_total / total_q) * 100, 1)

    attempt = AssessmentAttempt(
        user_id=current_user.id,
        assessment_id=assessment.id,
        answers=payload.answers,
        results_detail=results_detail,
        score_percent=score_percent,
        is_first_attempt=is_first,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    return {
        "attempt_id": attempt.id,
        "assessment_id": assessment.id,
        "score_percent": score_percent,
        "correct_count": correct_total,
        "total_count": total_q,
        "is_first_attempt": is_first,
        "results_detail": results_detail,
        "submitted_at": attempt.submitted_at.isoformat(),
    }


@router.patch("/questions/{question_id}/save")
def toggle_save_question(
    question_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(Question)
        .join(Assessment, Question.assessment_id == Assessment.id)
        .filter(Question.id == question_id, Assessment.user_id == current_user.id)
        .first()
    )
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    q.is_saved = not q.is_saved
    db.commit()
    return {"id": q.id, "is_saved": q.is_saved}
