# Leetrack audit

Audited on 2026-12-22, against `main` at `f65959a` (now `3cd1dfc` after the history rewrite) plus the untracked `leetrack-extension/` folder. This document describes the project as it exists. It is not legal advice.

> **Outdated:** this describes an older state. Among other things, the dashboard, cookie mode, open AI endpoints, LeetCode calls, Redis and Create React App are gone. See [the workbench plan](../plans/plan_workbench_23_12_2026/plan_23_12_2026.md).

## 1. Summary

Leetrack is a working local prototype: a Flask API and a React app that show LeetCode data, link a LeetCode username, and offer an AI tutor chat.

- **It is not ready to be deployed.** The conversation and AI endpoints have no authentication. Secrets and user records that were in the git history have since been removed (section 3).
- **Recommendations do not work as designed.** The problem catalog lacks the fields the ranking needs.
- **There is no LeetCode OAuth.** The optional "private mode" uses the user's LeetCode session cookie, and requests no profile fields beyond those of public mode.
- **All LeetCode data comes from an undocumented endpoint,** and LeetCode's terms forbid scraping.

## 2. What exists

| Area | Implementation |
|---|---|
| Backend | Flask 3.1, SQLAlchemy, SQLite; entry point `src/backend/app.py` |
| Frontend | React 19, Create React App (`react-scripts` 5), Tailwind 3 |
| Cache | Redis 7 through Docker Compose; the cache wrapper turns itself off if Redis is unreachable |
| AI | OpenAI client pointed at Groq, model `groq/compound-mini` |
| Browser extension | Manifest V3, untracked; copies the `LEETCODE_SESSION` cookie to the clipboard |
| Tests | One backend file, covering the cache; one default frontend test |
| CI, migrations, license | None |

### Features

| Feature | State |
|---|---|
| Register and login | Works in code: Argon2 hashes, HS256 JWT valid for one hour |
| Daily challenge, contests | Implemented, cached for 10 minutes |
| Problem list | Implemented, but skips problems (section 4) |
| Dashboard | Profile, difficulty split, topics and activity heatmap for a linked username |
| Recommendations | Implemented, but output is not meaningful (section 4) |
| AI tutor | Implemented, with conversation bugs (section 4) and no access control |
| Submissions list | `SubmissionLst.js` is git-ignored and calls `/api/submissions`, which does not exist |

### Data stored

The database holds usernames, emails, password hashes, the linked LeetCode username, and AI conversations. Fetched LeetCode profiles and problem lists are kept only in Redis, for 5 minutes to 24 hours. Chat messages are sent to Groq.

## 3. Security

| Severity | Finding | Location |
|---|---|---|
| Resolved | A `.env` file with the signing secret, and SQLite files with test user records, had been committed. On 2026-12-22 the secret was rotated and the history of both branches was rewritten and force-pushed without them. GitHub may still serve old commits to anyone who has their hash. | Git history |
| High | Listing, reading and deleting conversations, and calling the AI, require no token. The server trusts the `user_id` sent by the client, so anyone can act on another user's conversations or consume the AI quota. | `src/backend/routes.py:102-179` |
| High | `debug=True` is hard-coded. The Werkzeug debugger can allow code execution if the server is reachable by others. | `src/backend/app.py:59` |
| High | Private mode sends a full LeetCode session credential through the clipboard, a form field, and the Leetrack backend. | `leetrack-extension/popup.js`, `src/backend/dashboard_routes.py:158-203` |
| Medium | CORS accepts every origin. | `src/backend/app.py:32,45-50` |
| Medium | The JWT is stored in `localStorage`, so any script injection can read it. The README acknowledges this. | `src/frontend/components/Form.js` |
| Medium | There is no rate limiting on login, AI, or LeetCode-backed routes. | Backend |
| Medium | Redis is published on port 6379 without a password. | `docker-compose.yml` |
| Low | Login reports "User not found" and "Invalid password" separately, which reveals existing accounts. | `src/backend/services/auth_service.py` |
| Low | Usernames and emails have no database uniqueness constraint; the check is only in application code. | `src/backend/models.py` |

## 4. Functional defects

1. **Recommendations are effectively catalog order.** The catalog query omits `titleSlug`, `topicTags` and `acRate`, which the ranking uses. In a run with mocked LeetCode data, both modes returned the same problems with empty links, 0% acceptance and a generic explanation. A solved problem was not excluded, and a new user received no recommendations.
2. **The catalog stops at 500 problems.** Paging relies on a `total` field that the query does not request, and ignores `hasMore`. Reproduced with mocked data.
3. **The problem list skips half its entries.** The page size is 15 but the offset advances by 30 (`ProblemLst.js:91,102`).
4. **AI conversations are split up.** The client starts at conversation 1 and ignores the ID the server returns. If that ID does not belong to the user, each message starts a new conversation.
5. **AI chat breaks after a page refresh.** `userId` is set only at login and is not restored, so the server rejects the request.
6. **Username linking is not verified.** Any string is accepted, ownership is not checked, and the client reports success even when the server returns an error.
7. **Unlinking leaves cached data.** The private profile remains until its 5-minute expiry.
8. **Schema changes are not applied.** `create_all()` does not alter existing tables, so a database created before `leetcode_handle` was added will fail on user queries. Three local database files exist, two of them without that column.

## 5. Tests

- **Backend:** 11 passed, 2 failed, 10 skipped. The failures are caused by tests that pass several keys to `RedisCache.delete()`, which accepts one.
- **Frontend:** the suite did not run in this checkout because `react-router-dom` could not be resolved. Its only test is also the Create React App default and looks for "learn react", which the app does not contain.
- **Untested:** authentication, authorization, routes, recommendations and the LeetCode clients.
- `pytest` is not listed in `requirements.txt`.

## 6. README accuracy

- It tells the reader to run `cd frontend`, but `package.json` is in the repository root and there is no top-level `frontend` folder.
- It suggests placing `.env` in `backend/`; the backend is in `src/backend/`, and the current file is in the root.
- It does not mention the dashboard, its endpoints, recommendations, Redis, `REDIS_URL`, private mode, or the extension.
- It says some routes need a token, but not that the conversation and AI routes lack one.

## 7. LeetCode access and OAuth capacity

**Current access.** The backend calls `https://leetcode.com/graphql` directly. Public mode needs only a username. Private mode adds the user's `LEETCODE_SESSION` cookie, but its profile query requests the same fields. Recent submissions and the calendar are fetched without the cookie.

**OAuth.** The repository has no OAuth code. No official LeetCode OAuth provider or public developer API was found during this audit, so a "Sign in with LeetCode" flow has nothing to connect to. The cookie flow is not OAuth: it has no scopes, no consent screen and no per-app revocation.

**Terms.** [LeetCode's terms](https://leetcode.com/terms/), last modified 04/05/2024 when read, contain these relevant points:

- "Crawling", "scraping" and "spidering" any part of the service are "strictly forbidden".
- Processes that operate while the user is not logged in are not allowed.
- Users agree not to let a third party use their account.
- Questions and solutions are claimed as LeetCode's property.

Private mode conflicts most directly with the account clause. Public mode carries less risk to users, but remains automated access without documented permission. `robots.txt` does not list `/graphql` as disallowed; that does not override the terms.

**Licensing.** The repository has no license file, so others have no explicit permission to reuse the code.
