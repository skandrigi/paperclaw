"""/runs endpoints read/write the database and match the contract shapes.

The DB is overridden to an in-memory SQLite session; POST's background task is stubbed so the
HTTP layer is tested without Alpaca/Ollama (the runner itself is covered in test_runner.py).
"""

from datetime import date, datetime, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.api.runs as runs_api
from app.db.base import Base
from app.db import models  # noqa: F401
from app.db.models import LedgerEntryRow, Run
from app.db.session import get_db
from app.main import app
from app.models.schemas import (
    AggregatedDecision,
    AgentOpinion,
    LedgerEntry,
    PortfolioSnapshot,
    Position,
    RiskDecision,
    TradeProposal,
)

CONFIG_PAYLOAD = {
    "name": "endpoint demo",
    "mode": "backtest",
    "universe": ["AAA", "BBB"],
    "start_date": "2023-06-01",
    "end_date": "2023-06-30",
    "starting_capital": 100000,
    "strategy": {"type": "buy_hold", "params": {}},
    "advisors_enabled": ["chart"],
    "aggregator": {"type": "weighted_vote", "weights": {"chart": 1.0}},
    "risk": {"max_position_pct": 0.34, "max_drawdown_pct": 0.5, "long_only": True},
    "cadence": "daily",
}


@pytest.fixture
def client(monkeypatch):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool, future=True
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    # Stub the background task so POST doesn't reach Alpaca/Ollama.
    monkeypatch.setattr(runs_api, "execute_run", lambda run_id: None)

    c = TestClient(app)
    c._Session = TestingSession  # expose for direct DB seeding in tests
    try:
        yield c
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def _seed_done_run(session, with_ledger=True) -> Run:
    run_id = uuid4()
    result = {
        "run_id": str(run_id),
        "equity_curve": [{"date": "2023-06-01", "equity": 100000.0}, {"date": "2023-06-02", "equity": 100500.0}],
        "metrics": {"total_return": 0.005, "sharpe": 1.1, "max_drawdown": 0.0, "win_rate": 0.0, "num_trades": 1},
        "status": "done",
    }
    run = Run(id=run_id, name="seeded", status="done", config=CONFIG_PAYLOAD, result=result)
    session.add(run)
    if with_ledger:
        proposal = TradeProposal(symbol="AAA", side="buy", target_weight=0.34, reason="buy")
        opinion = AgentOpinion(agent="chart", symbol="AAA", as_of_date=date(2023, 6, 1),
                               stance="buy", confidence=0.8, rationale="up", inputs_hash="sha256:c")
        entry = LedgerEntry(
            run_id=run_id, sim_date=date(2023, 6, 1), symbol="AAA",
            strategy_signal=proposal, opinions=[opinion],
            aggregated=AggregatedDecision(symbol="AAA", side="buy", size=200, confidence=0.8,
                                          rationale="buy", strategy_signal=proposal,
                                          contributing_opinions=[opinion]),
            risk=RiskDecision(approved=True, vetoed=False, adjusted_size=200, reason="ok"),
            fill=None,
            portfolio=PortfolioSnapshot(cash=80000, equity=100000, positions={"AAA": Position(qty=200, avg_price=100)}),
        )
        session.add(LedgerEntryRow(run_id=run_id, sim_date=date(2023, 6, 1), symbol="AAA",
                                   payload=entry.model_dump(mode="json")))
    session.commit()
    return run


# ----- POST /runs -----


def test_create_run_persists_queued_and_schedules(client):
    resp = client.post("/runs", json=CONFIG_PAYLOAD)
    assert resp.status_code == 201
    body = resp.json()
    assert body["status"] == "queued"
    run_id = body["run_id"]

    # Persisted and listed.
    listed = client.get("/runs").json()
    assert any(r["run_id"] == run_id and r["status"] == "queued" for r in listed)


# ----- GET /runs/{id} -----


def test_get_run_detail_echoes_config(client):
    with client._Session() as s:
        run = _seed_done_run(s, with_ledger=False)
    resp = client.get(f"/runs/{run.id}")
    assert resp.status_code == 200
    body = resp.json()
    assert body["id"] == str(run.id)
    assert body["status"] == "done"
    assert body["strategy"]["type"] == "buy_hold"
    assert body["universe"] == ["AAA", "BBB"]


def test_get_run_404(client):
    assert client.get(f"/runs/{uuid4()}").status_code == 404


# ----- GET /runs/{id}/result -----


def test_get_result_returns_stored_curve_and_metrics(client):
    with client._Session() as s:
        run = _seed_done_run(s, with_ledger=False)
    body = client.get(f"/runs/{run.id}/result").json()
    assert body["status"] == "done"
    assert len(body["equity_curve"]) == 2
    assert body["metrics"]["total_return"] == 0.005


def test_get_result_404(client):
    assert client.get(f"/runs/{uuid4()}/result").status_code == 404


# ----- GET /runs/{id}/ledger -----


def test_get_ledger_returns_entries_with_opinions(client):
    with client._Session() as s:
        run = _seed_done_run(s, with_ledger=True)
    body = client.get(f"/runs/{run.id}/ledger").json()
    assert len(body) == 1
    entry = body[0]
    assert entry["symbol"] == "AAA"
    assert entry["opinions"][0]["agent"] == "chart"
    assert entry["aggregated"]["side"] == "buy"


def test_get_ledger_filters_by_symbol(client):
    with client._Session() as s:
        run = _seed_done_run(s, with_ledger=True)
    assert len(client.get(f"/runs/{run.id}/ledger", params={"symbol": "AAA"}).json()) == 1
    assert len(client.get(f"/runs/{run.id}/ledger", params={"symbol": "ZZZ"}).json()) == 0


def test_get_ledger_404(client):
    assert client.get(f"/runs/{uuid4()}/ledger").status_code == 404
