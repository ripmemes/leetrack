"""Tests for problems, solutions, notes, the catalog and the migrations."""
import copy
import json
import sys
from pathlib import Path

import pytest
from flask_migrate import check, upgrade
from sqlalchemy import create_engine, inspect

BACKEND = Path(__file__).resolve().parent
PRIVATE = {
    "title": "Double",
    "link": "https://example.com/double",
    "summary": "Return twice the number.",
    "signature": {"name": "double_it", "params": [{"name": "my_number", "type": "int"}], "returns": "int"},
    "tests": [{"args": [2], "expected": 4}],
}


def changed(**fields):
    return {**copy.deepcopy(PRIVATE), **fields}


def create(client, **fields):
    response = client.post("/api/problems", json=changed(**fields))
    assert response.status_code == 201
    return response.get_json()["id"]


@pytest.fixture
def catalog(backend, make_user):
    """Imports the catalog and returns the ID of its first problem."""
    with backend.app.app_context():
        assert backend.problem_service.import_catalog(BACKEND / "catalog") == 20
        return backend.problem_service.list_problems(0)[0]["id"]


# --- Access between users


def test_user_cannot_read_or_change_another_users_problem(make_user):
    alice, _ = make_user("alice")
    bob, bob_id = make_user("bob")
    url = f"/api/problems/{create(bob)}"
    bob.put(f"{url}/note", json={"content": "bob's note"})
    bob.put(f"{url}/solutions/python", json={"code": "bob's code"})
    before = [bob.get(u).get_json() for u in (url, f"{url}/note", f"{url}/solutions")]

    assert alice.get("/api/problems").get_json() == []
    for method, path, body in [
        ("GET", url, None),
        ("PUT", url, changed(title="Mine", owner_id=1)),
        ("DELETE", url, None),
        ("GET", f"{url}/note", None),
        ("PUT", f"{url}/note", {"content": "x", "user_id": bob_id}),
        ("GET", f"{url}/solutions", None),
        ("PUT", f"{url}/solutions/python", {"code": "x", "user_id": bob_id}),
        ("POST", "/api/ai", {"message": "hi", "problem_id": int(url.rsplit("/", 1)[1])}),
    ]:
        response = alice.open(path, method=method, json=body)
        assert (response.status_code, response.get_json()) == (404, {"error": "Problem not found"}), path

    assert [bob.get(u).get_json() for u in (url, f"{url}/note", f"{url}/solutions")] == before


def test_notes_solutions_and_status_on_a_catalog_problem_are_separate(make_user, catalog):
    alice, _ = make_user("alice")
    bob, bob_id = make_user("bob")
    url = f"/api/problems/{catalog}"
    bob.put(f"{url}/note", json={"content": "bob's note"})
    bob.put(f"{url}/solutions/python", json={"code": "bob's code", "solved": True})

    assert alice.get(f"{url}/note?user_id={bob_id}").get_json() == {"content": "", "updated_at": None}
    assert alice.get(f"{url}/solutions?user_id={bob_id}").get_json() == {}
    assert {p["status"] for p in alice.get("/api/problems").get_json()} == {"new"}

    alice.put(f"{url}/note", json={"content": "alice's note", "user_id": bob_id})
    alice.put(f"{url}/solutions/python", json={"code": "alice's code", "user_id": bob_id})
    assert bob.get(f"{url}/note").get_json()["content"] == "bob's note"
    assert bob.get(f"{url}/solutions").get_json()["python"]["code"] == "bob's code"


def test_users_cannot_change_the_catalog(make_user, catalog):
    client, _ = make_user("alice")
    url = f"/api/problems/{catalog}"
    before = client.get(url).get_json()
    assert client.put(url, json=PRIVATE).status_code == 404
    assert client.delete(url).status_code == 404
    assert client.get(url).get_json() == before
    # Extra fields cannot turn a private problem into a catalog problem.
    own = client.post("/api/problems", json=changed(owner_id=None, slug="x", credit="x")).get_json()
    assert own["private"] is True and own["credit"] is None


# --- Problems


def test_create_change_and_delete_a_private_problem(backend, make_user):
    client, _ = make_user("alice")
    problem_id = create(client, title="  Double ")
    url = f"/api/problems/{problem_id}"
    problem = client.get(url).get_json()
    assert {key: problem[key] for key in PRIVATE} == PRIVATE
    assert client.get("/api/problems").get_json() == [
        {"id": problem_id, "title": "Double", "difficulty": None, "topics": [], "private": True, "status": "new"}
    ]

    assert client.put(url, json=changed(title="Twice", link=None)).get_json()["title"] == "Twice"
    assert client.get(url).get_json()["link"] is None

    client.put(f"{url}/note", json={"content": "x"})
    client.put(f"{url}/solutions/python", json={"code": "x"})
    client.post("/api/ai", json={"message": "hi", "problem_id": problem_id})
    assert client.delete(url).status_code == 200
    assert client.get(url).status_code == 404
    assert client.get("/api/conversations").get_json() == []
    with backend.app.app_context():
        for table in ("notes", "solutions", "messages"):
            assert backend.db.session.execute(backend.db.text(f"SELECT count(*) FROM {table}")).scalar() == 0
    # The ID is not given to another problem.
    assert create(client) > problem_id


def test_starter_code(make_user):
    client, _ = make_user("alice")
    signature = {
        "name": "find_all",
        "params": [{"name": "my_items", "type": "list[ int|None ]"}, {"name": "sizes", "type": "dict[str,float]"}],
        "returns": "list[str] | None",
    }
    tests = [{"args": [[1, None], {"a": 1, "b": 0.5}], "expected": None}]
    problem = client.post("/api/problems", json=changed(signature=signature, tests=tests)).get_json()
    assert problem["starter"] == {
        "python": (
            "def find_all(my_items: list[int | None], sizes: dict[str, float]) -> list[str] | None:\n"
            "    # Your solution\n    return None\n"
        ),
        "javascript": (
            "/**\n * @param {(number | null)[]} myItems\n * @param {Record<string, number>} sizes\n"
            " * @returns {string[] | null}\n */\n"
            "function findAll(myItems, sizes) {\n  // Your solution\n  return null\n}\n"
        ),
        "typescript": (
            "function findAll(myItems: (number | null)[], sizes: Record<string, number>): string[] | null {\n"
            "  // Your solution\n  return null\n}\n"
        ),
    }


def signature(name="f", param="x", type_="int", returns="int"):
    return {"signature": {"name": name, "params": [{"name": param, "type": type_}], "returns": returns}}


@pytest.mark.parametrize(
    "fields",
    [
        {"title": " "},
        {"title": "a" * 201},
        {"title": 5},
        {"title": "\ud800"},
        {"summary": ""},
        {"summary": "a" * 10_001},
        {"link": "javascript:alert(1)"},
        {"link": "https://" + "a" * 500},
        {"signature": None},
        signature(name="x): pass #"),
        signature(name="lambda"),
        signature(name="new"),
        signature(name="f\n"),
        signature(param="1x"),
        signature(type_="Any"),
        signature(type_="list[int"),
        signature(type_="dict[int, int]"),
        signature(type_="int | None | None"),
        signature(type_="list[" * 30 + "int" + "]" * 30),
        signature(returns=None),
        {"tests": []},
        {"tests": [{"args": [1], "expected": 2}] * 51},
        {"tests": [{"args": [1]}]},
        {"tests": [{"args": [1, 2], "expected": 2}]},
        {"tests": [{"args": ["1"], "expected": 2}]},
        {"tests": [{"args": [True], "expected": 2}]},
        {"tests": [{"args": [2**53], "expected": 2}]},
        {"tests": [{"args": [1], "expected": None}]},
        {**signature(type_="float"), "tests": [{"args": [float("nan")], "expected": 1}]},
        {**signature(type_="str"), "tests": [{"args": ["a" * 50_000], "expected": 1}]},
    ],
)
def test_invalid_problems_are_rejected(make_user, fields):
    client, _ = make_user("alice")
    assert client.post("/api/problems", json=changed(**fields)).status_code == 400
    url = f"/api/problems/{create(client)}"
    assert client.put(url, json=changed(**fields)).status_code == 400
    assert client.get(url).get_json()["title"] == "Double"


def test_parameters_must_differ_in_every_language(make_user):
    client, _ = make_user("alice")
    params = [{"name": "a_1", "type": "int"}, {"name": "a1", "type": "int"}]
    body = changed(signature={"name": "f", "params": params, "returns": "int"}, tests=[{"args": [1, 2], "expected": 1}])
    assert client.post("/api/problems", json=body).status_code == 400


def test_private_problems_are_capped_per_user(make_user, monkeypatch):
    alice, _ = make_user("alice")
    bob, _ = make_user("bob")
    monkeypatch.setattr(sys.modules["services.problem_service"], "MAX_PRIVATE_PROBLEMS", 2)
    create(alice)
    problem_id = create(alice)
    assert alice.post("/api/problems", json=PRIVATE).status_code == 409
    create(bob)
    alice.delete(f"/api/problems/{problem_id}")
    create(alice)


@pytest.mark.parametrize("problem_id", [0, 999, 2**64])
def test_unknown_problem(make_user, problem_id):
    client, _ = make_user("alice")
    assert client.get(f"/api/problems/{problem_id}").status_code == 404
    assert client.post("/api/ai", json={"message": "hi", "problem_id": problem_id}).status_code == 404


# --- Solutions and notes


def test_solutions_are_saved_per_language(make_user):
    client, _ = make_user("alice")
    url = f"/api/problems/{create(client)}/solutions"

    def status():
        return client.get("/api/problems").get_json()[0]["status"]

    assert client.get(url).get_json() == {}

    client.put(f"{url}/python", json={"code": "a"})
    assert status() == "started"
    client.put(f"{url}/python", json={"code": "b", "solved": True})
    client.put(f"{url}/typescript", json={"code": ""})
    assert status() == "solved"
    # An autosave without the mark keeps it.
    saved = client.put(f"{url}/python", json={"code": "c"}).get_json()["updated_at"]
    solutions = client.get(url).get_json()
    assert solutions["python"] == {"code": "c", "solved": True, "updated_at": saved}
    assert solutions["typescript"]["code"] == "" and solutions["typescript"]["solved"] is False
    assert saved.endswith("+00:00")


def test_note_can_be_replaced_and_cleared(make_user):
    client, _ = make_user("alice")
    url = f"/api/problems/{create(client)}/note"
    for content in ("# First", ""):
        saved = client.put(url, json={"content": content}).get_json()["updated_at"]
        assert client.get(url).get_json() == {"content": content, "updated_at": saved}


@pytest.mark.parametrize(
    "path,body",
    [
        ("solutions/python", {"code": "a" * 50_001}),
        ("solutions/python", {"code": None}),
        ("solutions/python", {"code": "x", "solved": "yes"}),
        ("solutions/ruby", {"code": "x"}),
        ("note", {"content": "a" * 50_001}),
        ("note", {"content": "\ud800"}),
        ("note", [1]),
    ],
)
def test_invalid_solutions_and_notes_are_rejected(make_user, path, body):
    client, _ = make_user("alice")
    assert client.put(f"/api/problems/{create(client)}/{path}", json=body).status_code == 400


def test_oversized_request_is_rejected(make_user):
    client, _ = make_user("alice")
    response = client.put(f"/api/problems/{create(client)}/note", json={"content": "a" * 600_000})
    assert (response.status_code, response.get_json()) == (413, {"error": "The request is too large"})


# --- Tutor


def test_conversation_belongs_to_the_problem(make_user, catalog):
    client, _ = make_user("alice")
    client.post("/api/ai", json={"message": "hi", "problem_id": catalog})
    client.post("/api/ai", json={"message": "hi"})
    assert [c["problem_id"] for c in client.get("/api/conversations").get_json()] == [catalog, None]


@pytest.mark.parametrize("problem_id", ["1", True, [1]])
def test_malformed_problem_id_is_rejected(make_user, ai_client, problem_id):
    client, _ = make_user("alice")
    assert client.post("/api/ai", json={"message": "hi", "problem_id": problem_id}).status_code == 400
    ai_client.chat.completions.create.assert_not_called()


def ask(client, ai_client, query="", **body):
    """Asks the tutor and returns the conversation and the prompt that was sent."""
    response = client.post(f"/api/ai{query}", json=body)
    assert response.status_code == 200, response.get_json()
    return response.get_json()["conversation_id"], ai_client.chat.completions.create.call_args.kwargs["messages"]


def test_tutor_sees_the_work_but_does_not_save_it(make_user, ai_client, catalog):
    client, _ = make_user("alice")
    convo, prompt = ask(
        client, ai_client, message="why?", problem_id=catalog, language="python", code="a = 1\nb = 2",
        failures=["Expected: 2"], diagnostics=["Line 2: unused"],
    )
    context = prompt[-2]["content"]
    for text in ("Problem: ", "1| a = 1\n2| b = 2", "Expected: 2", "Line 2: unused"):
        assert text in context
    assert prompt[-1] == {"role": "user", "content": "why?"}
    messages = client.get(f"/api/messages?conversation_id={convo}").get_json()
    assert [m["content"] for m in messages] == ["why?", "A hint"]


@pytest.mark.parametrize("hint,name", [("nudge", "Nudge"), ("review", "Review my solution")])
def test_hint_sets_the_level_and_names_the_message(make_user, ai_client, catalog, hint, name):
    client, _ = make_user("alice")
    _, prompt = ask(client, ai_client, hint=hint, message="ignored", problem_id=catalog)
    assert "Stay at this level" in prompt[0]["content"]
    assert prompt[-1]["content"] == name
    _, prompt = ask(client, ai_client, message="hi", problem_id=catalog)
    assert "Stay at this level" not in prompt[0]["content"]


@pytest.mark.parametrize(
    "body",
    [
        {"hint": "solve"},
        {"hint": ["nudge"]},
        {"hint": "nudge", "problem_id": None},
        {"language": "ruby"},
        {"code": 1},
        {"failures": "text"},
        {"diagnostics": [1]},
    ],
)
def test_malformed_tutor_context_is_rejected(make_user, ai_client, catalog, body):
    client, _ = make_user("alice")
    body = {"message": "hi", "problem_id": catalog, **body}
    assert client.post("/api/ai", json=body).status_code == 400
    ai_client.chat.completions.create.assert_not_called()


def test_context_and_history_are_limited(make_user, ai_client, catalog):
    client, _ = make_user("alice")
    convo, prompt = ask(
        client, ai_client, message="m" * 5_000, problem_id=catalog, code="c" * 30_000 + "TAIL_OF_CODE",
        failures=["f" * 5_000] * 9, diagnostics=["d" * 5_000 + "\ud800"] * 40,
    )
    assert len(prompt[-2]["content"]) < 25_000
    assert "TAIL_OF_CODE" not in prompt[-2]["content"]
    query = f"?convoId={convo}"
    ask(client, ai_client, query, message="n" * 5_000, problem_id=catalog)
    # The first question no longer fits, and its answer is not sent without it.
    _, prompt = ask(client, ai_client, query, message="last", problem_id=catalog)
    assert [m["content"][:1] for m in prompt[1:] if "Problem: " not in m["content"]] == ["n", "A", "l"]
    for _ in range(6):
        _, prompt = ask(client, ai_client, query, message="x", problem_id=catalog)
    assert len(prompt) == 1 + 10 + 2


def test_conversations_are_listed_and_continued_per_problem(make_user, ai_client, catalog):
    client, _ = make_user("alice")
    other = create(client)
    convo, _ = ask(client, ai_client, message="first", problem_id=catalog)
    new, prompt = ask(client, ai_client, f"?convoId={convo}", message="second", problem_id=other)
    assert new != convo
    assert "first" not in [m["content"] for m in prompt]
    listed = client.get(f"/api/conversations?problem_id={other}").get_json()
    assert [c["id"] for c in listed] == [new]


# --- Catalog and migrations


def test_second_import_updates_the_catalog_and_keeps_solutions(backend, make_user, catalog, tmp_path):
    client, _ = make_user("alice")
    client.put(f"/api/problems/{catalog}/solutions/python", json={"code": "mine"})
    before = client.get("/api/problems").get_json()
    for file in (BACKEND / "catalog").glob("*.json"):
        data = json.loads(file.read_text(encoding="utf-8"))
        (tmp_path / file.name).write_text(json.dumps({**data, "summary": "New"}), encoding="utf-8")
    with backend.app.app_context():
        backend.problem_service.import_catalog(tmp_path)
    assert client.get("/api/problems").get_json() == before
    assert client.get(f"/api/problems/{catalog}").get_json()["summary"] == "New"
    assert client.get(f"/api/problems/{catalog}/solutions").get_json()["python"]["code"] == "mine"


def test_invalid_catalog_file_imports_nothing(backend, make_user, tmp_path):
    client, _ = make_user("alice")
    good = {**PRIVATE, "difficulty": "Easy", "topics": [], "credit": None}
    (tmp_path / "a.json").write_text(json.dumps(good))
    (tmp_path / "b.json").write_text(json.dumps({**good, "difficulty": "Impossible"}))
    with backend.app.app_context(), pytest.raises(ValueError, match="b.json"):
        backend.problem_service.import_catalog(tmp_path)
    assert client.get("/api/problems").get_json() == []


def test_migrations_create_the_tables_of_the_models(backend, tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'new.sqlite3'}")
    with backend.app.app_context():
        monkeypatch.setitem(backend.db.engines, None, engine)
        upgrade()
        check()  # exits if the models have changes without a migration
    indexes = {i["name"] for i in inspect(engine).get_indexes("users") if i["unique"]}
    assert indexes == {"uq_users_username", "uq_users_email"}
