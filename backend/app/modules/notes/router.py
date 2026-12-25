from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import Assessment, Bookmark, Course, Lecture, Note, Question, User

router = APIRouter(prefix="/api", tags=["notes"])


class NoteCreateRequest(BaseModel):
    lecture_id: int
    timestamp_seconds: int = Field(default=0, ge=0)
    content: str = Field(min_length=1, max_length=4000)


class BookmarkCreateRequest(BaseModel):
    lecture_id: int
    timestamp_seconds: int = Field(default=0, ge=0)
    label: str = Field(min_length=1, max_length=200)


@router.get("/notes")
def list_notes(
    lecture_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Note).filter(Note.user_id == current_user.id)
    if lecture_id is not None:
        q = q.filter(Note.lecture_id == lecture_id)
    notes = q.order_by(Note.timestamp_seconds.asc(), Note.created_at.desc()).all()
    return [
        {
            "id": n.id,
            "lecture_id": n.lecture_id,
            "timestamp_seconds": n.timestamp_seconds,
            "content": n.content,
            "created_at": n.created_at.isoformat(),
        }
        for n in notes
    ]


@router.post("/notes", status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreateRequest,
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

    note = Note(
        user_id=current_user.id,
        lecture_id=payload.lecture_id,
        timestamp_seconds=payload.timestamp_seconds,
        content=payload.content.strip(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {
        "id": note.id,
        "lecture_id": note.lecture_id,
        "timestamp_seconds": note.timestamp_seconds,
        "content": note.content,
        "created_at": note.created_at.isoformat(),
    }


@router.delete("/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    note = db.query(Note).filter(Note.id == note_id, Note.user_id == current_user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    db.delete(note)
    db.commit()


@router.get("/bookmarks")
def list_bookmarks(
    lecture_id: int | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Bookmark).filter(Bookmark.user_id == current_user.id)
    if lecture_id is not None:
        q = q.filter(Bookmark.lecture_id == lecture_id)
    rows = q.order_by(Bookmark.timestamp_seconds.asc(), Bookmark.created_at.desc()).all()
    return [
        {
            "id": b.id,
            "lecture_id": b.lecture_id,
            "timestamp_seconds": b.timestamp_seconds,
            "label": b.label,
            "created_at": b.created_at.isoformat(),
        }
        for b in rows
    ]


@router.post("/bookmarks", status_code=status.HTTP_201_CREATED)
def create_bookmark(
    payload: BookmarkCreateRequest,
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

    bm = Bookmark(
        user_id=current_user.id,
        lecture_id=payload.lecture_id,
        timestamp_seconds=payload.timestamp_seconds,
        label=payload.label.strip(),
    )
    db.add(bm)
    db.commit()
    db.refresh(bm)
    return {
        "id": bm.id,
        "lecture_id": bm.lecture_id,
        "timestamp_seconds": bm.timestamp_seconds,
        "label": bm.label,
        "created_at": bm.created_at.isoformat(),
    }


@router.delete("/bookmarks/{bookmark_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_bookmark(
    bookmark_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bm = db.query(Bookmark).filter(Bookmark.id == bookmark_id, Bookmark.user_id == current_user.id).first()
    if not bm:
        raise HTTPException(status_code=404, detail="Bookmark not found")
    db.delete(bm)
    db.commit()


@router.get("/search")
def global_search(
    q: str = Query(min_length=1, max_length=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    term = f"%{q.strip()}%"
    courses = (
        db.query(Course)
        .filter(Course.user_id == current_user.id, Course.title.ilike(term))
        .limit(8)
        .all()
    )
    lectures = (
        db.query(Lecture)
        .join(Course, Lecture.course_id == Course.id)
        .filter(Course.user_id == current_user.id, Lecture.title.ilike(term))
        .limit(10)
        .all()
    )
    notes = (
        db.query(Note)
        .filter(Note.user_id == current_user.id, Note.content.ilike(term))
        .limit(10)
        .all()
    )
    questions = (
        db.query(Question)
        .join(Assessment, Question.assessment_id == Assessment.id)
        .filter(Assessment.user_id == current_user.id, Question.prompt.ilike(term))
        .limit(10)
        .all()
    )
    return {
        "courses": [{"id": c.id, "title": c.title} for c in courses],
        "lectures": [{"id": l.id, "course_id": l.course_id, "title": l.title} for l in lectures],
        "notes": [{"id": n.id, "lecture_id": n.lecture_id, "content": n.content[:120], "timestamp_seconds": n.timestamp_seconds} for n in notes],
        "questions": [{"id": qu.id, "assessment_id": qu.assessment_id, "prompt": qu.prompt[:120]} for qu in questions],
    }
