"""Run endpoints: create/list/get runs, fetch results, and read the ledger — all backed by the
database. POST /runs persists the run (queued) and launches the backtest as a background task
(queued -> running -> done/error). The GET endpoints read persisted state. Response shapes are
exactly per the contract.
"""

from __future__ import annotations

from datetime import date as date_type
from uuid import UUID, uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import LedgerEntryRow, Run
from app.db.session import get_db, get_session
from app.engine.runner import run_backtest
from app.models.schemas import (
    BacktestMetrics,
    BacktestResult,
    LedgerEntry,
    RunConfigCreate,
    RunCreated,
    RunDetail,
    RunSummary,
)

router = APIRouter(tags=["runs"])


def execute_run(run_id: UUID) -> None:
    """Background task: run the backtest with its own session. Sets running -> done/error."""
    session = get_session()
    try:
        run = session.get(Run, run_id)
        if run is None:
            return
        run.status = "running"
        session.commit()
        config = RunConfigCreate.model_validate(run.config)
        run_backtest(session, run_id, config)  # persists result + sets status=done
    except Exception as exc:  # pragma: no cover - defensive; surfaced via run.status=error
        session.rollback()
        run = session.get(Run, run_id)
        if run is not None:
            run.status = "error"
            run.error = str(exc)
            session.commit()
    finally:
        session.close()


@router.post("/runs", response_model=RunCreated, status_code=201)
def create_run(
    config: RunConfigCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> RunCreated:
    run = Run(
        id=uuid4(),
        name=config.name,
        status="queued",
        config=config.model_dump(mode="json"),
    )
    db.add(run)
    db.commit()
    background_tasks.add_task(execute_run, run.id)
    return RunCreated(run_id=run.id, status="queued")


@router.get("/runs", response_model=list[RunSummary])
def list_runs(db: Session = Depends(get_db)) -> list[RunSummary]:
    runs = db.scalars(select(Run).order_by(Run.created_at.desc())).all()
    return [RunSummary(run_id=r.id, name=r.name, status=r.status) for r in runs]


@router.get("/runs/{run_id}", response_model=RunDetail)
def get_run(run_id: UUID, db: Session = Depends(get_db)) -> RunDetail:
    run = _require_run(db, run_id)
    return RunDetail(id=run.id, status=run.status, **run.config)


@router.get("/runs/{run_id}/result", response_model=BacktestResult)
def get_run_result(run_id: UUID, db: Session = Depends(get_db)) -> BacktestResult:
    run = _require_run(db, run_id)
    if run.result is not None:
        return BacktestResult.model_validate(run.result)
    # Not finished yet: report current status with an empty result.
    return BacktestResult(
        run_id=run.id,
        equity_curve=[],
        metrics=BacktestMetrics(
            total_return=0.0, sharpe=0.0, max_drawdown=0.0, win_rate=0.0, num_trades=0
        ),
        status=run.status,
    )


@router.get("/runs/{run_id}/ledger", response_model=list[LedgerEntry])
def get_run_ledger(
    run_id: UUID,
    date: date_type | None = None,
    symbol: str | None = None,
    db: Session = Depends(get_db),
) -> list[LedgerEntry]:
    _require_run(db, run_id)
    stmt = select(LedgerEntryRow).where(LedgerEntryRow.run_id == run_id)
    if date is not None:
        stmt = stmt.where(LedgerEntryRow.sim_date == date)
    if symbol is not None:
        stmt = stmt.where(LedgerEntryRow.symbol == symbol)
    stmt = stmt.order_by(LedgerEntryRow.sim_date, LedgerEntryRow.symbol)
    rows = db.scalars(stmt).all()
    return [LedgerEntry.model_validate(row.payload) for row in rows]


def _require_run(db: Session, run_id: UUID) -> Run:
    run = db.get(Run, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    return run
