# PolyDesk API. One process on purpose: complaints live in files on /data and rate limits are in memory,
# so run exactly ONE replica of this container (see docs/DEPLOY.md).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DATA_DIR=/data \
    PORT=8000

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN useradd --system --uid 10001 polydesk && mkdir -p /data && chown polydesk /data
USER polydesk

VOLUME ["/data"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import sys,urllib.request; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:%s/api/health' % __import__('os').environ.get('PORT','8000'), timeout=4).status == 200 else 1)"

# --proxy-headers: behind the platform's load balancer the real visitor IP arrives in X-Forwarded-For;
# without it every visitor looks like the same address and shares one rate limit.
# Only expose this container through that load balancer (never publish port 8000 directly).
# Shell form so hosts that assign the port (Railway sets $PORT) work; defaults to 8000 elsewhere.
CMD uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --proxy-headers --forwarded-allow-ips "*"
