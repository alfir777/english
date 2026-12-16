# Repository Guidelines

## Project Structure & Module Organization

`backend/app` contains feature packages: `auth`, `families`, `learning`, `teaching`, and `reports`. Keep each feature's API, schemas, use cases, pure services, repositories, and dependencies in its package; put ORM models in the package that owns each table. Put only shared types, rules, database setup, and validated settings in `core`; `main.py` assembles `/api/v1`, and `backend/migrations` holds Alembic revisions. The React frontend follows Feature-Sliced Design under `frontend/src`: `app`, `pages`, `widgets`, `features`, `entities`, and `shared`. Import another frontend slice through its `index.ts`. Tests live in `tests`; launch guidance lives in `docs`.

## Build, Test, and Development Commands

Use Python 3.12+, Node.js 24+, and `uv` for Python dependencies (`[tool.uv] package = false`). Run `uv sync --extra test`, then `uv run alembic upgrade head` and `PYTHONPATH=backend uv run python -m app.cli seed` to prepare the local database. Start the API with `PYTHONPATH=backend uv run uvicorn app.main:app --reload`. In another terminal, run `cd frontend && npm install && npm run dev`; Vite serves port 5173 and proxies `/api` to port 8000. Run `cd frontend && npm run build` for the TypeScript check and production bundle. See `README.md` for teacher creation and Compose deployment.

## Coding Style & Naming Conventions

Use four spaces in Python and two spaces in TypeScript/TSX. Use `snake_case` for Python modules and functions, `PascalCase` for React components and types, and `camelCase` for TypeScript functions and hooks (`useLessonSave`). Keep `use_cases.py` free of FastAPI and SQLAlchemy imports; keep persistence in `repositories.py`. Add new HTTP endpoints under `/api/v1`. Run `uv run ruff check backend tests` and `cd frontend && npm run lint` before submitting changes.

## Testing Guidelines

Run `uv run pytest` for backend tests and `cd frontend && npm run build` for frontend checks. Name Python tests `test_*.py` and test functions `test_*`. Add focused tests for changed use cases or API behavior; `tests/test_application.py` exercises services directly, while `tests/test_flows.py` checks HTTP flows. CI also runs Alembic against SQLite. There is no stated coverage threshold.

## Commit & Pull Request Guidelines

Recent history includes `feat: build English learning MVP with FastAPI and React`; use a short, imperative English subject, preferably `type: summary`. In pull requests, describe the behavior changed, list verification commands and results, link a relevant Trello card or issue when available, and include screenshots for UI changes. Mention migrations or configuration changes explicitly.

## Security & Configuration

Start from `.env.example`; never commit `.env`, database files, dumps, or secrets. Production requires PostgreSQL and a `SESSION_SECRET` of at least 32 characters. Keep registration closed until lessons, access controls, password recovery, and deployment readiness have been verified.
