"""Environment configuration, read once at startup.

All settings come from environment variables (see the root .env / .env.example). This module
centralizes config so the rest of the code never calls os.getenv directly.

NOTE: v1 advisor agents run on a LOCAL LLM via Ollama — no Anthropic / external LLM API key
is used anywhere. The Ollama settings below default to a local install, so no .env entry is
required to run. The local database is SQLite (see DATABASE_URL in the root .env.example); the
SQLAlchemy engine also supports Postgres when DATABASE_URL uses the postgresql scheme.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Alpaca (market data + news). No live trading calls are made in backtest mode.
    apca_api_key_id: str = ""
    apca_api_secret_key: str = ""
    apca_api_base_url: str = "https://paper-api.alpaca.markets"

    # Postgres (SQLAlchemy). The "postgresql://" scheme is normalized to psycopg v3 at
    # engine-creation time (see app/db/session.py).
    database_url: str = "postgresql://paperclaw:paperclaw@postgres:5432/paperclaw"

    # Local LLM (Ollama) for advisor agents. Defaults target a local install so the agents
    # run offline with no API key. Pull the model first: `ollama pull llama3.1:8b`.
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.1:8b"


settings = Settings()
