from functools import wraps
from typing import Any, Callable
from flask import Flask, Response, jsonify, request
from flask_limiter import Limiter, RateLimitExceeded
import jwt

from services.ai_service import AiTutorService
from services.auth_service import TOKEN_LIFETIME, AuthService
from services.conversation_service import ConversationService
from services.leetcode_service import LeetCodeService

AUTH_COOKIE = "access_token"
LEETCODE_LIMIT = "30 per minute"
MAX_PROBLEMS_PER_PAGE = 50


def json_object() -> dict[str, Any]:
    """Returns the JSON request body, or an empty dict if it is not an object."""
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def is_text(*values: Any) -> bool:
    """Tells whether all values are non-empty strings."""
    return all(isinstance(value, str) and value for value in values)


class Routes:
    """Registers application HTTP endpoints with injected domain services."""

    def __init__(
        self,
        app: Flask,
        auth_service: AuthService,
        leetcode_service: LeetCodeService,
        conversation_service: ConversationService,
        ai_service: AiTutorService,
        limiter: Limiter,
    ) -> None:
        """Injects domain services and registers routes."""
        self.app = app
        self.auth_service = auth_service
        self.leetcode_service = leetcode_service
        self.conversation_service = conversation_service
        self.ai_service = ai_service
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
        def rate_limited(_: RateLimitExceeded) -> tuple[dict[str, str], int]:
            return {"error": "Too many requests. Please try again later."}, 429

        @self.app.route("/register", methods=["POST"])
        @self.limiter.limit("5 per hour")
        def register() -> tuple[dict[str, str], int]:
            data = json_object()
            username = data.get("username")
            email = data.get("e-mail")
            password = data.get("password")

            if not is_text(username, email, password):
                return {"error": "All fields are required"}, 400

            try:
                self.auth_service.register_user(username, email, password)
                return {"message": "User registered successfully"}, 201
            except ValueError as e:
                return {"error": str(e)}, 400

        @self.app.route("/login", methods=["POST"])
        @self.limiter.limit("5 per minute")
        def login() -> tuple[Any, int]:
            """Verifies credentials and sets the token as an HttpOnly cookie."""
            data = json_object()
            identifier = data.get("username/e-mail")
            password = data.get("password")

            if not is_text(identifier, password):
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

        @self.app.route("/logout", methods=["POST"])
        def logout() -> Response:
            """Clears the token cookie. Works without a valid token."""
            response = jsonify({"message": "Logged out"})
            response.delete_cookie(
                AUTH_COOKIE, httponly=True, samesite="Strict", secure=not self.app.debug
            )
            return response

        @self.app.route("/")
        @self.token_required
        def root() -> Any:
            """Validates authentication token on app load."""
            return jsonify({"message": f"Hello user {request.user_id}, welcome!"})
        @self.app.route("/userId")
        @self.token_required
        def user_id() -> Any:
            """Returns the authenticated user ID."""
            return jsonify({"userId": request.user_id})
        @self.app.route("/api/contest")
        @self.limiter.limit(LEETCODE_LIMIT)
        def contest() -> Any:
            """Fetches upcoming LeetCode contests."""
            try:
                data = self.leetcode_service.get_upcoming_contests()
                return jsonify(data)
            except RuntimeError:
                return jsonify({"error": "Fetching contests failed"}), 404
        @self.app.route("/api/conversations")
        @self.token_required
        def conversations() -> tuple[Any, int]:
            """Fetches the authenticated user's conversations."""
            data = self.conversation_service.get_user_conversations(request.user_id)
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

        @self.app.route("/api/daily")
        @self.limiter.limit(LEETCODE_LIMIT)
        def daily() -> Any:
            try:
                data = self.leetcode_service.get_daily_challenge()
                return jsonify(data)
            except RuntimeError:
                return jsonify({"error": "Fetching daily challenge failed"}), 404

        @self.app.route("/api/problems")
        @self.limiter.limit(LEETCODE_LIMIT)
        def problems() -> Any:
            skip = request.args.get("skip", default=0, type=int)
            limit = request.args.get("limit", default=15, type=int)
            difficulties = request.args.getlist("difficulties", type=str)
            languages = request.args.getlist("languages", type=str)
            topics = request.args.getlist("topics", type=str)

            if skip < 0 or limit < 1:
                return jsonify({"error": "skip must be 0 or more and limit 1 or more"}), 400
            limit = min(limit, MAX_PROBLEMS_PER_PAGE)

            try:
                data = self.leetcode_service.get_problems(
                    skip=skip,
                    limit=limit,
                    difficulties=difficulties,
                    languages=languages,
                    topics=topics,
                )
                return jsonify(data)
            except Exception:
                return jsonify({"error": "Fetching problems failed"}), 404

        @self.app.route("/api/ai", methods=["POST"])
        @self.token_required
        @self.limiter.limit("10 per minute", key_func=lambda: f"user:{request.user_id}")
        def ai() -> tuple[Any, int]:
            data = json_object()
            problem_id = data.get("problem_id")
            message = data.get("message")
            convo_id = request.args.get("convoId", type=int)

            if not is_text(message):
                return jsonify({"error": "message is required"}), 400

            reply, convo_id = self.ai_service.chat(
                user_id=request.user_id,
                message_text=message,
                problem_id=problem_id,
                conversation_id=convo_id,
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
