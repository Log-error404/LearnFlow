from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models.entities import DailyGoal, NotificationPreference, User

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    email: str = Field(min_length=4, max_length=255)
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=128)
    role_title: Optional[str] = "Self-directed Learner"


class LoginRequest(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=4, max_length=255)
    new_password: str = Field(min_length=6, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role_title: Optional[str] = Field(default=None, max_length=120)
    theme: Optional[str] = Field(default=None, pattern="^[a-z0-9-]{2,32}$")
    onboarding_completed: Optional[bool] = None
    target_minutes: Optional[int] = Field(default=None, ge=10, le=600)
    target_lectures: Optional[int] = Field(default=None, ge=1, le=30)
    daily_goal_reminder: Optional[bool] = None
    revision_due_reminder: Optional[bool] = None
    reminder_time: Optional[str] = None
    email_digest: Optional[bool] = None


def serialize_user(user: User, db: Session) -> dict:
    goal = db.query(DailyGoal).filter(DailyGoal.user_id == user.id).first()
    notif = db.query(NotificationPreference).filter(NotificationPreference.user_id == user.id).first()
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role_title": user.role_title,
        "theme": user.theme,
        "onboarding_completed": user.onboarding_completed,
        "daily_goal": {
            "target_minutes": goal.target_minutes if goal else 45,
            "target_lectures": goal.target_lectures if goal else 2,
        },
        "notifications": {
            "daily_goal_reminder": notif.daily_goal_reminder if notif else True,
            "revision_due_reminder": notif.revision_due_reminder if notif else True,
            "reminder_time": notif.reminder_time if notif else "19:00",
            "email_digest": notif.email_digest if notif else False,
        },
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address")

    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role_title=(payload.role_title or "Self-directed Learner").strip(),
    )
    db.add(user)
    db.flush()

    db.add(DailyGoal(user_id=user.id, target_minutes=45, target_lectures=2))
    db.add(NotificationPreference(user_id=user.id))
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user, db)}


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token(user.id)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user, db)}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="No account found with that email address")

    user.password_hash = hash_password(payload.new_password)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return {
        "message": "Password updated successfully",
        "access_token": token,
        "token_type": "bearer",
        "user": serialize_user(user, db),
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize_user(current_user, db)


@router.patch("/me")
def update_me(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.role_title is not None:
        current_user.role_title = payload.role_title.strip()
    if payload.theme is not None:
        current_user.theme = payload.theme
    if payload.onboarding_completed is not None:
        current_user.onboarding_completed = payload.onboarding_completed

    goal = db.query(DailyGoal).filter(DailyGoal.user_id == current_user.id).first()
    if not goal:
        goal = DailyGoal(user_id=current_user.id)
        db.add(goal)
    if payload.target_minutes is not None:
        goal.target_minutes = payload.target_minutes
    if payload.target_lectures is not None:
        goal.target_lectures = payload.target_lectures

    notif = db.query(NotificationPreference).filter(NotificationPreference.user_id == current_user.id).first()
    if not notif:
        notif = NotificationPreference(user_id=current_user.id)
        db.add(notif)
    if payload.daily_goal_reminder is not None:
        notif.daily_goal_reminder = payload.daily_goal_reminder
    if payload.revision_due_reminder is not None:
        notif.revision_due_reminder = payload.revision_due_reminder
    if payload.reminder_time is not None:
        notif.reminder_time = payload.reminder_time
    if payload.email_digest is not None:
        notif.email_digest = payload.email_digest

    db.commit()
    db.refresh(current_user)
    return serialize_user(current_user, db)
