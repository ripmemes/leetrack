# Leetrack (WIP)

A coding practice workbench with an AI tutor, built with Flask, React (Vite) and Tailwind CSS. You can browse the problem catalog, add your own problems, write solutions with linting and type checks, run them against tests, split them into notebook cells, keep notes, and ask a tutor that sees your work.

---

## Quick Setup

### 1. Backend
```bash
# Create and activate virtual environment
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# After creating .env (see below): create the tables and import the problem catalog
python3 src/backend/manage.py db upgrade
python3 src/backend/manage.py import-catalog

# Start backend server (runs on http://localhost:5000)
python3 src/backend/app.py
```

Run both `manage.py` commands again after an update. Back up the database first.

Create a `.env` file in the root directory:
```env
OPENAI_API_KEY=your_groq_or_openai_api_key
SECRET_AUTHENTIFICATION_KEY=your_jwt_secret
AI_MODEL=openai/gpt-oss-20b
DATABASE_URL=sqlite:///leetrack.sqlite3
FRONTEND_ORIGIN=http://localhost:3000
DEBUG=False
AI_DAILY_LIMIT_PER_USER=30
AI_DAILY_LIMIT_TOTAL=500
BEHIND_PROXY=False
```

| Setting | Meaning | Default |
|---|---|---|
| `OPENAI_API_KEY` | Groq API key, used by the AI tutor | none, required |
| `AI_MODEL` | Groq model for the AI tutor. It must be available to your API key; `GET https://api.groq.com/openai/v1/models` lists those that are. | `openai/gpt-oss-20b` |
| `SECRET_AUTHENTIFICATION_KEY` | Signs the login tokens | none, required |
| `DATABASE_URL` | SQLite database URL. A relative path starts in `instance/`. Databases from before the problem catalog do not work; use a new file. | none, required |
| `FRONTEND_ORIGIN` | The only origin allowed to call the API from a browser | `http://localhost:3000` |
| `DEBUG` | `True` turns on Flask's debugger and drops the `Secure` flag from the login cookie. Local development only. | `False` |
| `AI_DAILY_LIMIT_PER_USER` | Tutor questions per user in 24 hours | `30` |
| `AI_DAILY_LIMIT_TOTAL` | Tutor questions of all users together in 24 hours | `500` |
| `BEHIND_PROXY` | `True` takes the visitor's address from the `X-Forwarded-For` header of a reverse proxy. Only behind one, or the limits per address can be bypassed. | `False` |
| `BACKUP_TARGET` | Where [deploy/backup.py](deploy/backup.py) copies the database, as an `scp` target. Server only. | none |

### 2. Frontend
```bash
npm install
npm start  # Runs on http://localhost:3000
```

Open the app at `http://localhost:3000`, not `127.0.0.1`, or the login cookie is not sent.

`npm test` runs the frontend tests and `npm run build` writes the production files to `build/`. Use Node 22.22.2 or newer on the 22 line, or 24.15 or newer. The development server can briefly use about 1 GB of memory when the editor first opens.

```bash
# Backend tests
pip install pytest
python -m pytest src/backend

# After changing models.py: write a migration, check it, then run "db upgrade"
python src/backend/manage.py db migrate -m "describe the change"
```

---

## Deployment

[deploy/README.md](deploy/README.md) describes a small server with Caddy, Gunicorn and SQLite, with nightly backups.

---

## Key Features

- **Authentication**: Argon2 password hashing. The login token is a JWT, valid for one hour, stored in an `HttpOnly`, `SameSite=Strict` cookie.
- **Problem Catalog**: 20 problems, stored as JSON in `src/backend/catalog/`, with search and filters. You can add up to 100 private problems, visible only to you.
- **Editor**: Python, JavaScript and TypeScript with linting and type checks. They run in the browser and load when a language is opened. Solutions are saved automatically, one per problem and language.
- **Notebook**: Shows the same solution file as cells of code and Markdown, separated by `# %%` and `# %% [markdown]` (`// %%` in JavaScript and TypeScript). Jupyter tools and VS Code know this format. "Run to here" runs the file from the top to that cell, so there is no hidden state.
- **Test Runner**: Runs your code in the browser, never on the server, and stops it after 5 seconds. It runs in a sandbox without access to the page, the login cookie or the network. Passing all tests marks the problem as solved.
- **Notes**: Markdown notes per problem, saved automatically. Unsaved text, also code and the problem form, is kept in the browser until the server has it, so an expired login loses nothing.
- **AI Tutor**: Sits next to your code, with separate chats per problem. Each question goes with the problem, your code, the failing tests of that code and the findings of the checks. *Nudge*, *Approach*, *Pseudocode* and *Review my solution* each stay at their level, or you ask your own question. The tutor is told not to write code, and replies containing code blocks are withheld.
- **Light and Dark Theme**: Follows the system until you choose one. The design rules are in [STYLE.md](STYLE.md).
- **Rate Limiting**: Flask-Limiter limits registration, login and tutor questions, including a daily number per user and in total. It counts in memory, so limits reset on restart and apply per server process.

---

## Third Parties

- 15 catalog problems are adapted from [Exercism's problem-specifications](https://github.com/exercism/problem-specifications), under the [MIT License](src/backend/catalog/LICENSE-exercism.txt). Each problem names its source.
- The editor is [Monaco](https://github.com/microsoft/monaco-editor), which includes TypeScript's checks. Python is checked by [Ruff](https://github.com/astral-sh/ruff) and [basedpyright](https://github.com/DetachHead/basedpyright), JavaScript and TypeScript are linted by [Biome](https://github.com/biomejs/biome). [Pyodide](https://github.com/pyodide/pyodide) (MPL 2.0) runs Python, and [Sucrase](https://github.com/alangpierce/sucrase) removes the types from TypeScript before it runs. All are served by the app itself.
- Tutor questions are sent to [Groq](https://groq.com/), together with the problem, your code, failing tests, found problems and recent messages of the same chat. Long texts are shortened: code to 10,000 characters, earlier messages to the last 10 and 8,000 characters.

---

## API Summary

Routes marked *(login)* need the cookie set by `POST /api/login`. Browser requests must include credentials.

### Authentication
- `POST /api/register` — Register a new user (JSON: `username`, `e-mail`, `password`). Passwords need 8 characters, usernames cannot contain `@`. 5 per hour per IP.
- `POST /api/login` — Log in and set the cookie (JSON: `username/e-mail`, `password`). 5 per minute per IP.
- `POST /api/logout` — Clear the cookie
- `GET /api/userId` — Current user ID *(login)*

### Problems
All need a login. Problems of other users answer 404, like missing ones.
- `GET /api/problems` — Catalog and your private problems, with status `new`, `started` or `solved`
- `GET /api/problems/<id>` — One problem with starter code and tests
- `POST /api/problems`, `PUT /api/problems/<id>` — Create or replace a private problem (JSON: `title`, `link`, `summary`, `signature`, `tests`)
- `DELETE /api/problems/<id>` — Delete a private problem with its solutions, note and conversations
- `GET /api/problems/<id>/solutions` — Your solutions by language
- `PUT /api/problems/<id>/solutions/<language>` — Save a solution in `python`, `javascript` or `typescript` (JSON: `code`, optional `solved`)
- `GET`, `PUT /api/problems/<id>/note` — Read or save your note (JSON: `content`)

A signature and its tests look like this. Types are `int`, `float`, `str`, `bool`, `list[T]`, `dict[str, T]` and `T | None`; names are written in snake_case.
```json
{
  "signature": {"name": "add", "params": [{"name": "a", "type": "int"}, {"name": "b", "type": "int"}], "returns": "int"},
  "tests": [{"args": [1, 2], "expected": 3}]
}
```

### AI Assistant
- `POST /api/ai?convoId=<id>` — Ask the tutor (JSON: `message`, or `hint` as `nudge`, `approach`, `pseudocode` or `review`; optional `problem_id`, which a hint needs, and `language`, `code`, `failures`, `diagnostics`, the last two as lists of texts). Without `convoId`, or with that of another problem, a new conversation starts; the reply returns its `conversation_id`. 10 per minute per user, and the daily limits above. *(login)*
- `GET /api/conversations?problem_id=<id>` — List your conversations, without `problem_id` all of them *(login)*
- `GET /api/messages?conversation_id=<id>` — Conversation history *(login)*
- `DELETE /api/deleteconvo?conversation_id=<id>` — Delete a conversation *(login)*

Errors are returned as a JSON `error`. Too many requests get status 429, and requests over 512 KB get 413.
