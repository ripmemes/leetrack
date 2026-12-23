"""Authentication, access control and rate limit tests. The AI client is mocked."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
import sqlite3
import sys
from types import SimpleNamespace
from unittest.mock import Mock

import jwt
import pytest
from sqlalchemy import inspect, text

SECRET = "test-secret-that-is-at-least-32-bytes-long"
FRONTEND = "http://localhost:3000"
PROTECTED = [
    ("GET", "/api/"),
    ("GET", "/api/userId"),
    ("GET", "/api/conversations"),
    ("GET", "/api/messages?conversation_id=1"),
    ("POST", "/api/ai"),
    ("DELETE", "/api/deleteconvo?conversation_id=1"),
]


@pytest.fixture(scope="module")
def backend(tmp_path_factory):
    """Imports the app against a throwaway database, without real keys."""
    db_file = tmp_path_factory.mktemp("db") / "test.sqlite3"
    with pytest.MonkeyPatch.context() as mp:
        mp.setenv("DATABASE_URL", f"sqlite:///{db_file}")
        mp.setenv("SECRET_AUTHENTIFICATION_KEY", SECRET)
        mp.setenv("OPENAI_API_KEY", "test")
        mp.setenv("FRONTEND_ORIGIN", FRONTEND)
        mp.setenv("DEBUG", "False")
        mp.syspath_prepend(str(Path(__file__).resolve().parent))
        import app as backend_app

        assert backend_app.app.debug is False
        # Off by default, so tests do not count against each other.
        backend_app.limiter.enabled = False

        assert str(db_file) in backend_app.app.config["SQLALCHEMY_DATABASE_URI"]
        yield backend_app
        for name in ("app", "routes", "models"):
            sys.modules.pop(name, None)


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
        client.post("/api/register", json={"username": name, "e-mail": f"{name}@x.io", "password": "pw"})
        assert login(client, name).status_code == 200
        return client, client.get("/api/userId").get_json()["userId"]

    return _make


def login(client, name, password="pw"):
    return client.post("/api/login", json={"username/e-mail": name, "password": password})


@pytest.mark.parametrize("method,url", PROTECTED)
def test_requires_cookie(backend, ai_client, method, url):
    client = backend.app.test_client()
    body = {"json": {"message": "hi", "user_id": 1}} if method == "POST" else {}
    assert client.open(url, method=method, **body).status_code == 401
    ai_client.chat.completions.create.assert_not_called()


@pytest.mark.parametrize(
    "key,expires_in", [(SECRET, -10), ("another-secret-that-is-32-bytes-or-more", 60)]
)
def test_rejects_expired_or_forged_token(backend, key, expires_in):
    exp = datetime.now(timezone.utc) + timedelta(seconds=expires_in)
    client = backend.app.test_client()
    client.set_cookie("access_token", jwt.encode({"user_id": 1, "exp": exp}, key, algorithm="HS256"))
    assert client.get("/api/userId").status_code == 401


def test_authorization_header_is_not_accepted(backend, make_user):
    client, _ = make_user("alice")
    token = client.get_cookie("access_token").value
    headers = {"Authorization": f"Bearer {token}"}
    assert backend.app.test_client().get("/api/userId", headers=headers).status_code == 401


@pytest.mark.parametrize("debug", [True, False])
def test_login_cookie_flags(backend, make_user, monkeypatch, debug):
    client, _ = make_user("alice")
    monkeypatch.setattr(backend.app, "debug", debug)
    response = login(client, "alice")
    cookie = response.headers["Set-Cookie"]
    assert "HttpOnly" in cookie
    assert "SameSite=Strict" in cookie
    assert "Max-Age=3600" in cookie
    assert ("Secure" in cookie) is not debug
    assert client.get_cookie("access_token").value not in response.get_data(as_text=True)


def test_failed_login_sets_no_cookie(make_user):
    client, _ = make_user("alice")
    response = login(client, "alice", "wrong")
    assert response.status_code == 401
    assert "Set-Cookie" not in response.headers


def test_user_cannot_access_another_users_conversation(make_user, ai_client):
    alice, alice_id = make_user("alice")
    bob, bob_id = make_user("bob")
    convo = bob.post("/api/ai", json={"message": "bob's secret"}).get_json()["conversation_id"]
    query = f"conversation_id={convo}&user_id={bob_id}"

    assert alice.get(f"/api/conversations?user_id={bob_id}").get_json() == []
    assert alice.get(f"/api/messages?{query}").get_json() == []
    assert alice.delete(f"/api/deleteconvo?{query}").status_code == 404

    # Posting into Bob's conversation starts a new one, without Bob's history.
    reply = alice.post(f"/api/ai?convoId={convo}", json={"message": "hi", "user_id": bob_id}).get_json()
    assert reply["conversation_id"] != convo
    assert "bob's secret" not in str(ai_client.chat.completions.create.call_args)

    messages = bob.get(f"/api/messages?conversation_id={convo}").get_json()
    assert [m["content"] for m in messages] == ["bob's secret", "A hint"]


def test_spoofed_user_id_is_ignored(make_user):
    alice, alice_id = make_user("alice")
    bob, bob_id = make_user("bob")
    alice.post("/api/ai", json={"message": "hi", "user_id": bob_id})

    assert bob.get("/api/conversations").get_json() == []
    assert [c["user_id"] for c in alice.get("/api/conversations").get_json()] == [alice_id]


def test_owner_can_delete_conversation(make_user):
    client, _ = make_user("alice")
    convo = client.post("/api/ai", json={"message": "hi"}).get_json()["conversation_id"]
    assert client.delete(f"/api/deleteconvo?conversation_id={convo}").status_code == 200
    assert client.get("/api/conversations").get_json() == []


def test_logout_clears_cookie(make_user):
    client, _ = make_user("alice")
    assert client.post("/api/logout").status_code == 200
    assert client.get_cookie("access_token") is None
    assert client.get("/api/userId").status_code == 401


@pytest.mark.parametrize("origin,allowed", [(FRONTEND, True), ("http://evil.example", False)])
def test_cors_allows_only_the_frontend(backend, origin, allowed):
    response = backend.app.test_client().options(
        "/api/ai",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.headers.get("Access-Control-Allow-Origin") == (origin if allowed else None)
    assert response.headers.get("Access-Control-Allow-Credentials") == ("true" if allowed else None)


@pytest.fixture
def limited(backend, monkeypatch):
    """Turns rate limiting on. Counts are kept in memory."""
    monkeypatch.setattr(backend.limiter, "enabled", True)

    def _client(ip, client=None):
        client = client or backend.app.test_client()
        client.environ_base["REMOTE_ADDR"] = ip
        return client

    return _client


def assert_limited(response):
    assert response.status_code == 429
    assert response.get_json() == {"error": "Too many requests. Please try again later."}


def test_login_is_limited_per_ip(make_user, limited):
    make_user("alice")
    client = limited("10.0.0.1")
    preflight = {"Origin": FRONTEND, "Access-Control-Request-Method": "POST"}
    for _ in range(5):
        client.options("/api/login", headers=preflight)
        assert login(client, "alice", "wrong").status_code == 401
    assert_limited(login(client, "alice"))
    assert login(limited("10.0.0.2"), "alice").status_code == 200


def test_register_is_limited_per_ip(make_user, limited):
    client = limited("10.0.0.3")
    for _ in range(5):
        assert client.post("/api/register", json={}).status_code == 400
    assert_limited(client.post("/api/register", json={}))


def test_ai_is_limited_per_user(make_user, limited, ai_client):
    alice, _ = make_user("alice")
    bob, _ = make_user("bob")
    limited("10.0.0.4", alice)
    limited("10.0.0.4", bob)
    for _ in range(10):
        assert alice.post("/api/ai", json={"message": "hi"}).status_code == 200
    assert_limited(alice.post("/api/ai", json={"message": "hi"}))
    assert ai_client.chat.completions.create.call_count == 10
    assert bob.post("/api/ai", json={"message": "hi"}).status_code == 200


def test_unknown_user_and_wrong_password_look_the_same(backend, make_user):
    client, _ = make_user("alice")
    wrong = login(client, "alice", "wrong")
    unknown = login(client, "nobody", "wrong")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.get_json() == unknown.get_json() == {"error": "Invalid credentials"}


def test_startup_adds_unique_indexes_to_an_existing_database(backend, make_user):
    with backend.app.app_context():
        for name in ("uq_users_username", "uq_users_email"):
            backend.db.session.execute(text(f"DROP INDEX {name}"))
        backend.db.session.commit()
        backend.database.create_all(backend.app)
        backend.database.create_all(backend.app)
        indexes = inspect(backend.db.engine).get_indexes("users")
    assert {i["name"] for i in indexes if i["unique"]} == {"uq_users_username", "uq_users_email"}


@pytest.mark.parametrize("name,email", [("alice", "new@x.io"), ("new", "alice@x.io")])
def test_database_rejects_duplicate_that_passes_the_check(backend, make_user, monkeypatch, name, email):
    client, _ = make_user("alice")
    # Simulates a second registration that ran its check before the first one was saved.
    users = Mock()
    users.query.filter.return_value.first.return_value = None
    users.side_effect = backend.db.Model.registry._class_registry["Users"]
    monkeypatch.setattr(sys.modules["services.auth_service"], "Users", users)

    response = client.post("/api/register", json={"username": name, "e-mail": email, "password": "pw"})
    assert response.status_code == 400
    assert response.get_json() == {"error": "Username or email already in use."}


def test_ai_receives_the_history_and_the_newest_message(make_user, ai_client):
    client, _ = make_user("alice")
    convo = client.post("/api/ai", json={"message": "first"}).get_json()["conversation_id"]
    client.post(f"/api/ai?convoId={convo}", json={"message": "second"})

    prompt = ai_client.chat.completions.create.call_args.kwargs["messages"]
    assert [m["content"] for m in prompt[1:]] == ["first", "A hint", "second"]


def test_failed_ai_call_saves_nothing(make_user, ai_client):
    client, _ = make_user("alice")
    convo = client.post("/api/ai", json={"message": "first"}).get_json()["conversation_id"]
    ai_client.chat.completions.create.side_effect = RuntimeError("Groq is down")
    assert client.post(f"/api/ai?convoId={convo}", json={"message": "lost"}).status_code == 500

    messages = client.get(f"/api/messages?conversation_id={convo}").get_json()
    assert [m["content"] for m in messages] == ["first", "A hint"]


@pytest.mark.parametrize("url", ["/api/login", "/api/register"])
@pytest.mark.parametrize(
    "body",
    [
        [1],
        "text",
        {"username/e-mail": {"a": 1}, "username": {"a": 1}, "e-mail": "a@x.io", "password": "pw"},
        {"username/e-mail": "alice", "username": "alice", "e-mail": "a@x.io", "password": 5},
    ],
)
def test_malformed_credentials_are_rejected(backend, make_user, url, body):
    assert backend.app.test_client().post(url, json=body).status_code == 400


@pytest.mark.parametrize("body", [[1], {"message": {"a": 1}}])
def test_malformed_ai_message_is_rejected(make_user, ai_client, body):
    client, _ = make_user("alice")
    assert client.post("/api/ai", json=body).status_code == 400
    ai_client.chat.completions.create.assert_not_called()


def test_database_is_not_locked_while_the_ai_answers(backend, make_user, ai_client):
    client, _ = make_user("alice")
    convo = client.post("/api/ai", json={"message": "first"}).get_json()["conversation_id"]
    answer = ai_client.chat.completions.create.return_value

    def write_from_another_connection(**_):
        other = sqlite3.connect(backend.app.config["SQLALCHEMY_DATABASE_URI"][len("sqlite:///"):], timeout=0)
        other.execute("BEGIN IMMEDIATE")  # raises "database is locked" if a write is open
        other.close()
        return answer

    ai_client.chat.completions.create.side_effect = write_from_another_connection
    assert client.post("/api/ai", json={"message": "new chat"}).status_code == 200
    assert client.post(f"/api/ai?convoId={convo}", json={"message": "second"}).status_code == 200
    messages = client.get(f"/api/messages?conversation_id={convo}").get_json()
    assert [m["content"] for m in messages] == ["first", "A hint", "second", "A hint"]
