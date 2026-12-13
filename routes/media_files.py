"""Routes for serving generated media and cache files from stable URL prefixes."""
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, Response

from config import settings

router = APIRouter(tags=["media"])

# Let browsers keep media (the stage pre-buffers the next song) but revalidate via ETag,
# so regenerated vocals/lyrics are never served stale.
_REVALIDATE_HEADERS = {"Cache-Control": "no-cache"}


def _revalidating_file_response(request: Request, target: Path) -> Response:
    response = FileResponse(path=target, headers=_REVALIDATE_HEADERS, stat_result=target.stat())
    etag = response.headers.get("etag")
    if_none_match = request.headers.get("if-none-match", "")
    if etag and etag in {tag.strip() for tag in if_none_match.split(",")}:
        return Response(status_code=304, headers={"ETag": etag, **_REVALIDATE_HEADERS})
    return response


def _resolve_safe_path(base_dir: Path, relative_path: str) -> Path:
    candidate = (base_dir / relative_path).resolve()
    base_resolved = base_dir.resolve()
    if not candidate.is_relative_to(base_resolved):
        raise HTTPException(status_code=400, detail="Invalid media path")
    return candidate


@router.get("/media/{file_path:path}")
def serve_media_file(file_path: str, request: Request):
    """Serve files from the configured media directory under /media/*."""
    target = _resolve_safe_path(settings.media_path, file_path)
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found")
    return _revalidating_file_response(request, target)


@router.get("/cache/{file_path:path}")
def serve_cache_file(file_path: str, request: Request):
    """Serve files from the configured cache directory under /cache/*."""
    target = _resolve_safe_path(settings.cache_path, file_path)
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Cache file not found")
    return _revalidating_file_response(request, target)
