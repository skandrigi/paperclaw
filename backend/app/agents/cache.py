"""Opinion caches keyed by inputs_hash.

DbOpinionCache persists to the agent_response_cache table (re-runs across processes are free
and reproducible). InMemoryOpinionCache is a process-local dict for tests / ephemeral use.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.agents.base import OpinionCache
from app.db.models import AgentResponseCache
from app.models.schemas import AgentOpinion


class InMemoryOpinionCache(OpinionCache):
    def __init__(self) -> None:
        self._store: dict[str, AgentOpinion] = {}

    def get(self, inputs_hash: str) -> AgentOpinion | None:
        return self._store.get(inputs_hash)

    def put(self, opinion: AgentOpinion) -> None:
        self._store[opinion.inputs_hash] = opinion


class DbOpinionCache(OpinionCache):
    def __init__(self, session: Session):
        self.session = session

    def get(self, inputs_hash: str) -> AgentOpinion | None:
        row = self.session.get(AgentResponseCache, inputs_hash)
        if row is None:
            return None
        return AgentOpinion.model_validate(row.opinion)

    def put(self, opinion: AgentOpinion) -> None:
        # First writer wins; a concurrent duplicate is harmless (same inputs -> same opinion).
        if self.session.get(AgentResponseCache, opinion.inputs_hash) is not None:
            return
        row = AgentResponseCache(
            inputs_hash=opinion.inputs_hash,
            agent=opinion.agent,
            symbol=opinion.symbol,
            as_of_date=opinion.as_of_date,
            opinion=opinion.model_dump(mode="json"),
        )
        self.session.add(row)
        self.session.commit()
