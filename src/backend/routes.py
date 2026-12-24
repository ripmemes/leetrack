from functools import wraps
from typing import Any, Callable
from flask import Flask, Response, jsonify, request
from flask_limiter import Limiter, RateLimitExceeded
import jwt
from openai import RateLimitError
from werkzeug.exceptions import RequestEntityTooLarge

from services.ai_service import HINTS, AiTutorService
from services.auth_service import TOKEN_LIFETIME, AuthService
from services.conversation_service import ConversationService
from services.problem_service import (
    LANGUAGES,
    MAX_CODE,
    MAX_NOTE,
    LimitReached,
    ProblemService,
    is_valid_text,
)

AUTH_COOKIE = "access_token"
MAX_CREDENTIAL = 100  # characters in a username or e-mail address
MIN_PASSWORD = 8
MAX_PASSWORD = 1000
MAX_MESSAGE = 10_000


def json_object() -> dict[str, Any]:
    """Returns the JSON request body, or an empty dict if it is not an object."""
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def tutor_context(data: dict[str, Any]) -> dict[str, Any]:
    """Returns the user's work sent with a question, or raises ValueError. The service shortens it."""
    language, code = data.get("language"), data.get("code")
    if language is not None and language not in LANGUAGES:
        raise ValueError("language must be one of " + ", ".join(LANGUAGES))
    if code is not None and not isinstance(code, str):
        raise ValueError("code must be text")
    context = {"language": language, "code": code}
    for name in ("failures", "diagnostics"):
        texts = data.get(name, [])
        if not isinstance(texts, list) or not all(isinstance(text, str) for text in texts):
            raise ValueError(f"{name} must be a list of texts")
        context[name] = texts
    return context


def is_text(*values: Any, limit: int) -> bool:
    """Tells whether all values are non-empty strings of at most limit characters."""
    return all(is_valid_text(value, limit) and value for value in values)


class Routes:
    """Registers application HTTP endpoints with injected domain services."""

    def __init__(
        self,
        app: Flask,
        auth_service: AuthService,
        conversation_service: ConversationService,
        ai_service: AiTutorService,
        problem_service: ProblemService,
        limiter: Limiter,
    ) -> None:
        """Injects domain services and registers routes."""
        self.app = app
        self.auth_service = auth_service
        self.conversation_service = conversation_service
        self.ai_service = ai_service
        self.problem_service = problem_service
        self.limiter = limiter
        self._register_routes()

    def token_required(self, f: Callable[..., Any]) -> Callable[..., Any]:
        """Decorator ensuring the request carries a valid token cookie."""
        @wraps(f)
        def decorated(*args: Any, **kwargs: Any) -> Any:
            token = request.cookies.get(AUTH_COOKIE)
            if not token:
                return jsonify({"error": "Token is missing!"}), 401

            try:
                payload = self.auth_service.decode_token(token)
                request.user_id = payload["user_id"]
            except jwt.ExpiredSignatureError:
                return jsonify({"error": "Token expired"}), 401
            except jwt.InvalidTokenError:
                return jsonify({"error": "Invalid token"}), 401

            return f(*args, **kwargs)

        return decorated

    def _register_routes(self) -> None:
        @self.app.errorhandler(RateLimitExceeded)
        def rate_limited(exceeded: RateLimitExceeded) -> tuple[dict[str, str], int]:
            message = exceeded.limit.error_message if exceeded.limit else None
            return {"error": message or "Too many requests. Please try again later."}, 429

        @self.app.errorhandler(RateLimitError)
        def tutor_busy(_: RateLimitError) -> tuple[dict[str, str], int]:
            """Groq refused the question, because all users together share its limits."""
            return {"error": (
                "The tutor is getting too many questions right now. Try again in a minute, "
                "or later if this keeps happening."
            )}, 503

        @self.app.errorhandler(RequestEntityTooLarge)
        def too_large(_: RequestEntityTooLarge) -> tuple[dict[str, str], int]:
            return {"error": "The request is too large"}, 413

        @self.app.route("/api/register", methods=["POST"])
        @self.limiter.limit("5 per hour")
        def register() -> tuple[dict[str, str], int]:
            data = json_object()
            username = data.get("username")
            email = data.get("e-mail")
            password = data.get("password")

            if not (is_text(username, email, limit=MAX_CREDENTIAL) and is_text(password, limit=MAX_PASSWORD)):
                return {"error": (
                    f"All fields are required. Username and e-mail can have {MAX_CREDENTIAL} characters, "
                    f"the password {MAX_PASSWORD}."
                )}, 400
            if len(password) < MIN_PASSWORD:
                return {"error": f"The password needs at least {MIN_PASSWORD} characters."}, 400

            # Login tells the two apart by the @, so neither can pass for the other
            if "@" in username or "@" not in email:
                return {"error": "A username cannot contain @, and an e-mail address needs one."}, 400

            try:
                self.auth_service.register_user(username, email, password)
                return {"message": "User registered successfully"}, 201
            except ValueError as e:
                return {"error": str(e)}, 400

        @self.app.route("/api/login", methods=["POST"])
        @self.limiter.limit("5 per minute")
        def login() -> tuple[Any, int]:
            """Verifies credentials and sets the token as an HttpOnly cookie."""
            data = json_object()
            identifier = data.get("username/e-mail")
            password = data.get("password")

            if not is_text(identifier, password, limit=MAX_PASSWORD):
                return {"error": "Missing credentials"}, 400

            try:
                token = self.auth_service.authenticate(identifier, password)
            except ValueError as e:
                return {"error": str(e)}, 401

            response = jsonify({"message": "Login successful"})
            response.set_cookie(
                AUTH_COOKIE,
                token,
                max_age=TOKEN_LIFETIME,
                httponly=True,
                samesite="Strict",
                secure=not self.app.debug,
            )
            return response, 200

        @self.app.route("/api/logout", methods=["POST"])
        def logout() -> Response:
            """Clears the token cookie. Works without a valid token."""
            response = jsonify({"message": "Logged out"})
            response.delete_cookie(
                AUTH_COOKIE, httponly=True, samesite="Strict", secure=not self.app.debug
            )
            return response

        @self.app.route("/api/")
        @self.token_required
        def root() -> Any:
            """Validates authentication token on app load."""
            return jsonify({"message": f"Hello user {request.user_id}, welcome!"})
        @self.app.route("/api/userId")
        @self.token_required
        def user_id() -> Any:
            """Returns the authenticated user ID."""
            return jsonify({"userId": request.user_id})
        @self.app.route("/api/conversations")
        @self.token_required
        def conversations() -> tuple[Any, int]:
            """Fetches the authenticated user's conversations."""
            data = self.conversation_service.get_user_conversations(
                request.user_id, request.args.get("problem_id", type=int)
            )
            return jsonify(data), 200
        @self.app.route("/api/messages")
        @self.token_required
        def messages() -> tuple[Any, int]:
            """Fetches message history for a given conversation."""
            convo_id = request.args.get("conversation_id", type=int)
            if not convo_id:
                return jsonify({"error": "conversation_id is required"}), 400
            data = self.conversation_service.get_conversation_messages(convo_id, request.user_id)
            return jsonify(data), 200

        def user_key() -> str:
            return f"user:{request.user_id}"

        # Checked from the shortest window on, and for equal windows from the bottom decorator up.
        # The first breach stops the check, so a refused question does not count towards the total.
        @self.app.route("/api/ai", methods=["POST"])
        @self.token_required
        @self.limiter.limit("10 per minute", key_func=user_key)
        @self.limiter.shared_limit(
            lambda: f"{self.app.config['AI_DAILY_LIMIT_TOTAL']} per day",
            scope="ai-total",
            key_func=lambda: "everyone",
            error_message="The tutor has reached its daily limit for all users. Try again tomorrow.",
        )
        @self.limiter.limit(
            lambda: f"{self.app.config['AI_DAILY_LIMIT_PER_USER']} per day",
            key_func=user_key,
            error_message="You have reached your daily limit of tutor questions.",
        )
        def ai() -> tuple[Any, int]:
            """Answers a question or a hint button, seeing the user's work on the problem."""
            data = json_object()
            problem_id = data.get("problem_id")
            message = data.get("message")
            hint = data.get("hint")
            convo_id = request.args.get("convoId", type=int)

            if hint is None:
                if not is_text(message, limit=MAX_MESSAGE):
                    return jsonify({"error": f"message must have 1 to {MAX_MESSAGE} characters"}), 400
            elif not isinstance(hint, str) or hint not in HINTS:
                return jsonify({"error": "hint must be one of " + ", ".join(HINTS)}), 400
            elif problem_id is None:
                return jsonify({"error": "A hint needs a problem_id"}), 400
            try:
                context = tutor_context(data)
            except ValueError as e:
                return jsonify({"error": str(e)}), 400
            problem = None
            if problem_id is not None:
                if type(problem_id) is not int:
                    return jsonify({"error": "problem_id must be a number"}), 400
                found = self.problem_service.get_visible(problem_id, request.user_id)
                if not found:
                    return problem_not_found()
                problem = self.problem_service.describe(found)

            reply, convo_id = self.ai_service.chat(
                user_id=request.user_id,
                message_text=message,
                problem_id=problem_id,
                conversation_id=convo_id,
                problem=problem,
                context=context,
                hint=hint,
            )
            return jsonify({"reply": reply, "conversation_id": convo_id}), 200

        @self.app.delete("/api/deleteconvo")
        @self.token_required
        def delconvo() -> tuple[dict[str, str], int]:
            conversation_id = request.args.get("conversation_id", type=int)

            if not conversation_id:
                return {"error": "conversation_id is required"}, 400

            deleted = self.conversation_service.delete_conversation(conversation_id, request.user_id)
            if not deleted:
                return {"error": "Conversation not found!"}, 404

            return {"message": "Conversation deleted successfully"}, 200

        def problem_not_found() -> tuple[dict[str, str], int]:
            # The same answer for missing problems and those of other users.
            return {"error": "Problem not found"}, 404

        @self.app.get("/api/problems")
        @self.token_required
        def problems() -> Any:
            """Lists the catalog and the user's private problems."""
            return jsonify(self.problem_service.list_problems(request.user_id))

        @self.app.post("/api/problems")
        @self.token_required
        def create_problem() -> tuple[Any, int]:
            """Creates a private problem."""
            try:
                problem = self.problem_service.create_problem(request.user_id, json_object())
            except ValueError as e:
                return {"error": str(e)}, 400
            except LimitReached as e:
                return {"error": str(e)}, 409
            return self.problem_service.describe(problem), 201

        @self.app.get("/api/problems/<int:problem_id>")
        @self.token_required
        def problem(problem_id: int) -> Any:
            found = self.problem_service.get_visible(problem_id, request.user_id)
            return self.problem_service.describe(found) if found else problem_not_found()

        @self.app.put("/api/problems/<int:problem_id>")
        @self.token_required
        def update_problem(problem_id: int) -> Any:
            """Replaces a private problem."""
            try:
                updated = self.problem_service.update_problem(problem_id, request.user_id, json_object())
            except ValueError as e:
                return {"error": str(e)}, 400
            return self.problem_service.describe(updated) if updated else problem_not_found()

        @self.app.delete("/api/problems/<int:problem_id>")
        @self.token_required
        def delete_problem(problem_id: int) -> Any:
            """Deletes a private problem and everything the user saved for it."""
            if not self.problem_service.delete_problem(problem_id, request.user_id):
                return problem_not_found()
            return {"message": "Problem deleted successfully"}

        @self.app.get("/api/problems/<int:problem_id>/solutions")
        @self.token_required
        def solutions(problem_id: int) -> Any:
            if not self.problem_service.get_visible(problem_id, request.user_id):
                return problem_not_found()
            return self.problem_service.get_solutions(problem_id, request.user_id)

        @self.app.put("/api/problems/<int:problem_id>/solutions/<language>")
        @self.token_required
        def save_solution(problem_id: int, language: str) -> Any:
            data = json_object()
            code, solved = data.get("code"), data.get("solved")
            if language not in LANGUAGES:
                return {"error": "language must be one of " + ", ".join(LANGUAGES)}, 400
            if not is_valid_text(code, MAX_CODE):
                return {"error": f"code must be text of at most {MAX_CODE} characters"}, 400
            if solved is not None and not isinstance(solved, bool):
                return {"error": "solved must be true or false"}, 400
            if not self.problem_service.get_visible(problem_id, request.user_id):
                return problem_not_found()
            return {
                "updated_at": self.problem_service.save_solution(
                    problem_id, request.user_id, language, code, solved
                )
            }

        @self.app.get("/api/problems/<int:problem_id>/note")
        @self.token_required
        def note(problem_id: int) -> Any:
            if not self.problem_service.get_visible(problem_id, request.user_id):
                return problem_not_found()
            return self.problem_service.get_note(problem_id, request.user_id)

        @self.app.put("/api/problems/<int:problem_id>/note")
        @self.token_required
        def save_note(problem_id: int) -> Any:
            content = json_object().get("content")
            if not is_valid_text(content, MAX_NOTE):
                return {"error": f"content must be text of at most {MAX_NOTE} characters"}, 400
            if not self.problem_service.get_visible(problem_id, request.user_id):
                return problem_not_found()
            return {"updated_at": self.problem_service.save_note(problem_id, request.user_id, content)}
