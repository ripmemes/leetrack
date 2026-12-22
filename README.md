# Leetrack (WIP)

A LeetCode companion with an AI tutor, built with Flask, React, and Tailwind CSS. It shows the daily challenge, upcoming contests and a filterable problem list.

---

## Quick Setup

### 1. Backend
```bash
# Create and activate virtual environment
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Start Redis (optional: used for caching and rate limit counters)
docker-compose up -d

# Start backend server (runs on http://localhost:5000)
python3 src/backend/app.py
```

Create a `.env` file in the root directory:
```env
OPENAI_API_KEY=your_groq_or_openai_api_key
SECRET_AUTHENTIFICATION_KEY=your_jwt_secret
AI_MODEL=openai/gpt-oss-20b
DATABASE_URL=sqlite:///Users.sqlite3
REDIS_URL=redis://localhost:6379/0
FRONTEND_ORIGIN=http://localhost:3000
DEBUG=False
```

| Setting | Meaning | Default |
|---|---|---|
| `OPENAI_API_KEY` | Groq API key, used by the AI tutor | none, required |
| `AI_MODEL` | Groq model for the AI tutor. It must be available to your API key; `GET https://api.groq.com/openai/v1/models` lists those that are. | `openai/gpt-oss-20b` |
| `SECRET_AUTHENTIFICATION_KEY` | Signs the login tokens | none, required |
| `DATABASE_URL` | SQLAlchemy database URL | none, required |
| `REDIS_URL` | Cache and rate limit storage | `redis://localhost:6379/0` |
| `FRONTEND_ORIGIN` | The only origin allowed to call the API from a browser | `http://localhost:3000` |
| `DEBUG` | `True` turns on Flask's debugger and drops the `Secure` flag from the login cookie. Local development only. | `False` |

### 2. Frontend
```bash
npm install
npm start  # Runs on http://localhost:3000
```

Open the app at `http://localhost:3000`, not `127.0.0.1`, or the login cookie is not sent.

---

## Key Features

- **Authentication**: Argon2 password hashing. The login token is a JWT, valid for one hour, stored in an `HttpOnly`, `SameSite=Strict` cookie.
- **LeetCode Data**: Daily challenge, upcoming contests and problem list.
- **AI Algorithm Tutor**: Chat that gives hints and explanations. Replies containing code blocks are withheld.
- **Caching**: Redis caching for LeetCode results and conversation history.
- **Rate Limiting**: Flask-Limiter, counting in memory while Redis is unreachable.

---

## LeetCode and Third Parties

- LeetCode data comes from `https://leetcode.com/graphql`, an undocumented endpoint. [LeetCode's terms](https://leetcode.com/terms/) forbid crawling and scraping, so this use conflicts with them.
- Chat messages are sent to [Groq](https://groq.com/), together with the earlier messages of the same conversation.

---

## API Summary

Routes marked *(login)* need the cookie set by `POST /login`. Browser requests must include credentials.

### Authentication
- `POST /register` — Register a new user (JSON: `username`, `e-mail`, `password`). 5 per hour per IP.
- `POST /login` — Log in and set the cookie (JSON: `username/e-mail`, `password`). 5 per minute per IP.
- `POST /logout` — Clear the cookie
- `GET /userId` — Current user ID *(login)*

### LeetCode Data
Each route allows 30 requests per minute per IP.
- `GET /api/daily` — Daily challenge
- `GET /api/contest` — Upcoming contests
- `GET /api/problems` — Problem list (`skip`, `limit` up to 50, `difficulties`, `languages`, `topics`)

### AI Assistant
- `POST /api/ai?convoId=<id>` — Send a message (JSON: `message`, `problem_id`). Without `convoId`, a new conversation starts; the reply returns its `conversation_id`. 10 per minute per user. *(login)*
- `GET /api/conversations` — List your conversations *(login)*
- `GET /api/messages?conversation_id=<id>` — Conversation history *(login)*
- `DELETE /api/deleteconvo?conversation_id=<id>` — Delete a conversation *(login)*

A request over a limit gets status 429 and a JSON `error`.
