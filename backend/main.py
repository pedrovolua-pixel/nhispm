"""
NHI Rotation Manager – FastAPI Application
==========================================
Run: uvicorn main:app --reload --port 8000
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import datetime
from typing import Dict, List

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from azure_discovery import AzureDiscovery
from models import (
    AzureCredentials, DiscoveryStatus, NHI,
    RotationRequest, RotationResult,
)
from risk_engine import RiskEngine
from rotation_engine import RotationEngine

app = FastAPI(
    title="NHI Rotation Manager",
    description="Discover, score, and rotate non-human identities in Azure",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── In-memory session store (single-process, non-persistent) ─────────────────
_status: Dict[str, DiscoveryStatus] = {}
_cache: Dict[str, List[NHI]] = {}
_creds_store: Dict[str, AzureCredentials] = {}  # session_id → credentials


# ── Health ───────────────────────────────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}


# ── Connect (no discovery) ───────────────────────────────────────────────────

@app.post("/api/connect", response_model=dict)
async def connect_tenant(creds: AzureCredentials):
    """Establish a session using cached data — no discovery is run."""
    session_id = str(uuid.uuid4())
    _creds_store[session_id] = creds
    _status[session_id] = DiscoveryStatus(
        session_id=session_id,
        status="connected",
        progress=100,
        message="Connected — using cached data.",
        completed_at=datetime.utcnow().isoformat(),
    )
    return {"session_id": session_id}


# ── Discovery ────────────────────────────────────────────────────────────────

@app.post("/api/discover", response_model=dict)
async def start_discovery(
    creds: AzureCredentials,
    background_tasks: BackgroundTasks,
):
    session_id = str(uuid.uuid4())
    _status[session_id] = DiscoveryStatus(
        session_id=session_id,
        status="running",
        progress=0,
        message="Queued…",
    )
    _creds_store[session_id] = creds
    background_tasks.add_task(_run_discovery, session_id, creds)
    return {"session_id": session_id}


async def _run_discovery(session_id: str, creds: AzureCredentials) -> None:
    def _upd(pct: int, msg: str) -> None:
        if session_id in _status:
            _status[session_id].progress = pct
            _status[session_id].message = msg

    def _on_sp(name: str) -> None:
        if session_id in _status:
            _status[session_id].sp_log.append(name)

    try:
        discovery = AzureDiscovery(creds)
        risk_engine = RiskEngine()

        nhis = await discovery.discover_all(on_progress=_upd, on_sp_found=_on_sp)
        _upd(85, "Scoring risk…")
        scored = risk_engine.score_all(nhis)

        _cache[session_id] = scored
        _status[session_id].status = "completed"
        _status[session_id].progress = 100
        _status[session_id].nhi_count = len(scored)
        _status[session_id].message = f"Complete — {len(scored)} NHIs discovered."
        _status[session_id].completed_at = datetime.utcnow().isoformat()

    except Exception as exc:
        _status[session_id].status = "failed"
        _status[session_id].message = str(exc)


@app.get("/api/discover/{session_id}/status", response_model=DiscoveryStatus)
async def get_status(session_id: str):
    if session_id not in _status:
        raise HTTPException(status_code=404, detail="Session not found")
    return _status[session_id]


@app.get("/api/discover/{session_id}/results")
async def get_results(session_id: str):
    if session_id not in _cache:
        raise HTTPException(status_code=404, detail="No results for this session yet")
    return {"nhis": [n.model_dump() for n in _cache[session_id]]}


# ── Rotation ─────────────────────────────────────────────────────────────────

@app.post("/api/rotate/{session_id}/{nhi_id}", response_model=RotationResult)
async def rotate_single(
    session_id: str,
    nhi_id: str,
    body: dict,
):
    """
    body: { dry_run: bool }
    Uses the credentials stored when discovery was started.
    """
    if session_id not in _status:
        raise HTTPException(status_code=404, detail="Session not found")

    # Discovery flow: NHI is in cache. Connect-with-cache flow: NHI comes from request body.
    nhi: NHI | None = None
    if session_id in _cache:
        nhi = next((n for n in _cache[session_id] if n.id == nhi_id), None)
    if nhi is None:
        nhi_data = body.get("nhi")
        if nhi_data:
            try:
                nhi = NHI(**nhi_data)
            except Exception:
                pass
    if nhi is None:
        raise HTTPException(status_code=404, detail="NHI not found")

    creds = _creds_store.get(session_id)
    if not creds:
        raise HTTPException(status_code=400, detail="No credentials for this session")

    engine = RotationEngine(creds)
    return await engine.rotate(nhi, dry_run=body.get("dry_run", False))


@app.post("/api/bulk-rotate/{session_id}")
async def bulk_rotate(
    session_id: str,
    req: RotationRequest,
    background_tasks: BackgroundTasks,
):
    if session_id not in _status:
        raise HTTPException(status_code=404, detail="Session not found")

    if session_id in _cache:
        nhis_to_rotate = [n for n in _cache[session_id] if n.id in req.nhi_ids]
    elif req.nhis:
        try:
            nhis_to_rotate = [NHI(**n) for n in req.nhis if n.get("id") in req.nhi_ids]
        except Exception:
            nhis_to_rotate = []
    else:
        nhis_to_rotate = []
    if not nhis_to_rotate:
        raise HTTPException(status_code=400, detail="No matching NHIs")

    engine = RotationEngine(req.credentials)
    background_tasks.add_task(engine.bulk_rotate, nhis_to_rotate, req.dry_run)
    return {
        "message": f"Bulk rotation started for {len(nhis_to_rotate)} NHI(s).",
        "dry_run": req.dry_run,
    }


# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
