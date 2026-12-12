FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY src/frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY src/frontend/ ./
RUN npm run build

FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1 \
    MATCHUST_DATA_DIR=/data HOME=/home/matchust
WORKDIR /app/backend
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 matchust \
    && install -d -o matchust -g matchust /data /app/backend/models
COPY src/backend/requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt
COPY src/backend/app ./app
COPY src/backend/install_models.py src/backend/serve.py ./
COPY --from=frontend /build/dist /app/frontend/dist
USER matchust
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=10s --start-period=180s --retries=3 \
    CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8787/api/health', timeout=8)"]
CMD ["python", "serve.py", "--host", "0.0.0.0"]
