FROM python:3.12-slim

WORKDIR /app

# Install deps first for layer caching. The app source is bind-mounted in dev
# (see docker-compose.yml), so we only need the dependencies baked into the image.
COPY pyproject.toml ./
COPY app ./app
RUN pip install --no-cache-dir .

EXPOSE 8000

# Compose overrides this with --reload in dev.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
