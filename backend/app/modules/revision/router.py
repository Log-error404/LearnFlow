from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import RevisionItem, Topic, User

router = APIRouter(prefix="/api/revision", tags=["revision"])


class RevisionActionRequest(BaseModel):
    action: str = Field(pattern="^(understood|review_again)$")


@router.get("")
def list_revision_queue(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = datetime.now(timezone.utc).date()
    items = (
        db.query(RevisionItem)
        .filter(RevisionItem.user_id == current_user.id)
        .order_by(RevisionItem.due_date.asc(), RevisionItem.id.desc())
        .all()
    )
    topics = (
        db.query(Topic)
        .filter(Topic.user_id == current_user.id)
        .order_by(Topic.mastery_score.asc())
        .all()
    )

    priority_order = {"high": 0, "medium": 1, "low": 2}
    due_items = [
        {
            "id": r.id,
            "topic_id": r.topic_id,
            "lecture_id": r.lecture_id,
            "title": r.title,
            "reason": r.reason,
            "quick_prompt": r.quick_prompt,
            "quick_answer": r.quick_answer,
            "priority": r.priority,
            "interval_days": r.interval_days,
            "due_date": r.due_date.isoformat(),
            "is_due_now": r.due_date <= today and r.status != "understood",
            "status": r.status,
        }
        for r in items
        if r.status != "understood"
    ]
    due_items.sort(key=lambda x: (not x["is_due_now"], priority_order.get(x["priority"], 1), x["due_date"]))

    return {
        "due_items": due_items,
        "weak_topics": [
            {
                "id": t.id,
                "name": t.name,
                "mastery_score": round(t.mastery_score * 100),
                "attempts_count": t.attempts_count,
                "correct_count": t.correct_count,
                "lecture_id": t.lecture_id,
                "last_reviewed_at": t.last_reviewed_at.isoformat() if t.last_reviewed_at else None,
            }
            for t in topics
        ],
    }


@router.post("/{item_id}/review")
def review_item(
    item_id: int,
    payload: RevisionActionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(RevisionItem)
        .filter(RevisionItem.id == item_id, RevisionItem.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Revision item not found")

    now = datetime.now(timezone.utc)
    today = now.date()
    item.last_reviewed_at = now

    if payload.action == "understood":
        item.interval_days = min(30, max(3, item.interval_days * 2))
        item.due_date = today + timedelta(days=item.interval_days)
        item.status = "understood"
        if item.topic_id:
            topic = db.query(Topic).filter(Topic.id == item.topic_id).first()
            if topic:
                topic.mastery_score = min(1.0, round(topic.mastery_score + 0.15, 2))
                topic.last_reviewed_at = now
    else:
        item.interval_days = 1
        item.due_date = today + timedelta(days=1)
        item.status = "snoozed"
        item.priority = "high"

    db.commit()
    db.refresh(item)
    return {
        "id": item.id,
        "status": item.status,
        "interval_days": item.interval_days,
        "due_date": item.due_date.isoformat(),
    }
