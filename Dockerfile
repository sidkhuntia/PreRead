# Judges' demo image (Hugging Face Docker Space). Derived data is copied to /data at build time
# from the Space repo's `data/` folder, which is never in the GitHub repo.
FROM node:22-slim AS web
WORKDIR /w
COPY web/package.json web/pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
COPY web/ ./
RUN pnpm build

FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml ./
COPY src ./src
RUN pip install --no-cache-dir ".[serve,analysis]"
COPY --from=web /w/dist /app/web
COPY data /data
ENV PREREAD_CACHE=/data PREREAD_WEB_DIR=/app/web STL_DATA_DIR=/nonexistent
EXPOSE 7860
CMD ["uvicorn", "preread.service.api:app", "--host", "0.0.0.0", "--port", "7860", "--workers", "1"]
