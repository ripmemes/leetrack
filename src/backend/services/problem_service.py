import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import func, or_
from sqlalchemy.dialects.sqlite import insert

from models import Notes, Problems, Solutions, db
from services.signature import check_signature, check_tests, starter_code

LANGUAGES = ("python", "javascript", "typescript")
DIFFICULTIES = ("Easy", "Medium", "Hard")
MAX_TITLE = 200
MAX_LINK = 500
MAX_SUMMARY = 10_000
MAX_CODE = 50_000
MAX_NOTE = 50_000
MAX_TESTS = 50
MAX_TESTS_SIZE = 50_000  # characters of JSON
MAX_PRIVATE_PROBLEMS = 100
MAX_ID = 2**63 - 1  # the largest number SQLite can compare with an ID


class LimitReached(Exception):
    """The user has as many private problems as allowed."""


def is_valid_text(value: Any, limit: int) -> bool:
    """Tells whether a value is a string, possibly empty, that can be stored."""
    if not isinstance(value, str) or len(value) > limit:
        return False
    try:
        value.encode()
    except UnicodeEncodeError:  # half of a surrogate pair, which SQLite rejects
        return False
    return True


def check_problem(data: dict[str, Any]) -> dict[str, Any]:
    """Returns the fields that catalog and private problems share, or raises ValueError."""
    title, summary, link = data.get("title"), data.get("summary"), data.get("link") or None
    if not is_valid_text(title, MAX_TITLE) or not title.strip():
        raise ValueError(f"title must have 1 to {MAX_TITLE} characters")
    if not is_valid_text(summary, MAX_SUMMARY) or not summary.strip():
        raise ValueError(f"summary must have 1 to {MAX_SUMMARY} characters")
    # Other schemes, such as javascript:, would run code when the link is clicked.
    if link is not None and not (
        is_valid_text(link, MAX_LINK) and link.startswith(("https://", "http://"))
    ):
        raise ValueError(f"link must start with https:// or http:// and have at most {MAX_LINK} characters")
    signature = check_signature(data.get("signature"))
    tests = check_tests(data.get("tests"), signature, MAX_TESTS)
    if len(json.dumps(tests)) > MAX_TESTS_SIZE:
        raise ValueError(f"tests must have at most {MAX_TESTS_SIZE} characters")
    return {
        "title": title.strip(), "summary": summary, "link": link, "signature": signature, "tests": tests,
    }


def _utc(value: datetime) -> str:
    """SQLite drops the time zone, so it is added again."""
    return value.replace(tzinfo=timezone.utc).isoformat()


class ProblemService:
    """Handles catalog and private problems, and each user's solutions and notes."""

    def get_visible(self, problem_id: int, user_id: int) -> Problems | None:
        """Returns a catalog problem or one of the user's own, otherwise None."""
        if not 0 < problem_id <= MAX_ID:
            return None
        return Problems.query.filter(
            Problems.id == problem_id,
            or_(Problems.owner_id.is_(None), Problems.owner_id == user_id),
        ).first()

    def _get_own(self, problem_id: int, user_id: int) -> Problems | None:
        problem = self.get_visible(problem_id, user_id)
        return problem if problem and problem.owner_id == user_id else None

    def list_problems(self, user_id: int) -> list[dict[str, Any]]:
        """Lists the visible problems with the user's status, without their content."""
        solved = dict(
            db.session.query(Solutions.problem_id, func.max(Solutions.solved))
            .filter_by(user_id=user_id)
            .group_by(Solutions.problem_id)
            .all()
        )
        problems = (
            db.session.query(
                Problems.id, Problems.title, Problems.difficulty, Problems.topics, Problems.owner_id
            )
            .filter(or_(Problems.owner_id.is_(None), Problems.owner_id == user_id))
            .order_by(func.lower(Problems.title), Problems.id)
        )
        return [
            {
                "id": p.id,
                "title": p.title,
                "difficulty": p.difficulty,
                "topics": p.topics,
                "private": p.owner_id is not None,
                "status": "new" if p.id not in solved else "solved" if solved[p.id] else "started",
            }
            for p in problems
        ]

    def describe(self, problem: Problems) -> dict[str, Any]:
        """Returns everything needed to work on a problem."""
        return {
            "id": problem.id,
            "title": problem.title,
            "difficulty": problem.difficulty,
            "topics": problem.topics,
            "private": problem.owner_id is not None,
            "summary": problem.summary,
            "link": problem.link,
            "credit": problem.credit,
            "signature": problem.signature,
            "starter": starter_code(problem.signature),
            "tests": problem.tests,
        }

    def create_problem(self, user_id: int, data: dict[str, Any]) -> Problems:
        """Creates a private problem. Raises ValueError or LimitReached."""
        fields = check_problem(data)
        if Problems.query.filter_by(owner_id=user_id).count() >= MAX_PRIVATE_PROBLEMS:
            raise LimitReached(f"You can have at most {MAX_PRIVATE_PROBLEMS} private problems")
        problem = Problems(owner_id=user_id, topics=[], **fields)
        db.session.add(problem)
        db.session.commit()
        return problem

    def update_problem(self, problem_id: int, user_id: int, data: dict[str, Any]) -> Problems | None:
        """Replaces the content of an own problem. Raises ValueError."""
        problem = self._get_own(problem_id, user_id)
        if problem:
            for name, value in check_problem(data).items():
                setattr(problem, name, value)
            db.session.commit()
        return problem

    def delete_problem(self, problem_id: int, user_id: int) -> bool:
        """Deletes an own problem with its solutions, note and conversations."""
        problem = self._get_own(problem_id, user_id)
        if not problem:
            return False
        db.session.delete(problem)
        db.session.commit()
        return True

    def get_solutions(self, problem_id: int, user_id: int) -> dict[str, dict[str, Any]]:
        """Returns the user's saved solutions by language."""
        return {
            s.language: {"code": s.code, "solved": s.solved, "updated_at": _utc(s.updated_at)}
            for s in Solutions.query.filter_by(problem_id=problem_id, user_id=user_id)
        }

    def save_solution(
        self, problem_id: int, user_id: int, language: str, code: str, solved: bool | None = None
    ) -> str:
        """Creates or replaces a solution and returns its time. Without solved, that mark is kept."""
        values: dict[str, Any] = {"code": code}
        if solved is not None:
            values["solved"] = solved
        keys = {"user_id": user_id, "problem_id": problem_id, "language": language}
        return self._save(Solutions, keys, values)

    def get_note(self, problem_id: int, user_id: int) -> dict[str, Any]:
        """Returns the user's note, which is empty until it is first saved."""
        note = Notes.query.filter_by(problem_id=problem_id, user_id=user_id).first()
        if not note:
            return {"content": "", "updated_at": None}
        return {"content": note.content, "updated_at": _utc(note.updated_at)}

    def save_note(self, problem_id: int, user_id: int, content: str) -> str:
        """Creates or replaces the user's note and returns its time."""
        return self._save(Notes, {"user_id": user_id, "problem_id": problem_id}, {"content": content})

    def _save(self, model: type, keys: dict[str, Any], values: dict[str, Any]) -> str:
        """Inserts or updates in one statement, so simultaneous autosaves cannot collide."""
        values["updated_at"] = datetime.now(timezone.utc)
        db.session.execute(
            insert(model).values(**keys, **values).on_conflict_do_update(index_elements=list(keys), set_=values)
        )
        db.session.commit()
        return _utc(values["updated_at"])

    def import_catalog(self, folder: Path) -> int:
        """Adds or updates the catalog problems from the JSON files and returns their number."""
        files = sorted(folder.glob("*.json"))
        for file in files:
            data = json.loads(file.read_text(encoding="utf-8"))
            try:
                fields = check_problem(data)
                if data["difficulty"] not in DIFFICULTIES:
                    raise ValueError("difficulty must be one of " + ", ".join(DIFFICULTIES))
            except ValueError as exc:
                raise ValueError(f"{file.name}: {exc}") from exc
            # The slug keeps the ID stable, so solutions stay attached after an update.
            problem = Problems.query.filter_by(slug=file.stem).first() or Problems(slug=file.stem)
            for name in ("difficulty", "topics", "credit"):
                fields[name] = data[name]
            for name, value in fields.items():
                setattr(problem, name, value)
            db.session.add(problem)
        db.session.commit()
        return len(files)
