from dotenv import load_dotenv
import os

from flask import Flask
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from argon2 import PasswordHasher
from openai import OpenAI
from services.ai_service import AiTutorService
from services.auth_service import AuthService
from services.conversation_service import ConversationService
from services.leetcode_service import LeetCodeService


try:
    from .cache import RedisCache
    from .models import DatabaseModel, db
    from .routes import Routes
except ImportError:
    from cache import RedisCache
    from models import DatabaseModel, db
    from routes import Routes


load_dotenv()
client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"), base_url="https://api.groq.com/openai/v1")

app = Flask(__name__)
app.debug = os.getenv("DEBUG", "").lower() == "true"
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL')
ph = PasswordHasher()
SECRET_KEY = os.getenv("SECRET_AUTHENTIFICATION_KEY")
app.config["SECRET_KEY"] = SECRET_KEY

database = DatabaseModel(app)
database.create_all(app)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
cache = RedisCache(url=REDIS_URL)
# Counts requests in Redis, or in memory while Redis is unreachable.
limiter = Limiter(
    get_remote_address,
    app=app,
    storage_uri=REDIS_URL,
    storage_options={"socket_connect_timeout": 1, "socket_timeout": 1},
    in_memory_fallback_enabled=True,
)
auth_service = AuthService(secret_key=SECRET_KEY, password_hasher=ph)
leetcode_service = LeetCodeService(cache=cache)
conversation_service = ConversationService(cache=cache)
ai_service = AiTutorService(
    client=client,
    conversation_service=conversation_service,
    model_name=os.getenv("AI_MODEL") or "openai/gpt-oss-20b",
)
CORS(
    app,
    origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")],
    supports_credentials=True,
    allow_headers=["Content-Type"],
    methods=["GET", "POST", "DELETE", "OPTIONS"],
)

Routes(app, auth_service, leetcode_service, conversation_service, ai_service, limiter)


if __name__ == "__main__":
    app.run(debug=app.debug)