# AI Study Twin — Backend Dockerfile (works on Fly.io, Railway, Render alternatives, Heroku, or any Docker host)
FROM python:3.12-slim

WORKDIR /app

# Install system deps for ChromaDB (sqlite + numpy + onnxruntime come via pip)
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code (so `app.main:app` is importable from /app)
COPY backend/ ./

ENV PYTHONUNBUFFERED=1

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
