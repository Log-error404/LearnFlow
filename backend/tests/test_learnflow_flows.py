import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend/ is on sys.path
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, get_db
from app.main import app

TEST_DB_PATH = BACKEND_DIR / "test_learnflow.db"
TEST_DATABASE_URL = f"sqlite:///{TEST_DB_PATH}"

engine = create_engine(TEST_DATABASE_URL, connect_args={"check_same_thread": False}, future=True)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="session", autouse=True)
def cleanup_test_db_file():
    yield
    engine.dispose()
    if TEST_DB_PATH.exists():
        os.remove(TEST_DB_PATH)


def auth_headers(client: TestClient, email: str, name: str = "Test Learner") -> dict:
    res = client.post(
        "/api/auth/register",
        json={"email": email, "full_name": name, "password": "password123"},
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_auth_and_user_isolation():
    client = TestClient(app)
    headers_a = auth_headers(client, "alice@example.com", "Alice")
    headers_b = auth_headers(client, "bob@example.com", "Bob")

    imp = client.post(
        "/api/courses/import",
        json={"playlist_url": "PL-learnflow-ds-algo"},
        headers=headers_a,
    )
    assert imp.status_code == 201
    course_id = imp.json()["id"]

    # Bob cannot access Alice's course
    forbidden = client.get(f"/api/courses/{course_id}", headers=headers_b)
    assert forbidden.status_code == 404

    # Alice can reset her password via forgot-password and log in with the new one
    reset = client.post(
        "/api/auth/forgot-password",
        json={"email": "alice@example.com", "new_password": "newpassword456"},
    )
    assert reset.status_code == 200
    relogin = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "newpassword456"},
    )
    assert relogin.status_code == 200


def test_playlist_validation_and_learning_flow():
    client = TestClient(app)
    headers = auth_headers(client, "learner@example.com")

    # Invalid URL rejected
    bad = client.post(
        "/api/courses/import",
        json={"playlist_url": "https://notyoutube.com/watch?v=123"},
        headers=headers,
    )
    assert bad.status_code == 400

    # Single YouTube video URL supported
    single = client.post(
        "/api/courses/import",
        json={"playlist_url": "https://youtu.be/RBSGKlAvoiM", "title": "Single Video Lesson"},
        headers=headers,
    )
    assert single.status_code == 201
    assert single.json()["title"] == "Single Video Lesson"
    assert single.json()["total_lectures"] == 1
    assert single.json()["lectures"][0]["youtube_video_id"] == "RBSGKlAvoiM"

    # Import sample playlist
    good = client.post(
        "/api/courses/import",
        json={"playlist_url": "PL-learnflow-ds-algo"},
        headers=headers,
    )
    assert good.status_code == 201
    course = good.json()
    assert course["total_lectures"] == 4
    lecture_id = course["lectures"][0]["id"]

    # Mark lecture completed & log study session
    prog = client.patch(
        f"/api/progress/lectures/{lecture_id}",
        json={"status": "completed", "completion_source": "manual"},
        headers=headers,
    )
    assert prog.status_code == 200
    assert prog.json()["status"] == "completed"

    sess = client.post(
        "/api/progress/sessions",
        json={"lecture_id": lecture_id, "activity_type": "lecture", "active_seconds": 300},
        headers=headers,
    )
    assert sess.status_code == 200

    # Notes & bookmarks
    note = client.post(
        "/api/notes",
        json={"lecture_id": lecture_id, "timestamp_seconds": 95, "content": "Big-O upper bound"},
        headers=headers,
    )
    assert note.status_code == 201

    bm = client.post(
        "/api/bookmarks",
        json={"lecture_id": lecture_id, "timestamp_seconds": 120, "label": "Merge sort bound"},
        headers=headers,
    )
    assert bm.status_code == 201

    # Dashboard reflects progress & study time
    dash = client.get("/api/progress/dashboard", headers=headers)
    assert dash.status_code == 200
    metrics = dash.json()["metrics"]
    assert metrics["lectures_completed"] == 1
    assert metrics["study_time_minutes"] >= 5.0
    assert metrics["current_streak"] >= 1


def test_grounded_ai_refuses_without_source_and_scores_with_source():
    client = TestClient(app)
    headers = auth_headers(client, "ai_tester@example.com")

    # Import a URL without sample transcript (no YOUTUBE_API_KEY)
    imp = client.post(
        "/api/courses/import",
        json={"playlist_url": "https://www.youtube.com/playlist?list=PL1234567890ABCDEF"},
        headers=headers,
    )
    assert imp.status_code == 201
    lecture_id = imp.json()["lectures"][0]["id"]

    # Should refuse to invent facts when transcript & notes are empty
    refused = client.post(
        "/api/assessments/generate",
        json={"lecture_id": lecture_id, "difficulty": "medium", "question_count": 2},
        headers=headers,
    )
    assert refused.status_code == 422

    # Add learner transcript/notes
    patch = client.patch(
        f"/api/courses/lectures/{lecture_id}/transcript",
        json={
            "transcript_text": (
                "Binary search halves the search space on each comparison in a sorted array. "
                "Its worst-case time complexity is O(log n) and space complexity is O(1) iteratively."
            ),
            "transcript_source": "learner_notes",
        },
        headers=headers,
    )
    assert patch.status_code == 200

    # Now assessment generation succeeds
    gen = client.post(
        "/api/assessments/generate",
        json={"lecture_id": lecture_id, "difficulty": "easy", "question_count": 2},
        headers=headers,
    )
    assert gen.status_code == 201
    assessment = gen.json()
    assert len(assessment["questions"]) >= 1

    # Submit wrong answers to verify scoring & revision queueing
    wrong_answers = {str(q["id"]): "definitely wrong answer" for q in assessment["questions"]}
    sub = client.post(
        f"/api/assessments/{assessment['id']}/submit",
        json={"answers": wrong_answers},
        headers=headers,
    )
    assert sub.status_code == 200
    assert sub.json()["score_percent"] == 0.0

    rev = client.get("/api/revision", headers=headers)
    assert rev.status_code == 200
    assert len(rev.json()["due_items"]) >= 1


def test_coding_sandbox_execution_and_analytics():
    client = TestClient(app)
    headers = auth_headers(client, "coder@example.com")

    challenges = client.get("/api/coding/challenges", headers=headers)
    assert challenges.status_code == 200
    first_id = challenges.json()[0]["id"]

    detail = client.get(f"/api/coding/challenges/{first_id}", headers=headers).json()
    starter_py = detail["starter_code"]["python"]

    # Submit working starter solution
    res = client.post(
        f"/api/coding/challenges/{first_id}/execute",
        json={"language": "python", "code": starter_py, "mode": "submit"},
        headers=headers,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "passed"
    assert data["passed_count"] == data["total_count"]

    # Analytics reflects coding pass rate
    analytics = client.get("/api/analytics?period=week", headers=headers)
    assert analytics.status_code == 200
    assert analytics.json()["coding_stats"]["pass_rate"] == 100.0

    # Integrated terminal runs active Python file and scoped workspace commands
    term_ls = client.post(
        "/api/coding/terminal",
        json={"command": "ls", "language": "python", "code": "print('hi')"},
        headers=headers,
    )
    assert term_ls.status_code == 200
    assert "solution.py" in term_ls.json()["stdout"]

    term_py = client.post(
        "/api/coding/terminal",
        json={"command": "python solution.py", "language": "python", "code": "print('hello_terminal')"},
        headers=headers,
    )
    assert term_py.status_code == 200
    assert "hello_terminal" in term_py.json()["stdout"]

    term_blocked = client.post(
        "/api/coding/terminal",
        json={"command": "rm -rf /", "language": "python", "code": ""},
        headers=headers,
    )
    assert term_blocked.status_code == 200
    assert term_blocked.json()["status"] == "error"
