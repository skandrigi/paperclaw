"""GET /strategies is wired to the real registry and returns contract-valid StrategyInfo."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_get_strategies_returns_registry():
    resp = client.get("/strategies")
    assert resp.status_code == 200
    types = {s["type"] for s in resp.json()}
    assert types == {"ma_crossover", "rsi_reversion", "buy_hold"}
    for s in resp.json():
        assert set(s) == {"type", "name", "description", "param_schema"}
