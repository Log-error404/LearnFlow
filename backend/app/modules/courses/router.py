from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import Course, Lecture, LectureProgress, PlaylistSource, User
from app.modules.courses.youtube_service import fetch_youtube_playlist

router = APIRouter(prefix="/api/courses", tags=["courses"])


class ImportPlaylistRequest(BaseModel):
    playlist_url: str = Field(min_length=4, max_length=512)
    title: Optional[str] = Field(default=None, max_length=255)
    category: Optional[str] = None


class TranscriptUpdateRequest(BaseModel):
    transcript_text: str = Field(min_length=10)
    transcript_source: str = "learner_notes"


def serialize_lecture(lecture: Lecture, progress: Optional[LectureProgress]) -> dict:
    return {
        "id": lecture.id,
        "course_id": lecture.course_id,
        "youtube_video_id": lecture.youtube_video_id,
        "title": lecture.title,
        "description": lecture.description,
        "thumbnail_url": lecture.thumbnail_url,
        "duration_seconds": lecture.duration_seconds,
        "position": lecture.position,
        "transcript_text": lecture.transcript_text,
        "transcript_source": lecture.transcript_source,
        "status": progress.status if progress else "not_started",
        "last_observed_seconds": progress.last_observed_seconds if progress else 0,
        "completion_source": progress.completion_source if progress else "manual",
        "completed_at": progress.completed_at.isoformat() if progress and progress.completed_at else None,
    }


def serialize_course(course: Course, user_id: int, db: Session, include_lectures: bool = False) -> dict:
    lectures = sorted(course.lectures, key=lambda l: l.position)
    progress_rows = (
        db.query(LectureProgress)
        .filter(
            LectureProgress.user_id == user_id,
            LectureProgress.lecture_id.in_([l.id for l in lectures] or [-1]),
        )
        .all()
    )
    progress_map = {p.lecture_id: p for p in progress_rows}

    total_lectures = len(lectures)
    completed_count = sum(1 for l in lectures if progress_map.get(l.id) and progress_map[l.id].status == "completed")
    in_progress_count = sum(
        1 for l in lectures if progress_map.get(l.id) and progress_map[l.id].status == "in_progress"
    )
    total_duration = sum(l.duration_seconds for l in lectures)
    progress_percent = round((completed_count / total_lectures) * 100, 1) if total_lectures else 0.0

    data = {
        "id": course.id,
        "title": course.title,
        "description": course.description,
        "thumbnail_url": course.thumbnail_url,
        "category": course.category,
        "created_at": course.created_at.isoformat(),
        "total_lectures": total_lectures,
        "completed_lectures": completed_count,
        "in_progress_lectures": in_progress_count,
        "total_duration_seconds": total_duration,
        "progress_percent": progress_percent,
        "playlist_source": {
            "youtube_playlist_id": course.playlist_source.youtube_playlist_id,
            "source_url": course.playlist_source.source_url,
            "channel_title": course.playlist_source.channel_title,
            "is_mock": course.playlist_source.is_mock,
            "last_synced_at": course.playlist_source.last_synced_at.isoformat(),
        }
        if course.playlist_source
        else None,
    }
    if include_lectures:
        data["lectures"] = [serialize_lecture(l, progress_map.get(l.id)) for l in lectures]
    return data


@router.post("/import", status_code=status.HTTP_201_CREATED)
async def import_playlist(
    payload: ImportPlaylistRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        fetched = await fetch_youtube_playlist(payload.playlist_url, custom_title=payload.title)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    source = PlaylistSource(
        youtube_playlist_id=fetched["youtube_playlist_id"],
        source_url=fetched["source_url"],
        channel_title=fetched["channel_title"],
        is_mock=fetched["is_mock"],
    )
    db.add(source)
    db.flush()

    course = Course(
        user_id=current_user.id,
        playlist_source_id=source.id,
        title=(payload.title or "").strip() or fetched["title"],
        description=fetched["description"],
        thumbnail_url=fetched["thumbnail_url"],
        category=payload.category or fetched.get("category", "General"),
    )
    db.add(course)
    db.flush()

    for idx, lec in enumerate(fetched["lectures"], start=1):
        db.add(
            Lecture(
                course_id=course.id,
                youtube_video_id=lec["youtube_video_id"],
                title=lec["title"],
                description=lec.get("description", ""),
                thumbnail_url=lec.get("thumbnail_url", ""),
                duration_seconds=lec.get("duration_seconds", 0),
                position=idx,
                transcript_text=lec.get("transcript_text", ""),
                transcript_source=lec.get("transcript_source", "unavailable"),
            )
        )

    db.commit()
    db.refresh(course)
    return serialize_course(course, current_user.id, db, include_lectures=True)


@router.get("")
def list_courses(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    courses = (
        db.query(Course)
        .filter(Course.user_id == current_user.id)
        .order_by(Course.created_at.desc())
        .all()
    )
    return [serialize_course(c, current_user.id, db, include_lectures=False) for c in courses]


@router.get("/{course_id}")
def get_course(
    course_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    course = (
        db.query(Course)
        .filter(Course.id == course_id, Course.user_id == current_user.id)
        .first()
    )
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return serialize_course(course, current_user.id, db, include_lectures=True)


@router.post("/{course_id}/sync")
async def sync_course_playlist(
    course_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    course = (
        db.query(Course)
        .filter(Course.id == course_id, Course.user_id == current_user.id)
        .first()
    )
    if not course or not course.playlist_source:
        raise HTTPException(status_code=404, detail="Course or playlist source not found")

    try:
        fetched = await fetch_youtube_playlist(course.playlist_source.source_url)
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    existing_by_vid = {l.youtube_video_id: l for l in course.lectures}
    for idx, lec_data in enumerate(fetched["lectures"], start=1):
        vid = lec_data["youtube_video_id"]
        if vid in existing_by_vid:
            existing = existing_by_vid[vid]
            existing.title = lec_data["title"]
            existing.position = idx
            if lec_data.get("duration_seconds"):
                existing.duration_seconds = lec_data["duration_seconds"]
        else:
            db.add(
                Lecture(
                    course_id=course.id,
                    youtube_video_id=vid,
                    title=lec_data["title"],
                    description=lec_data.get("description", ""),
                    thumbnail_url=lec_data.get("thumbnail_url", ""),
                    duration_seconds=lec_data.get("duration_seconds", 0),
                    position=idx,
                    transcript_text=lec_data.get("transcript_text", ""),
                    transcript_source=lec_data.get("transcript_source", "unavailable"),
                )
            )

    course.playlist_source.last_synced_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(course)
    return serialize_course(course, current_user.id, db, include_lectures=True)


@router.patch("/lectures/{lecture_id}/transcript")
def update_lecture_transcript(
    lecture_id: int,
    payload: TranscriptUpdateRequest,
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

    lecture.transcript_text = payload.transcript_text.strip()
    lecture.transcript_source = payload.transcript_source
    db.commit()
    db.refresh(lecture)
    return {
        "id": lecture.id,
        "transcript_text": lecture.transcript_text,
        "transcript_source": lecture.transcript_source,
    }


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(
    course_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    course = (
        db.query(Course)
        .filter(Course.id == course_id, Course.user_id == current_user.id)
        .first()
    )
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    db.delete(course)
    db.commit()
