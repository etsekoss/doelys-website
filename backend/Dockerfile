FROM python:3.14-slim
ENV PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --require-hashes -r requirements.txt
COPY pyproject.toml .
COPY migrations migrations
COPY --chown=nobody:nogroup app app
RUN mkdir -p /var/lib/doelys/editorial /var/lib/doelys/mail-capture /var/lib/doelys/applications /var/lib/doelys/access-logs \
    && chown nobody:nogroup /var/lib/doelys/editorial /var/lib/doelys/mail-capture /var/lib/doelys/applications /var/lib/doelys/access-logs
USER nobody
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
