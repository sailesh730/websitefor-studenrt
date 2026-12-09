# FastAPI backend

See the project [README](../README.md) for full local setup, Supabase PostgreSQL and Storage configuration, architecture, environment variables, API routes, and deployment instructions.

Run from the repository root after setting up `.env`, a Supabase project with pgvector, and `backend/requirements.txt`:

```powershell
python -m alembic -c backend\alembic.ini upgrade head
python -m uvicorn app.main:app --app-dir backend --reload
```

OpenAPI documentation: `http://localhost:8000/docs`. Backend tests: `python -m pytest backend\tests`.
