# Leetrack (WIP)

A coding practice workbench with an AI tutor, built with Flask, React (Vite) and Tailwind CSS. The pages exist with sample problems; the problem catalog, editor and notes are still being built.

---

## Quick Setup

### 1. Backend
```bash
# Create and activate virtual environment
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Start backend server (runs on http://localhost:5000)
python3 src/backend/app.py
```

Create a `.env` file in the root directory:
```env
OPENAI_API_KEY=your_groq_or_openai_api_key
SECRET_AUTHENTIFICATION_KEY=your_jwt_secret
AI_MODEL=openai/gpt-oss-20b
DATABASE_URL=sqlite:///Users.sqlite3
FRONTEND_ORIGIN=http://localhost:3000
DEBUG=False
```

| Setting | Meaning | Default |
|---|---|---|
| `OPENAI_API_KEY` | Groq API key, used by the AI tutor | none, required |
| `AI_MODEL` | Groq model for the AI tutor. It must be available to your API key; `GET https://api.groq.com/openai/v1/models` lists those that are. | `openai/gpt-oss-20b` |
| `SECRET_AUTHENTIFICATION_KEY` | Signs the login tokens | none, required |
| `DATABASE_URL` | SQLAlchemy database URL | none, required |
| `FRONTEND_ORIGIN` | The only origin allowed to call the API from a browser | `http://localhost:3000` |
| `DEBUG` | `True` turns on Flask's debugger and drops the `Secure` flag from the login cookie. Local development only. | `False` |

### 2. Frontend
```bash
npm install
npm start  # Runs on http://localhost:3000
```

Open the app at `http://localhost:3000`, not `127.0.0.1`, or the login cookie is not sent.

`npm test` runs the frontend tests and `npm run build` writes the production files to `build/`. Use Node 22.22.2 or newer on the 22 line, or 24.15 or newer.

```bash
# Backend tests
pip install pytest
python -m pytest src/backend
```

---

## Key Features

- **Authentication**: Argon2 password hashing. The login token is a JWT, valid for one hour, stored in an `HttpOnly`, `SameSite=Strict` cookie.
- **AI Algorithm Tutor**: Chat that gives hints and explanations. Replies containing code blocks are withheld.
- **Light and Dark Theme**: Follows the system until you choose one. The design rules are in [STYLE.md](STYLE.md).
- **Rate Limiting**: Flask-Limiter, counting in memory, so limits reset on restart and apply per server process.

---

## Third Parties

- Chat messages are sent to [Groq](https://groq.com/), together with the earlier messages of the same conversation.

---

## API Summary

Routes marked *(login)* need the cookie set by `POST /api/login`. Browser requests must include credentials.

### Authentication
- `POST /api/register` — Register a new user (JSON: `username`, `e-mail`, `password`). 5 per hour per IP.
- `POST /api/login` — Log in and set the cookie (JSON: `username/e-mail`, `password`). 5 per minute per IP.
- `POST /api/logout` — Clear the cookie
- `GET /api/userId` — Current user ID *(login)*

### AI Assistant
- `POST /api/ai?convoId=<id>` — Send a message (JSON: `message`, `problem_id`). Without `convoId`, a new conversation starts; the reply returns its `conversation_id`. 10 per minute per user. *(login)*
- `GET /api/conversations` — List your conversations *(login)*
- `GET /api/messages?conversation_id=<id>` — Conversation history *(login)*
- `DELETE /api/deleteconvo?conversation_id=<id>` — Delete a conversation *(login)*

A request over a limit gets status 429 and a JSON `error`.
