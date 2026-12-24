"""Fixtures shared by the backend tests."""
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

SECRET = "test-secret-that-is-at-least-32-bytes-long"
FRONTEND = "http://localhost:3000"


@pytest.fixture(scope="session")
def backend(tmp_path_factory):
    """Imports the app against a throwaway database, without real keys."""
    db_file = tmp_path_factory.mktemp("db") / "test.sqlite3"
    with pytest.MonkeyPatch.context() as mp:
        mp.setenv("DATABASE_URL", f"sqlite:///{db_file}")
        mp.setenv("SECRET_AUTHENTIFICATION_KEY", SECRET)
        mp.setenv("OPENAI_API_KEY", "test")
        mp.setenv("FRONTEND_ORIGIN", FRONTEND)
        mp.setenv("DEBUG", "False")
        mp.setenv("BEHIND_PROXY", "False")
        mp.setenv("AI_DAILY_LIMIT_PER_USER", "30")
        mp.setenv("AI_DAILY_LIMIT_TOTAL", "500")
        mp.syspath_prepend(str(Path(__file__).resolve().parent))
        import app as backend_app

        assert backend_app.app.debug is False
        # Off by default, so tests do not count against each other.
        backend_app.limiter.enabled = False

        assert str(db_file) in backend_app.app.config["SQLALCHEMY_DATABASE_URI"]
        yield backend_app


@pytest.fixture
def ai_client(backend, monkeypatch):
    client = Mock()
    client.chat.completions.create.return_value = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content="A hint"))]
    )
    monkeypatch.setattr(backend.ai_service, "client", client)
    return client


@pytest.fixture
def make_user(backend, ai_client):
    """Returns a function giving a logged-in client and its user ID."""
    with backend.app.app_context():
        backend.db.drop_all()
        backend.db.create_all()

    def _make(name):
        client = backend.app.test_client()
        client.post("/api/register", json={"username": name, "e-mail": f"{name}@x.io", "password": "password"})
        assert login(client, name).status_code == 200
        return client, client.get("/api/userId").get_json()["userId"]

    return _make


def login(client, name, password="password"):
    return client.post("/api/login", json={"username/e-mail": name, "password": password})
