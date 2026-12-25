"""On-disk directory for uploaded landing-page images and videos."""

from pathlib import Path
from typing import BinaryIO

# app/modules/about/storage.py → parents[3] == repo root
REPO_ROOT = Path(__file__).resolve().parents[3]
ABOUT_MEDIA_DIR = REPO_ROOT / "data" / "about_media"
ABOUT_SITE_DIR = REPO_ROOT / "data" / "about_site"

_CHUNK = 1024 * 1024


class UploadTooLarge(Exception):
    pass


def save_stream(source: BinaryIO, target: Path, max_bytes: int) -> None:
    """Copy to disk in chunks (blocking: run in a thread). Leaves nothing behind on failure."""
    target.parent.mkdir(parents=True, exist_ok=True)
    written = 0
    try:
        with target.open("wb") as out:
            while chunk := source.read(_CHUNK):
                written += len(chunk)
                if written > max_bytes:
                    raise UploadTooLarge
                out.write(chunk)
    except BaseException:
        target.unlink(missing_ok=True)
        raise


def stored_path(directory: Path, filename: str | None) -> Path | None:
    """Existing file inside `directory`, or None (missing, unset, or outside of it)."""
    if not filename:
        return None
    path = (directory / filename).resolve()
    return path if path.is_relative_to(directory.resolve()) and path.is_file() else None
