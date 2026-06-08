"""Environment configuration, read once at startup.

All settings come from environment variables (see .env.example). Nothing here reaches
out to Alpaca, Anthropic, or Postgres yet — that lands in later phases. This module just
centralizes config so the rest of the code never calls os.getenv directly.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Alpaca (market data + paper trading) — used in later phases.
    apca_api_key_id: str = ""
    apca_api_secret_key: str = ""
    apca_api_base_url: str = "https://paper-api.alpaca.markets"

    # Anthropic (LLM advisor agents) — used in later phases.
    anthropic_api_key: str = ""

    # Postgres — used in later phases.
    database_url: str = "postgresql://paperclaw:paperclaw@postgres:5432/paperclaw"


settings = Settings()
