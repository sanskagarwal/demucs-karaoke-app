"""API for preparing a party song list ahead of time (any guest in party mode)."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from routes.auth import require_queue_editor
from services.party_prep_service import party_prep_service

router = APIRouter(prefix="/api/party-prep", tags=["party-prep"])


class PartyPrepStartRequest(BaseModel):
    songs: str = Field(..., max_length=20000)


@router.get("/")
def get_party_prep(_editor=Depends(require_queue_editor)):
    """Current prep batch and per-song status."""
    return party_prep_service.snapshot()


@router.post("/")
async def start_party_prep(payload: PartyPrepStartRequest, _editor=Depends(require_queue_editor)):
    """Start preparing songs (one per line) into the library."""
    try:
        return party_prep_service.start(payload.songs)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/cancel")
async def cancel_party_prep(_editor=Depends(require_queue_editor)):
    """Stop the batch; songs already prepared stay in the library."""
    return party_prep_service.cancel()
