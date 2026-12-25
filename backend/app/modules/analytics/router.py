from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import (
    AssessmentAttempt,
    CodeSubmission,
    Course,
    LectureProgress,
    StudySession,
    Topic,
    User,
)
from app.modules.progress.router import compute_streaks

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("")
def get_analytics(
    period: str = Query(default="week", pattern="^(day|week|month)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = datetime.now(timezone.utc).date()
    days_count = {"day": 1, "week": 7, "month": 30}[period]
    sessions = db.query(StudySession).filter(StudySession.user_id == current_user.id).all()

    study_series = []
    for offset in range(days_count - 1, -1, -1):
        d = today - timedelta(days=offset)
        mins = round(sum(s.active_seconds for s in sessions if s.session_date == d) / 60, 1)
        study_series.append({"date": d.isoformat(), "label": d.strftime("%b %d") if days_count > 7 else d.strftime("%a"), "minutes": mins})

    courses = db.query(Course).filter(Course.user_id == current_user.id).all()
    prog_rows = db.query(LectureProgress).filter(LectureProgress.user_id == current_user.id).all()
    prog_map = {p.lecture_id: p for p in prog_rows}

    course_breakdown = []
    for c in courses:
        total = len(c.lectures)
        done = sum(1 for l in c.lectures if prog_map.get(l.id) and prog_map[l.id].status == "completed")
        course_breakdown.append(
            {
                "course_id": c.id,
                "title": c.title,
                "completed_lectures": done,
                "total_lectures": total,
                "progress_percent": round((done / total) * 100, 1) if total else 0.0,
            }
        )

    attempts = (
        db.query(AssessmentAttempt)
        .filter(AssessmentAttempt.user_id == current_user.id)
        .order_by(AssessmentAttempt.submitted_at.desc())
        .all()
    )
    first_attempts = [a for a in attempts if a.is_first_attempt]
    repeat_attempts = [a for a in attempts if not a.is_first_attempt]

    first_accuracy = round(sum(a.score_percent for a in first_attempts) / len(first_attempts), 1) if first_attempts else 0.0
    repeat_accuracy = round(sum(a.score_percent for a in repeat_attempts) / len(repeat_attempts), 1) if repeat_attempts else 0.0

    subs = (
        db.query(CodeSubmission)
        .filter(CodeSubmission.user_id == current_user.id, CodeSubmission.status != "draft")
        .all()
    )
    passed_subs = sum(1 for s in subs if s.status == "passed")
    coding_pass_rate = round((passed_subs / len(subs)) * 100, 1) if subs else 0.0

    current_streak, longest_streak = compute_streaks(db, current_user.id)

    topics = db.query(Topic).filter(Topic.user_id == current_user.id).order_by(Topic.mastery_score.desc()).all()
    strong_topics = [
        {"id": t.id, "name": t.name, "mastery": round(t.mastery_score * 100), "lecture_id": t.lecture_id}
        for t in topics
        if t.mastery_score >= 0.7
    ][:5]
    weak_topics = [
        {"id": t.id, "name": t.name, "mastery": round(t.mastery_score * 100), "lecture_id": t.lecture_id}
        for t in reversed(topics)
        if t.mastery_score < 0.7
    ][:5]

    return {
        "period": period,
        "study_series": study_series,
        "total_study_minutes": round(sum(s.active_seconds for s in sessions) / 60, 1),
        "course_breakdown": course_breakdown,
        "quiz_stats": {
            "total_attempts": len(attempts),
            "first_attempt_accuracy": first_accuracy,
            "repeat_attempt_accuracy": repeat_accuracy,
            "recent_attempts": [
                {
                    "id": a.id,
                    "title": a.assessment.title if a.assessment else "Quiz",
                    "score_percent": a.score_percent,
                    "is_first_attempt": a.is_first_attempt,
                    "submitted_at": a.submitted_at.isoformat(),
                }
                for a in attempts[:8]
            ],
        },
        "coding_stats": {
            "total_submissions": len(subs),
            "passed_submissions": passed_subs,
            "pass_rate": coding_pass_rate,
        },
        "streaks": {
            "current_streak": current_streak,
            "longest_streak": longest_streak,
        },
        "strong_topics": strong_topics,
        "weak_topics": weak_topics,
    }
