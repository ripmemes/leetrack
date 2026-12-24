from dotenv import load_dotenv
import os
from pathlib import Path

from flask import Flask
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from argon2 import PasswordHasher
from openai import OpenAI
from werkzeug.middleware.proxy_fix import ProxyFix
from services.ai_service import AiTutorService
from services.auth_service import AuthService
from services.conversation_service import ConversationService
from services.problem_service import ProblemService


try:
    from .models import db
    from .routes import Routes
except ImportError:
    from models import db
    from routes import Routes


load_dotenv()
# The defaults wait 10 minutes and try again, after a rate limit only once Groq's waiting time is over.
# A few such calls would block every server thread.
client = OpenAI(
    api_key=os.getenv("OPENAI_API_KEY"), base_url="https://api.groq.com/openai/v1", timeout=60, max_retries=0
)

BACKEND = Path(__file__).resolve().parent
# Relative SQLite paths start in this folder. Without a fixed one, Flask picks another folder
# when the app is imported (manage.py, tests) than when app.py is started directly.
app = Flask(__name__, instance_path=str(BACKEND.parents[1] / "instance"))
app.debug = os.getenv("DEBUG", "").lower() == "true"
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL')
ph = PasswordHasher()
SECRET_KEY = os.getenv("SECRET_AUTHENTIFICATION_KEY") or ""
# With an empty key or the placeholder of .env.template, anyone could sign a login for any user.
if len(SECRET_KEY) < 32:
    raise RuntimeError("SECRET_AUTHENTIFICATION_KEY needs at least 32 characters, see README.md")
app.config["SECRET_KEY"] = SECRET_KEY
app.config["MAX_CONTENT_LENGTH"] = 512 * 1024  # bytes per request
app.config["AI_DAILY_LIMIT_PER_USER"] = int(os.getenv("AI_DAILY_LIMIT_PER_USER") or 30)
app.config["AI_DAILY_LIMIT_TOTAL"] = int(os.getenv("AI_DAILY_LIMIT_TOTAL") or 500)
# Behind a reverse proxy every request comes from the proxy, which names the client in X-Forwarded-For.
# Without a proxy, anyone could send that header and get around the limits per IP address.
if os.getenv("BEHIND_PROXY", "").lower() == "true":
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1)

db.init_app(app)
Migrate(app, db, directory=str(BACKEND / "migrations"))

# Counts requests in memory, which is correct while there is one server process.
limiter = Limiter(get_remote_address, app=app, storage_uri="memory://")
auth_service = AuthService(secret_key=SECRET_KEY, password_hasher=ph)
conversation_service = ConversationService()
problem_service = ProblemService()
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
    methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
)

Routes(app, auth_service, conversation_service, ai_service, problem_service, limiter)


if __name__ == "__main__":
    app.run(debug=app.debug)
