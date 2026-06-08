"""Paperclaw FastAPI app.

CONTRACT-FIRST: the API shape is defined by /contract/openapi.yaml. The routers here serve
that contract with hardcoded, schema-valid mock data (stub phase — no business logic).
Interactive docs at /docs.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import runs, strategies

app = FastAPI(
    title="Paperclaw API",
    version="0.1.0",
    description="Multi-agent paper-trading backtest simulator (stub phase).",
)

# Allow the local Next.js dev frontend to call the API from the browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(strategies.router)
app.include_router(runs.router)


@app.get("/health", tags=["meta"])
def health() -> dict[str, str]:
    return {"status": "ok"}
