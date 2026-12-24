# Leetrack

A practice workbench for coding problems: an editor with real linting and type checks, a test runner, notes, and an AI tutor that sees your work and gives hints instead of solutions. For Python, JavaScript and TypeScript.

![The workbench: problem, editor, test results and tutor side by side](docs/workbench.png)

## Features

- **Problems:** a catalog of 20, with search and filters. You can add up to 100 private ones, visible only to you.
- **Editor:** linting and type checks while you type. Work is saved automatically, and a copy stays in the browser until the server has it.
- **Tests:** solutions run in a sandbox in your browser, never on the server. They have no access to the page, the login or the network, and stop after 5 seconds.
- **Notebook:** the same file as cells of code and Markdown, in the `# %%` format that Jupyter tools and VS Code know. "Run to here" always starts at the top, so there is no hidden state.
- **Notes:** in Markdown, one per problem.
- **Tutor:** *Nudge*, *Approach*, *Pseudocode* and *Review my solution*, or your own question. It is told not to write code, and replies with code blocks are withheld. The language model sometimes says more than the chosen hint should.
- **Light and dark theme.**

**Not there yet:** e-mail verification, password reset, account deletion and a privacy notice.

## How it works

The browser does the heavy work; the server only stores data and calls the tutor's language model.

| Part | Built with |
|---|---|
| Frontend | React, Vite, Tailwind CSS. The design rules are in [STYLE.md](STYLE.md). |
| Checks | Monaco with TypeScript, basedpyright, Ruff, Biome |
| Running code | Pyodide for Python, a web worker for JavaScript and TypeScript |
| Backend | Flask, SQLite, one process |
| Tutor | A model on [Groq](https://groq.com/) |

Passwords are hashed with Argon2. The login is a token valid for one hour, in a cookie that scripts cannot read. Registration, login and tutor questions are rate-limited; the counts are kept in memory and reset on restart.

## Quick start

You need Python 3.12 or newer, Node 22.22.2 or newer on the 22 line, or 24.15 or newer, and a Groq API key for the tutor.

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
npm install

cp .env.template .env              # then fill in the two keys, see below
python -c "import secrets; print(secrets.token_hex(32))"   # a value for SECRET_AUTHENTIFICATION_KEY

python src/backend/manage.py db upgrade
python src/backend/manage.py import-catalog
```

For local development, also set `DEBUG=True`. Then start both parts, each in its own terminal:

```bash
python src/backend/app.py          # the API, on port 5000
npm start                          # the app, on http://localhost:3000
```

Open `http://localhost:3000`, not `127.0.0.1`, or the login cookie is not sent. The development server can briefly use about 1 GB of memory when the editor first opens.

After an update, back up the database and run both `manage.py` commands again.

## Settings

These go into `.env`.

| Setting | Meaning | Default |
|---|---|---|
| `OPENAI_API_KEY` | Groq API key, used by the AI tutor | none, required |
| `AI_MODEL` | Groq model for the AI tutor. It must be available to your API key; `GET https://api.groq.com/openai/v1/models` lists those that are. | `openai/gpt-oss-20b` |
| `SECRET_AUTHENTIFICATION_KEY` | Signs the login tokens. At least 32 characters, or the server does not start. | none, required |
| `DATABASE_URL` | SQLite database URL. A relative path starts in `instance/`. Databases from before the problem catalog do not work; use a new file. | none, required |
| `FRONTEND_ORIGIN` | The only origin allowed to call the API from a browser | `http://localhost:3000` |
| `DEBUG` | `True` turns on Flask's debugger and drops the `Secure` flag from the login cookie. Local development only. | `False` |
| `AI_DAILY_LIMIT_PER_USER` | Tutor questions per user in 24 hours | `30` |
| `AI_DAILY_LIMIT_TOTAL` | Tutor questions of all users together in 24 hours | `500` |
| `BEHIND_PROXY` | `True` takes the visitor's address from the `X-Forwarded-For` header of a reverse proxy. Only behind one, or the limits per address can be bypassed. | `False` |
| `BACKUP_TARGET` | Where [deploy/backup.py](deploy/backup.py) copies the database, as an `scp` target. Server only. | none |

## Development

```bash
pip install pytest
python -m pytest src/backend       # backend tests
npm test                           # frontend tests
npm run build                      # production files in build/

# After changing models.py: write a migration, check it, then run "db upgrade"
python src/backend/manage.py db migrate -m "describe the change"
```

## Deployment

[deploy/README.md](deploy/README.md) describes a small server with Caddy, Gunicorn and SQLite, with nightly backups. It is meant for servers with 1 GB of memory.

## Privacy and third parties

- Tutor questions are sent to [Groq](https://groq.com/), together with the problem, your code, failing tests, found problems and recent messages of the same chat. Long texts are shortened: code to 10,000 characters, earlier messages to the last 10 and 8,000 characters.
- 15 catalog problems are adapted from [Exercism's problem-specifications](https://github.com/exercism/problem-specifications), under the [MIT License](src/backend/catalog/LICENSE-exercism.txt). Each problem names its source.
- The editor is [Monaco](https://github.com/microsoft/monaco-editor), which includes TypeScript's checks. Python is checked by [Ruff](https://github.com/astral-sh/ruff) and [basedpyright](https://github.com/DetachHead/basedpyright), JavaScript and TypeScript are linted by [Biome](https://github.com/biomejs/biome). [Pyodide](https://github.com/pyodide/pyodide) (MPL 2.0) runs Python, and [Sucrase](https://github.com/alangpierce/sucrase) removes the types from TypeScript before it runs. All are served by the app itself.

## API

<details>
<summary>Routes and formats</summary>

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

Errors are returned as a JSON `error`. Too many requests get status 429, requests over 512 KB get 413, and tutor questions get 503 while Groq's own rate limit is reached.

</details>

## License

[MIT](LICENSE). The catalog problems from Exercism have [their own MIT license](src/backend/catalog/LICENSE-exercism.txt).
