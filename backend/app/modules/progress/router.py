from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import (
    AssessmentAttempt,
    CodeSubmission,
    Course,
    DailyGoal,
    Lecture,
    LectureProgress,
    StudySession,
    User,
)

router = APIRouter(prefix="/api/progress", tags=["progress"])


class LectureProgressUpdate(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(not_started|in_progress|completed)$")
    last_observed_seconds: Optional[int] = Field(default=None, ge=0)
    completion_source: str = Field(default="manual", pattern="^(manual|player_event)$")


class StudySessionLogRequest(BaseModel):
    lecture_id: Optional[int] = None
    activity_type: str = Field(default="lecture", pattern="^(lecture|quiz|coding|revision)$")
    active_seconds: int = Field(ge=5, le=1800)  # Cap single heartbeat/session chunk to 30m to avoid idle inflation


class DailyGoalUpdateRequest(BaseModel):
    target_minutes: int = Field(ge=10, le=600)
    target_lectures: Optional[int] = Field(default=None, ge=1, le=30)


def compute_streaks(db: Session, user_id: int) -> tuple[int, int]:
    """Compute current and longest streak from qualifying local/UTC study dates."""
    qualifying_dates: set[date] = set()

    for s in db.query(StudySession).filter(StudySession.user_id == user_id).all():
        if s.active_seconds >= 60:
            qualifying_dates.add(s.session_date)

    for lp in (
        db.query(LectureProgress)
        .filter(LectureProgress.user_id == user_id, LectureProgress.status == "completed")
        .all()
    ):
        if lp.completed_at:
            qualifying_dates.add(lp.completed_at.date())

    for att in db.query(AssessmentAttempt).filter(AssessmentAttempt.user_id == user_id).all():
        qualifying_dates.add(att.submitted_at.date())

    for sub in db.query(CodeSubmission).filter(CodeSubmission.user_id == user_id, CodeSubmission.status != "draft").all():
        qualifying_dates.add(sub.created_at.date())

    if not qualifying_dates:
        return 0, 0

    sorted_days = sorted(qualifying_dates)
    longest = 1
    run = 1
    for i in range(1, len(sorted_days)):
        if (sorted_days[i] - sorted_days[i - 1]).days == 1:
            run += 1
            longest = max(longest, run)
        else:
            run = 1

    today = datetime.now(timezone.utc).date()
    current = 0
    cursor = today
    if cursor not in qualifying_dates and (today - timedelta(days=1)) in qualifying_dates:
        cursor = today - timedelta(days=1)

    while cursor in qualifying_dates:
        current += 1
        cursor -= timedelta(days=1)

    return current, longest


@router.patch("/lectures/{lecture_id}")
def update_lecture_progress(
    lecture_id: int,
    payload: LectureProgressUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lecture = (
        db.query(Lecture)
        .join(Course, Lecture.course_id == Course.id)
        .filter(Lecture.id == lecture_id, Course.user_id == current_user.id)
        .first()
    )
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    prog = (
        db.query(LectureProgress)
        .filter(LectureProgress.user_id == current_user.id, LectureProgress.lecture_id == lecture_id)
        .first()
    )
    if not prog:
        prog = LectureProgress(user_id=current_user.id, lecture_id=lecture_id)
        db.add(prog)

    if payload.last_observed_seconds is not None:
        prog.last_observed_seconds = payload.last_observed_seconds
        if prog.status == "not_started" and payload.last_observed_seconds > 0 and payload.status is None:
            prog.status = "in_progress"

    if payload.status is not None:
        prog.status = payload.status
        prog.completion_source = payload.completion_source
        if payload.status == "completed":
            prog.completed_at = datetime.now(timezone.utc)
        elif payload.status == "not_started":
            prog.completed_at = None

    db.commit()
    db.refresh(prog)
    return {
        "lecture_id": prog.lecture_id,
        "status": prog.status,
        "last_observed_seconds": prog.last_observed_seconds,
        "completion_source": prog.completion_source,
        "completed_at": prog.completed_at.isoformat() if prog.completed_at else None,
    }


@router.post("/sessions")
def log_study_session(
    payload: StudySessionLogRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = datetime.now(timezone.utc).date()
    session = StudySession(
        user_id=current_user.id,
        lecture_id=payload.lecture_id,
        activity_type=payload.activity_type,
        active_seconds=payload.active_seconds,
        session_date=today,
        ended_at=datetime.now(timezone.utc),
    )
    db.add(session)
    db.commit()
    return {"id": session.id, "active_seconds": session.active_seconds, "session_date": today.isoformat()}


@router.patch("/daily-goal")
def update_daily_goal(
    payload: DailyGoalUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = db.query(DailyGoal).filter(DailyGoal.user_id == current_user.id).first()
    if not goal:
        goal = DailyGoal(user_id=current_user.id)
        db.add(goal)
    goal.target_minutes = payload.target_minutes
    if payload.target_lectures is not None:
        goal.target_lectures = payload.target_lectures
    db.commit()
    db.refresh(goal)
    return {"target_minutes": goal.target_minutes, "target_lectures": goal.target_lectures}


@router.get("/dashboard")
def get_dashboard(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    courses = db.query(Course).filter(Course.user_id == current_user.id).order_by(Course.created_at.desc()).all()
    all_lectures: list[Lecture] = []
    for c in courses:
        all_lectures.extend(sorted(c.lectures, key=lambda l: l.position))

    prog_rows = db.query(LectureProgress).filter(LectureProgress.user_id == current_user.id).all()
    prog_map = {p.lecture_id: p for p in prog_rows}

    total_lectures = len(all_lectures)
    completed_lectures = sum(1 for l in all_lectures if prog_map.get(l.id) and prog_map[l.id].status == "completed")
    overall_progress = round((completed_lectures / total_lectures) * 100, 1) if total_lectures else 0.0

    today = datetime.now(timezone.utc).date()
    sessions = db.query(StudySession).filter(StudySession.user_id == current_user.id).all()
    total_study_seconds = sum(s.active_seconds for s in sessions)
    today_study_seconds = sum(s.active_seconds for s in sessions if s.session_date == today)

    goal = db.query(DailyGoal).filter(DailyGoal.user_id == current_user.id).first()
    target_minutes = goal.target_minutes if goal else 45
    target_lectures = goal.target_lectures if goal else 2
    today_minutes = round(today_study_seconds / 60, 1)
    daily_goal_percent = min(100.0, round((today_minutes / target_minutes) * 100, 1)) if target_minutes else 0.0

    current_streak, longest_streak = compute_streaks(db, current_user.id)

    # Continue learning: first in-progress lecture or first not-started lecture
    continue_learning = None
    upcoming_lectures = []
    course_title_map = {c.id: c.title for c in courses}

    for lec in all_lectures:
        p = prog_map.get(lec.id)
        status = p.status if p else "not_started"
        if status == "in_progress" and continue_learning is None:
            continue_learning = {
                "course_id": lec.course_id,
                "course_title": course_title_map.get(lec.course_id, ""),
                "lecture_id": lec.id,
                "lecture_title": lec.title,
                "duration_seconds": lec.duration_seconds,
                "status": status,
                "last_observed_seconds": p.last_observed_seconds if p else 0,
            }
        elif status != "completed":
            upcoming_lectures.append(
                {
                    "course_id": lec.course_id,
                    "course_title": course_title_map.get(lec.course_id, ""),
                    "lecture_id": lec.id,
                    "lecture_title": lec.title,
                    "duration_seconds": lec.duration_seconds,
                    "status": status,
                    "position": lec.position,
                }
            )

    if continue_learning is None and upcoming_lectures:
        first = upcoming_lectures.pop(0)
        continue_learning = {**first, "last_observed_seconds": 0}

    # Weekly activity (last 7 days)
    weekly_activity = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        day_secs = sum(s.active_seconds for s in sessions if s.session_date == day)
        weekly_activity.append(
            {
                "date": day.isoformat(),
                "label": day.strftime("%a"),
                "minutes": round(day_secs / 60, 1),
            }
        )

    # Recent activity across completed lectures, quizzes, and coding submissions
    recent_activity = []
    for p in prog_rows:
        if p.status == "completed" and p.completed_at:
            lec = next((l for l in all_lectures if l.id == p.lecture_id), None)
            if lec:
                recent_activity.append(
                    {
                        "type": "lecture",
                        "title": f"Completed: {lec.title}",
                        "subtitle": course_title_map.get(lec.course_id, "Course"),
                        "timestamp": p.completed_at.isoformat(),
                    }
                )

    attempts = (
        db.query(AssessmentAttempt)
        .filter(AssessmentAttempt.user_id == current_user.id)
        .order_by(AssessmentAttempt.submitted_at.desc())
        .limit(5)
        .all()
    )
    for att in attempts:
        recent_activity.append(
            {
                "type": "quiz",
                "title": f"Quiz attempt: {round(att.score_percent)}%",
                "subtitle": att.assessment.title if att.assessment else "AI Assessment",
                "timestamp": att.submitted_at.isoformat(),
            }
        )

    submissions = (
        db.query(CodeSubmission)
        .filter(CodeSubmission.user_id == current_user.id, CodeSubmission.status != "draft")
        .order_by(CodeSubmission.created_at.desc())
        .limit(5)
        .all()
    )
    for sub in submissions:
        recent_activity.append(
            {
                "type": "coding",
                "title": f"Code {sub.status}: {sub.passed_count}/{sub.total_count} tests",
                "subtitle": sub.challenge.title if sub.challenge else "Coding Challenge",
                "timestamp": sub.created_at.isoformat(),
            }
        )

    recent_activity.sort(key=lambda x: x["timestamp"], reverse=True)

    return {
        "metrics": {
            "lectures_completed": completed_lectures,
            "total_lectures": total_lectures,
            "course_progress_percent": overall_progress,
            "study_time_minutes": round(total_study_seconds / 60, 1),
            "today_minutes": today_minutes,
            "target_minutes": target_minutes,
            "target_lectures": target_lectures,
            "daily_goal_percent": daily_goal_percent,
            "current_streak": current_streak,
            "longest_streak": longest_streak,
        },
        "continue_learning": continue_learning,
        "upcoming_lectures": upcoming_lectures[:5],
        "weekly_activity": weekly_activity,
        "recent_activity": recent_activity[:8],
    }
