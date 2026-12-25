from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import (
    CodeSubmission,
    CodingChallenge,
    RevisionItem,
    TestCase,
    Topic,
    User,
)
from app.modules.coding.sandbox import execute_python_isolated, execute_terminal_command

router = APIRouter(prefix="/api/coding", tags=["coding"])


class CodeRunRequest(BaseModel):
    language: str = Field(
        default="python",
        pattern="^(python|javascript|typescript|cpp|java|go|sql|html|css)$",
    )
    code: str = Field(min_length=1, max_length=20000)
    mode: str = Field(default="run", pattern="^(run|submit|draft)$")


class TerminalRunRequest(BaseModel):
    command: str = Field(min_length=1, max_length=500)
    language: str = Field(default="python")
    code: str = Field(default="", max_length=20000)
    stdin_data: str = Field(default="", max_length=4000)


DEFAULT_CHALLENGES = [
    {
        "title": "Two Sum Indices",
        "topic_name": "Hash Tables & Lookup",
        "difficulty": "easy",
        "statement": (
            "Read a target integer on the first line, and space-separated integers on the second line. "
            "Print the 0-based indices of the two numbers that add up to target, separated by a space."
        ),
        "examples": [
            {"input": "9\n2 7 11 15", "output": "0 1", "explanation": "nums[0] + nums[1] = 2 + 7 = 9"},
            {"input": "6\n3 2 4", "output": "1 2", "explanation": "nums[1] + nums[2] = 2 + 4 = 6"},
        ],
        "constraints": ["2 <= len(nums) <= 10^4", "Exactly one valid solution exists", "Target O(n) time"],
        "hints": [
            "Store previously seen numbers and their indices in a dictionary/hash map.",
            "For each number x, check if (target - x) is already in the dictionary.",
        ],
        "starter_code": {
            "python": (
                "import sys\n\n"
                "def solve():\n"
                "    lines = sys.stdin.read().strip().splitlines()\n"
                "    target = int(lines[0])\n"
                "    nums = list(map(int, lines[1].split()))\n"
                "    seen = {}\n"
                "    for i, x in enumerate(nums):\n"
                "        need = target - x\n"
                "        if need in seen:\n"
                "            print(seen[need], i)\n"
                "            return\n"
                "        seen[x] = i\n\n"
                "if __name__ == '__main__':\n"
                "    solve()\n"
            ),
            "javascript": "// JavaScript execution requires a Node.js sandbox runtime.\n// Switch to Python to run in the local isolated sandbox.\n",
        },
        "test_cases": [
            {"input_data": "9\n2 7 11 15", "expected_output": "0 1", "is_hidden": False},
            {"input_data": "6\n3 2 4", "expected_output": "1 2", "is_hidden": False},
            {"input_data": "10\n5 5", "expected_output": "0 1", "is_hidden": True},
        ],
    },
    {
        "title": "Valid Parentheses",
        "topic_name": "Stacks & Parsing",
        "difficulty": "easy",
        "statement": (
            "Read a string containing only '(', ')', '{', '}', '[' and ']'. "
            "Print 'true' if the input string has valid balanced brackets, otherwise print 'false'."
        ),
        "examples": [
            {"input": "()[]{}", "output": "true", "explanation": "Every bracket closes in matching order."},
            {"input": "([)]", "output": "false", "explanation": "Closing order is invalid."},
        ],
        "constraints": ["1 <= len(s) <= 10^4", "O(n) time and O(n) space using a stack"],
        "hints": [
            "Push opening brackets onto a stack.",
            "When you see a closing bracket, check that the stack is non-empty and its top matches.",
        ],
        "starter_code": {
            "python": (
                "import sys\n\n"
                "def is_valid(s: str) -> bool:\n"
                "    # Write your stack solution here\n"
                "    pairs = {')': '(', ']': '[', '}': '{'}\n"
                "    stack = []\n"
                "    for ch in s:\n"
                "        if ch in pairs:\n"
                "            if not stack or stack.pop() != pairs[ch]:\n"
                "                return False\n"
                "        else:\n"
                "            stack.append(ch)\n"
                "    return len(stack) == 0\n\n"
                "s = sys.stdin.read().strip()\n"
                "print('true' if is_valid(s) else 'false')\n"
            ),
            "javascript": "// Switch to Python to run in the local isolated sandbox.\n",
        },
        "test_cases": [
            {"input_data": "()[]{}", "expected_output": "true", "is_hidden": False},
            {"input_data": "([)]", "expected_output": "false", "is_hidden": False},
            {"input_data": "{[()]}", "expected_output": "true", "is_hidden": True},
        ],
    },
    {
        "title": "Binary Search Target",
        "topic_name": "Binary Search & Divide-and-Conquer",
        "difficulty": "medium",
        "statement": (
            "Read a target integer on the first line, and a sorted list of space-separated integers on the second line. "
            "Print the 0-based index of target, or -1 if it is not present."
        ),
        "examples": [
            {"input": "9\n-1 0 3 5 9 12", "output": "4", "explanation": "9 is at index 4."},
            {"input": "2\n-1 0 3 5 9 12", "output": "-1", "explanation": "2 is not in the array."},
        ],
        "constraints": ["1 <= len(nums) <= 10^5", "Must run in O(log n) time"],
        "hints": [
            "Maintain low and high pointers and compute mid = (low + high) // 2.",
        ],
        "starter_code": {
            "python": (
                "import sys\n\n"
                "lines = sys.stdin.read().strip().splitlines()\n"
                "target = int(lines[0])\n"
                "nums = list(map(int, lines[1].split()))\n"
                "lo, hi = 0, len(nums) - 1\n"
                "ans = -1\n"
                "while lo <= hi:\n"
                "    mid = (lo + hi) // 2\n"
                "    if nums[mid] == target:\n"
                "        ans = mid\n"
                "        break\n"
                "    elif nums[mid] < target:\n"
                "        lo = mid + 1\n"
                "    else:\n"
                "        hi = mid - 1\n"
                "print(ans)\n"
            ),
            "javascript": "// Switch to Python to run in the local isolated sandbox.\n",
        },
        "test_cases": [
            {"input_data": "9\n-1 0 3 5 9 12", "expected_output": "4", "is_hidden": False},
            {"input_data": "2\n-1 0 3 5 9 12", "expected_output": "-1", "is_hidden": False},
            {"input_data": "5\n5", "expected_output": "0", "is_hidden": True},
        ],
    },
]


def ensure_default_challenges(db: Session) -> None:
    if db.query(CodingChallenge).count() > 0:
        return
    for item in DEFAULT_CHALLENGES:
        ch = CodingChallenge(
            title=item["title"],
            topic_name=item["topic_name"],
            difficulty=item["difficulty"],
            statement=item["statement"],
            examples=item["examples"],
            constraints=item["constraints"],
            hints=item["hints"],
            starter_code=item["starter_code"],
            default_language="python",
        )
        db.add(ch)
        db.flush()
        for idx, tc in enumerate(item["test_cases"], start=1):
            db.add(
                TestCase(
                    challenge_id=ch.id,
                    input_data=tc["input_data"],
                    expected_output=tc["expected_output"],
                    is_hidden=tc["is_hidden"],
                    position=idx,
                )
            )
    db.commit()


def serialize_challenge(ch: CodingChallenge, user_id: int, db: Session) -> dict:
    subs = (
        db.query(CodeSubmission)
        .filter(CodeSubmission.challenge_id == ch.id, CodeSubmission.user_id == user_id)
        .order_by(CodeSubmission.created_at.desc())
        .limit(10)
        .all()
    )
    latest_draft = next((s for s in subs if s.status == "draft"), None)
    return {
        "id": ch.id,
        "title": ch.title,
        "topic_name": ch.topic_name,
        "difficulty": ch.difficulty,
        "statement": ch.statement,
        "examples": ch.examples,
        "constraints": ch.constraints,
        "hints": ch.hints,
        "starter_code": ch.starter_code,
        "default_language": ch.default_language,
        "latest_code": latest_draft.code if latest_draft else None,
        "test_cases": [
            {
                "id": tc.id,
                "input_data": tc.input_data,
                "expected_output": tc.expected_output,
                "is_hidden": tc.is_hidden,
                "position": tc.position,
            }
            for tc in ch.test_cases
            if not tc.is_hidden
        ],
        "total_test_cases": len(ch.test_cases),
        "submissions": [
            {
                "id": s.id,
                "language": s.language,
                "status": s.status,
                "passed_count": s.passed_count,
                "total_count": s.total_count,
                "stdout": s.stdout,
                "stderr": s.stderr,
                "test_results": s.test_results,
                "created_at": s.created_at.isoformat(),
            }
            for s in subs
            if s.status != "draft"
        ],
    }


@router.get("/challenges")
def list_challenges(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ensure_default_challenges(db)
    rows = db.query(CodingChallenge).order_by(CodingChallenge.id.asc()).all()
    out = []
    for ch in rows:
        subs = (
            db.query(CodeSubmission)
            .filter(
                CodeSubmission.challenge_id == ch.id,
                CodeSubmission.user_id == current_user.id,
                CodeSubmission.status != "draft",
            )
            .all()
        )
        solved = any(s.status == "passed" for s in subs)
        out.append(
            {
                "id": ch.id,
                "title": ch.title,
                "topic_name": ch.topic_name,
                "difficulty": ch.difficulty,
                "solved": solved,
                "attempts": len(subs),
            }
        )
    return out


@router.get("/challenges/{challenge_id}")
def get_challenge(
    challenge_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_default_challenges(db)
    ch = db.query(CodingChallenge).filter(CodingChallenge.id == challenge_id).first()
    if not ch:
        raise HTTPException(status_code=404, detail="Coding challenge not found")
    return serialize_challenge(ch, current_user.id, db)


@router.post("/challenges/{challenge_id}/execute")
def execute_challenge(
    challenge_id: int,
    payload: CodeRunRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ch = db.query(CodingChallenge).filter(CodingChallenge.id == challenge_id).first()
    if not ch:
        raise HTTPException(status_code=404, detail="Coding challenge not found")

    if payload.mode == "draft":
        draft = (
            db.query(CodeSubmission)
            .filter(
                CodeSubmission.user_id == current_user.id,
                CodeSubmission.challenge_id == ch.id,
                CodeSubmission.status == "draft",
            )
            .first()
        )
        if not draft:
            draft = CodeSubmission(
                user_id=current_user.id,
                challenge_id=ch.id,
                language=payload.language,
                code=payload.code,
                status="draft",
            )
            db.add(draft)
        else:
            draft.language = payload.language
            draft.code = payload.code
        db.commit()
        return {"status": "draft_saved"}

    if payload.language != "python":
        raise HTTPException(
            status_code=400,
            detail="Only Python isolated execution is enabled in this local environment (no Node.js sandbox runtime installed).",
        )

    cases = ch.test_cases if payload.mode == "submit" else [tc for tc in ch.test_cases if not tc.is_hidden]
    test_results = []
    passed_count = 0
    combined_stdout = []
    combined_stderr = []
    overall_status = "passed"

    for tc in cases:
        res = execute_python_isolated(payload.code, tc.input_data)
        actual = res.stdout.strip()
        expected = tc.expected_output.strip()
        is_pass = res.status == "passed" and actual == expected
        if is_pass:
            passed_count += 1
        elif res.status == "timeout":
            overall_status = "timeout"
        elif res.status == "error" and overall_status != "timeout":
            overall_status = "error"
        elif overall_status == "passed":
            overall_status = "failed"

        if res.stdout:
            combined_stdout.append(res.stdout.strip())
        if res.stderr:
            combined_stderr.append(res.stderr.strip())

        test_results.append(
            {
                "test_case_id": tc.id,
                "is_hidden": tc.is_hidden,
                "input": "[hidden]" if tc.is_hidden else tc.input_data,
                "expected": "[hidden]" if tc.is_hidden else expected,
                "actual": "[hidden]" if tc.is_hidden and not is_pass else actual,
                "passed": is_pass,
                "error": res.stderr.strip() if res.stderr else None,
            }
        )

    if passed_count == len(cases) and len(cases) > 0:
        overall_status = "passed"

    stdout_str = "\n".join(combined_stdout)[:4000]
    stderr_str = "\n".join(combined_stderr)[:4000]

    submission_id = None
    if payload.mode == "submit":
        sub = CodeSubmission(
            user_id=current_user.id,
            challenge_id=ch.id,
            language=payload.language,
            code=payload.code,
            status=overall_status,
            passed_count=passed_count,
            total_count=len(cases),
            stdout=stdout_str,
            stderr=stderr_str,
            test_results=test_results,
        )
        db.add(sub)

        # Update topic mastery & revision queue on submit
        now = datetime.now(timezone.utc)
        topic = (
            db.query(Topic)
            .filter(Topic.user_id == current_user.id, Topic.name == ch.topic_name)
            .first()
        )
        if not topic:
            topic = Topic(user_id=current_user.id, name=ch.topic_name, mastery_score=0.5)
            db.add(topic)
            db.flush()

        topic.attempts_count += 1
        if overall_status == "passed":
            topic.correct_count += 1
            topic.mastery_score = min(1.0, round(topic.mastery_score + 0.15, 2))
        else:
            topic.mastery_score = max(0.1, round(topic.mastery_score - 0.12, 2))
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
                        title=ch.topic_name,
                        reason=f"Failed coding challenge: {ch.title}",
                        quick_prompt=ch.statement[:220],
                        quick_answer=ch.hints[0] if ch.hints else "Review edge cases and time complexity.",
                        priority="high",
                        due_date=now.date(),
                        status="due",
                    )
                )
        topic.last_reviewed_at = now
        db.commit()
        db.refresh(sub)
        submission_id = sub.id

    return {
        "submission_id": submission_id,
        "mode": payload.mode,
        "status": overall_status,
        "passed_count": passed_count,
        "total_count": len(cases),
        "stdout": stdout_str,
        "stderr": stderr_str,
        "test_results": test_results,
    }


@router.post("/terminal")
def run_terminal_command(
    payload: TerminalRunRequest,
    current_user: User = Depends(get_current_user),
):
    res = execute_terminal_command(
        command=payload.command,
        code=payload.code,
        language=payload.language,
        stdin_data=payload.stdin_data,
    )
    return {
        "status": res.status,
        "stdout": res.stdout,
        "stderr": res.stderr,
    }
