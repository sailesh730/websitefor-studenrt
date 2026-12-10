# StudyMind AI

StudyMind AI is a TanStack Start/React learning workspace connected to a FastAPI service. The existing Lovable-designed frontend is retained; the service adds private document processing, grounded study tools, accounts, and progress tracking.

## What is implemented

- Email/password registration and login, Argon2 password hashes, short-lived JWT access tokens, rotating refresh tokens, and authenticated profile routes.
- Private PDF, DOCX, and UTF-8 TXT uploads with a 20 MB limit, validation, extraction, page-aware PDF chunks, local embeddings, and background processing status.
- Document-grounded chat with private vector retrieval, saved conversation messages, and document/page citations. If relevant text is not retrieved, the API reports that it could not find an answer in the document.
- Short, detailed, exam-oriented, key-concept, and definition summaries.
- MCQ and true/false quizzes with difficulty selection, explanations, saved attempts, and server-side scoring.
- Generated flashcards with review tracking.
- Study task create/update/complete/delete, account settings, dashboard metrics, and analytics.
- Explicitly labelled frontend demo data. Demo interactions do not make AI calls or claim to save user content.

AI generation and embeddings require the server-side configuration described below. An unconfigured AI integration reports an error; it never returns a pretend generated response.

## Architecture

```text
Browser (TanStack Start / React / TypeScript)
  └── src/lib/study-api.ts (central API client, bearer auth, refresh)
        └── FastAPI /api/v1
              ├── auth, documents, study tools, planner routers
              ├── SQLAlchemy models, user-scoped RLS, and Alembic migrations
              ├── private Supabase Storage bucket
              ├── PyMuPDF / python-docx text extraction
              ├── LangChain + local Sentence Transformers embeddings
              └── Lovable AI Gateway (server-side chat completions)
                    └── Supabase PostgreSQL + pgvector
```

Documents are stored in the private `studymind-documents` Supabase Storage bucket (configurable with `SUPABASE_STORAGE_BUCKET`) and are never served as public static files. The FastAPI backend uses its server-only service-role key for object operations. Database queries include ownership filters; PostgreSQL RLS policies also scope authenticated database transactions to the user ID from the validated StudyMind access token. The frontend does not connect directly to Supabase.

The SQLAlchemy schema covers users, documents, chunks and vector embeddings, conversations/messages, summaries, quizzes/questions/attempts, flashcards, study tasks, subscriptions, and related auth/usage records. Alembic creates the schema and query indexes, then enables and forces RLS with owner policies (including child records through their owning document/quiz). The existing StudyMind JWT authentication remains in place rather than switching to Supabase Auth: after validating an access token, FastAPI sets the transaction-local `authenticated` role and `request.jwt.claim.sub` used by `auth.uid()`. The database credential stays server-side and must be able to assume Supabase's `authenticated` database role; unauthenticated login/registration use the backend connection. The project uses Python's `supabase` SDK; `@supabase/server` is a JavaScript package and is not installed into the Python backend. The publishable key and JWKS URL are currently reference-only because neither side uses Supabase Auth.

The original file remains in private Supabase Storage; temporary extraction files are removed after processing, and embeddings are computed locally. Chat sends retrieved document chunks to the configured Lovable AI Gateway; summaries, quizzes, and flashcards send up to 40,000 characters of extracted text. Review the gateway's data-handling terms and your institution's requirements before uploading sensitive material. Configure retention and backup policies in Supabase appropriate for student data.

## Prerequisites

- Node.js 20.19+ (or a compatible newer Node release) and npm.
- Python 3.12+.
- A Supabase project with PostgreSQL and the pgvector extension available.
- A Lovable AI Gateway key for generated AI features. It is a backend secret and must never be given a `VITE_` name.

## Local setup (Windows PowerShell)

From the project root:

1. Copy `.env.example` to `.env` if you do not already have a local environment file. Do not overwrite an existing `.env`; keep its secrets private.

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   ```

2. Edit `.env`:
   - In Supabase, open **Project Settings → Database → Connect** and copy a PostgreSQL connection string into `DATABASE_URL`. Use the project database account (the `postgres.<project-ref>` username in the example), not a browser/anon key. Use the transaction pooler on port `6543` for the running API; `sslmode=require` is included in the example. If migrations need a direct or session-pooler connection, set `MIGRATION_DATABASE_URL` to that URL; Alembic uses it only for migrations and falls back to `DATABASE_URL` when it is blank.
   - Set `SUPABASE_URL` to the project URL and `SUPABASE_SECRET_KEY` to the server-side secret key from Supabase API settings. Keep this key in `.env`/deployment secrets only. Never prefix it with `VITE_` or put it in frontend files. The Python `supabase` dependency is installed with `backend\requirements.txt`.
   - Configure one AI provider:
     - Gemini free tier: set `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, and optionally `GEMINI_MODEL=gemini-2.5-flash`.
     - Local Ollama: set `AI_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://localhost:11434/v1`, and `OLLAMA_MODEL=qwen3.5:4b` or the exact installed Gemma model name.
     - Existing Lovable gateway: set `AI_PROVIDER=lovable` and `LOVABLE_API_KEY`.
     - `AI_PROVIDER=auto` selects Gemini when its key exists, then Lovable, and otherwise uses Ollama.
   - Keep `SUPABASE_STORAGE_BUCKET=studymind-documents`, unless you also configure the same bucket name before applying migrations.
   - Replace `SECRET_KEY` with a random value of at least 32 characters.
   - Set `LOVABLE_API_KEY` using your server-side Lovable secret.
   - Keep `VITE_API_BASE_URL=http://localhost:8000` for local development.

   Generate a suitable signing key with:

   ```powershell
   & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

   If `.venv` has not been created, use `py -3.12 -c "import secrets; print(secrets.token_urlsafe(48))"`.

3. In the Supabase SQL/Database dashboard, ensure the `vector` extension is available. The migrations create the application tables, indexes, ownership RLS policies, and a private Storage bucket with allowed file types and a 20 MB object limit. The database role used for migrations must be permitted to install the extension and create policies/buckets.

4. Create the Python environment and install backend requirements:

   ```powershell
   py -3.12 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install --upgrade pip
   python -m pip install -r backend\requirements.txt
   ```

5. Apply the database migrations and start FastAPI:

   ```powershell
   python -m alembic -c backend\alembic.ini upgrade head
   python -m uvicorn app.main:app --app-dir backend --reload
   ```

   The API is at `http://localhost:8000`; interactive OpenAPI docs are at `http://localhost:8000/docs`. `GET /health` checks the database connection. The Alembic migration provisions the private bucket and RLS policies; do not make that bucket public.

6. In a separate PowerShell window, install and start the frontend:

   ```powershell
   npm install
   npm run dev
   ```

   Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The root `.env` is read by Vite; only `VITE_` variables are exposed to browser code.

The first document upload downloads the configured local sentence-transformer model if it is not already cached. This needs network access and enough local disk space. Uploads are limited to 20 MB, DOCX archive expansion to 100 MB/5,000 members, PDF files to 500 pages, and extracted text to 2 million characters. DOCX and TXT page numbers are unavailable from those formats and are returned as unknown; PDF citations retain extracted page numbers. Scanned PDFs that contain no text are marked failed; OCR is not implemented. Supabase Storage access is performed only by FastAPI using the service-role secret; private objects do not have public or frontend download URLs.

## Development and tests

Frontend:

```powershell
npm test
npm run build
```

Backend:

```powershell
.\.venv\Scripts\python.exe -m pytest backend\tests
```

The automated backend tests cover API schema startup, document text extraction and chunking, password hashing, and quiz scoring. PostgreSQL-backed endpoint flows, model downloads, and Lovable AI calls require the corresponding local services and credentials; the automated unit suite does not claim those external integrations have run.

## Free deployment on Render

The repository includes [`render.yaml`](./render.yaml) for a free Render backend and frontend deployment:

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository.
3. Set the required secret environment variables: `DATABASE_URL`, `MIGRATION_DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `GEMINI_API_KEY`.
4. Apply the blueprint. Render runs Alembic before starting the API.

The free backend sleeps when inactive, and local embedding-model downloads are not persisted across rebuilds. Supabase supplies the database and private storage. Never commit any of the secret values.

## API overview

All application endpoints use `/api/v1`. Send authenticated requests with `Authorization: Bearer <access_token>`.

| Area | Routes |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Documents | `POST /documents/upload` (multipart field `file`), `GET /documents`, `GET /documents/{id}`, `DELETE /documents/{id}` |
| Chat | `POST /documents/{id}/chat`, `GET /documents/{id}/conversations/latest` |
| Summaries | `GET` and `POST /documents/{id}/summaries` |
| Quizzes | `GET /quizzes`, `POST /documents/{id}/quizzes`, `POST /quizzes/{id}/submit` |
| Flashcards | `GET /flashcards`, `POST /documents/{id}/flashcards`, `PATCH /flashcards/{id}/review` |
| Planner | `GET` and `POST /tasks`, `PATCH /tasks/{id}`, `PATCH /tasks/{id}/complete`, `DELETE /tasks/{id}` |
| Dashboard / analytics / settings | `GET /dashboard`, `GET /analytics`, `GET` and `PATCH /settings` |
| Health | `GET /health` (outside `/api/v1`) |

Request and response models, constraints, and error shapes are documented by `/docs`.

## Deployment notes

- Configure the Supabase database URL, project URL, service-role key, CORS origins, signing key, Lovable key, and AI model settings as backend deployment secrets/environment variables. Never copy production secrets into `.env.example`, frontend variables, logs, or the repository.
- Run `alembic upgrade head` before serving traffic. Use a Supabase PostgreSQL connection with pgvector and keep the Storage bucket private.
- Configure database and Storage backups, access controls, retention, and deletion policies appropriate for student data.
- Restrict `CORS_ORIGINS` to the actual frontend origins. Put FastAPI behind HTTPS and a reverse proxy/load balancer in production.
- The included backend Dockerfile runs migrations before Uvicorn. Provide Supabase credentials as runtime environment variables; the database and Storage are managed by Supabase.

  ```powershell
  docker build -t studymind-api -f backend\Dockerfile backend
  docker run --rm -p 8000:8000 --env-file .env studymind-api
  ```

  Keep the database URL, Supabase service-role key, and AI key in the server's environment, not in the container image or browser bundle.
- Payment processing, institution/organization administration, email verification, password-reset email delivery, and OCR are not configured in this repository and should not be represented as active features until their providers and flows are implemented.
