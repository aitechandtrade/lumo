# Deployment Guide (without Render)

The project is a standard FastAPI + React monorepo and can be deployed on any platform that supports Docker or a Python/Node host. Below are the most common options.

---

## Option 1: Docker (works on any host: Fly.io, Railway, Render alternatives like Fly, DigitalOcean, VPS, GitHub Actions)

Two Dockerfiles are provided:

- `backend/Dockerfile` — Python 3.12-slim, installs `requirements.txt`, runs uvicorn on port 8000
- `frontend/Dockerfile` — Node 20 build + nginx, proxies `/api` to a `backend` service

### To deploy with Docker Compose

Create `docker-compose.yml` at the project root:

```yaml
version: "3.8"
services:
  backend:
    build: ./backend
    ports:
      - "8000:8000"
    volumes:
      - ./backend/study_twin.db:/app/study_twin.db
    environment:
      - PYTHONUNBUFFERED=1

  frontend:
    build: ./frontend
    ports:
      - "8080:80"
    depends_on:
      - backend
```

Then: `docker compose up --build`

Open `http://localhost:8080`. The nginx container proxies `/api/*` to the `backend:8000` container.

### To deploy on Fly.io

```bash
# backend/Dockerfile
fly launch --no-deploy --dockerfile backend/Dockerfile

# frontend/Dockerfile
fly launch --no-deploy --dockerfile frontend/Dockerfile
```

### To deploy on Railway

Railway auto-detects `Dockerfile` in `backend/` and `frontend/`; set a service for each.

---

## Option 2: Frontend on Vercel, Backend anywhere (cheapest for a hackathon demo)

1. **Backend**: deploy to PythonAnywhere / Railway / Fly.io / a $5 VPS. The backend listens on port 8000. Note: data persists in `study_twin.db` and `chroma_db` — mount a volume or use a persistent disk.
2. **Frontend**: `cd frontend && npm run build` → deploy the `dist/` folder to Vercel/Netlify.
3. **Fix the API URL**: the frontend uses `import.meta.env.VITE_API_URL || '/api'`. Set the env var on Vercel/Netlify:
   - Vercel: Project Settings → Environment Variables → `VITE_API_URL=https://<your-backend>.example.com/api`
   - The bundled `vercel.json` in `frontend/` rewrites `/api/*` to `https://YOUR-BACKEND-URL/api/*` (fill in the real URL) — or use the env var instead.

---

## Option 3: Render is NOT required

Any of these work:

| Platform | Effort | Notes |
|----------|--------|-------|
| PythonAnywhere | Low | Free tier; host the FastAPI app; needs a WSGI adapter (see below) |
| Railway | Low | Dockerfiles detected; free trial |
| Fly.io | Low | Dockerfiles; free allowance |
| Heroku | Low | Dockerfiles or buildpack; free dyno |
| Google Cloud Run | Low | Container image; free tier |
| A $5 VPS (DigitalOcean / Hetzner) | Medium | Docker Compose from Option 1 |

### PythonAnywhere quick start (no Docker)

PythonAnywhere lets you create a web app from a requirements file and point it at a module:

1. Upload the repo contents to your Files.
2. Create a virtualenv, `pip install -r backend/requirements.txt`.
3. Create a WSGI file that imports the app:
   ```python
   from app.main import app
   application = app
   ```
4. Set the working directory to the repo root and start the worker on port 8000.

---

## Environment Variables (important)

| Variable | Purpose | Default |
|----------|---------|---------|
| `OPENAI_API_KEY` | Enables GPT-4o + embeddings | (empty → offline fallbacks) |
| `SECRET_KEY` | JWT signing | dev fallback in code |
| `DATABASE_URL` | SQLite/PostgreSQL connection | `sqlite+aiosqlite:///./study_twin.db` |
| `CHROMA_PERSIST_DIR` | ChromaDB storage | `./chroma_db` |
| `DEMO_TOKEN_EXPIRE_HOURS` | Demo token lifetime | 2 |
| `VITE_API_URL` (frontend only) | Backend base URL when not using same-origin proxy | `/api` |

Set `OPENAI_API_KEY` for full AI features; everything else works offline.
