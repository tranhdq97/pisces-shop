import asyncio
import uuid
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import AppException
from app.modules.about import storage
from app.modules.about.models import AboutMediaItem, AboutSiteSettings
from app.modules.about.schemas import (
    AboutContentWrite,
    AboutMediaBatchPatch,
    AboutMediaRead,
    AboutPublicRead,
)

# The type served to browsers comes from this list, never from the uploader's own header.
IMAGE_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
}
VIDEO_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".mkv": "video/x-matroska",
}

TIKTOK_QR_PUBLIC_PATH = "/api/v1/about/files/tiktok-qr"


def _norm_optional_str(s: str | None) -> str | None:
    if s is None:
        return None
    t = s.strip()
    return t or None


def _public_file_url(media_id: uuid.UUID) -> str:
    return f"/api/v1/about/files/{media_id}"


class AboutService:
    def __init__(self, db: AsyncSession):
        self.db = db

    def _to_media_read(self, row: AboutMediaItem) -> AboutMediaRead:
        if row.stored_filename:
            url = _public_file_url(row.id)
        else:
            url = (row.url or "").strip()
        return AboutMediaRead(
            id=row.id,
            media_type=row.media_type,  # type: ignore[arg-type]
            url=url,
            caption=row.caption,
            sort_order=row.sort_order,
        )

    async def _get_or_create_settings(self) -> AboutSiteSettings:
        result = await self.db.execute(select(AboutSiteSettings).limit(1))
        row = result.scalar_one_or_none()
        if row is None:
            row = AboutSiteSettings()
            self.db.add(row)
            await self.db.flush()
        return row

    async def get_public(self) -> AboutPublicRead:
        site = await self._get_or_create_settings()
        media_result = await self.db.execute(
            select(AboutMediaItem).order_by(
                AboutMediaItem.sort_order.asc(),
                AboutMediaItem.created_at.asc(),
            )
        )
        media_rows = media_result.scalars().all()
        qr = storage.stored_path(storage.ABOUT_SITE_DIR, site.tiktok_qr_stored_filename)
        # The file name changes on every upload, so browsers never show a replaced QR from cache.
        tiktok_qr_url = f"{TIKTOK_QR_PUBLIC_PATH}?v={qr.stem}" if qr else None
        return AboutPublicRead(
            restaurant_intro=site.restaurant_intro or "",
            workshop_intro=site.workshop_intro or "",
            contact_phone=site.contact_phone,
            contact_email=site.contact_email,
            contact_address=site.contact_address,
            social_facebook_url=site.social_facebook_url,
            social_zalo_phone=site.social_zalo_phone,
            social_tiktok_url=site.social_tiktok_url,
            tiktok_qr_url=tiktok_qr_url,
            media=[self._to_media_read(m) for m in media_rows],
        )

    async def update_site_content(self, payload: AboutContentWrite) -> AboutPublicRead:
        site = await self._get_or_create_settings()
        site.restaurant_intro = payload.restaurant_intro or ""
        site.workshop_intro = payload.workshop_intro or ""
        site.contact_phone = _norm_optional_str(payload.contact_phone)
        site.contact_email = _norm_optional_str(payload.contact_email)
        site.contact_address = _norm_optional_str(payload.contact_address)
        site.social_facebook_url = _norm_optional_str(payload.social_facebook_url)
        site.social_zalo_phone = _norm_optional_str(payload.social_zalo_phone)
        site.social_tiktok_url = _norm_optional_str(payload.social_tiktok_url)
        await self.db.flush()
        return await self.get_public()

    async def get_media_file_path(self, media_id: uuid.UUID) -> tuple[AboutMediaItem, Path]:
        row = await self._get_media(media_id)
        if not row.stored_filename:
            raise _media_not_found()
        path = storage.stored_path(storage.ABOUT_MEDIA_DIR, row.stored_filename)
        if path is None:
            raise AppException(status_code=404, detail="Media file missing.", code="about_media_file_missing")
        return row, path

    async def _get_media(self, media_id: uuid.UUID) -> AboutMediaItem:
        row = await self.db.get(AboutMediaItem, media_id)
        if row is None:
            raise _media_not_found()
        return row

    async def _next_sort_order(self) -> int:
        r = await self.db.execute(select(func.coalesce(func.max(AboutMediaItem.sort_order), -1)))
        return int(r.scalar_one()) + 1

    async def upload_media(self, file: UploadFile) -> AboutMediaRead:
        new_id = uuid.uuid4()
        filename, mime = await _store(
            file, storage.ABOUT_MEDIA_DIR, str(new_id), IMAGE_TYPES | VIDEO_TYPES
        )
        item = AboutMediaItem(
            id=new_id,
            media_type=mime.split("/")[0],
            stored_filename=filename,
            mime_type=mime,
            sort_order=await self._next_sort_order(),
        )
        self.db.add(item)
        await self.db.flush()
        return self._to_media_read(item)

    async def delete_media(self, media_id: uuid.UUID) -> None:
        row = await self._get_media(media_id)
        path = storage.stored_path(storage.ABOUT_MEDIA_DIR, row.stored_filename)
        await self.db.delete(row)
        await self.db.flush()
        if path:
            path.unlink(missing_ok=True)

    async def patch_media_batch(self, payload: AboutMediaBatchPatch) -> AboutPublicRead:
        patches = {patch.id: patch for patch in payload.items}
        rows = await self.db.execute(select(AboutMediaItem).where(AboutMediaItem.id.in_(patches)))
        for row in rows.scalars():
            row.caption = patches[row.id].caption
            row.sort_order = patches[row.id].sort_order
        await self.db.flush()
        return await self.get_public()

    async def get_tiktok_qr_file(self) -> tuple[Path, str]:
        site = await self._get_or_create_settings()
        path = storage.stored_path(storage.ABOUT_SITE_DIR, site.tiktok_qr_stored_filename)
        if path is None:
            raise AppException(
                status_code=404, detail="TikTok QR image not uploaded.", code="about_tiktok_qr_missing"
            )
        return path, site.tiktok_qr_mime_type or "application/octet-stream"

    async def upload_tiktok_qr(self, file: UploadFile) -> AboutPublicRead:
        site = await self._get_or_create_settings()
        filename, mime = await _store(
            file, storage.ABOUT_SITE_DIR, f"tiktok-{uuid.uuid4().hex}", IMAGE_TYPES
        )
        return await self._set_tiktok_qr(site, filename, mime)

    async def delete_tiktok_qr(self) -> AboutPublicRead:
        return await self._set_tiktok_qr(await self._get_or_create_settings(), None, None)

    async def _set_tiktok_qr(
        self, site: AboutSiteSettings, filename: str | None, mime: str | None
    ) -> AboutPublicRead:
        previous = storage.stored_path(storage.ABOUT_SITE_DIR, site.tiktok_qr_stored_filename)
        site.tiktok_qr_stored_filename = filename
        site.tiktok_qr_mime_type = mime
        await self.db.flush()
        if previous:
            previous.unlink(missing_ok=True)
        return await self.get_public()


def _media_not_found() -> AppException:
    return AppException(status_code=404, detail="Media not found.", code="about_media_not_found")


async def _store(
    file: UploadFile, directory: Path, stem: str, allowed: dict[str, str]
) -> tuple[str, str]:
    """Write the upload to disk; returns (file name, MIME type)."""
    ext = Path(file.filename or "").suffix.lower()
    if ext not in allowed:
        names = ", ".join(sorted(e[1:].upper() for e in allowed))
        raise AppException(
            status_code=400, detail=f"Unsupported file type. Use {names}.", code="about_upload_bad_type"
        )
    filename = f"{stem}{ext}"
    max_mib = max(1, settings.ABOUT_UPLOAD_MAX_MIB)
    try:
        await asyncio.to_thread(storage.save_stream, file.file, directory / filename, max_mib * 1024 * 1024)
    except storage.UploadTooLarge:
        raise AppException(
            status_code=400, detail=f"File too large (max {max_mib} MiB).", code="about_upload_too_large"
        ) from None
    except OSError:
        raise AppException(status_code=500, detail="Could not save file.", code="about_upload_io") from None
    return filename, allowed[ext]
