FROM python:3.14-slim
ENV PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --require-hashes -r requirements.txt
COPY pyproject.toml .
COPY migrations migrations
COPY app app
RUN mkdir -p /var/lib/doelys/editorial /var/lib/doelys/mail-capture /var/lib/doelys/applications \
    && chown nobody:nogroup /var/lib/doelys/editorial /var/lib/doelys/mail-capture /var/lib/doelys/applications
USER nobody
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
