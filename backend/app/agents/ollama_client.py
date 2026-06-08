"""Local LLM client backed by Ollama (no external API, no key).

Implements LlmClient.complete by calling Ollama's chat endpoint in structured-output mode: the
JSON schema is passed as `format`, and temperature is 0 for reproducibility. Reads
OLLAMA_BASE_URL and OLLAMA_MODEL from config.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Any

from app.agents.base import LlmClient
from app.core.config import settings


class OllamaLlm(LlmClient):
    def __init__(self, base_url: str, model: str):
        from ollama import Client

        self._client = Client(host=base_url)
        self._model = model

    def complete(self, system: str, user: str, schema: dict[str, Any]) -> str:
        response = self._client.chat(
            model=self._model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            format=schema,  # structured output: constrain to the opinion schema
            options={"temperature": 0},
        )
        return response["message"]["content"]


@lru_cache(maxsize=1)
def get_llm() -> OllamaLlm:
    """The process-wide Ollama client, built once from config."""
    return OllamaLlm(settings.ollama_base_url, settings.ollama_model)
