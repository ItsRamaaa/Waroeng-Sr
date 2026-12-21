"""QRIS proof images: saved as files, checked by content (not by the file name)."""
import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile

from .config import settings

MAX_BYTES = 5 * 1024 * 1024


def _extension(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


async def read_image(file: UploadFile) -> tuple[bytes, str]:
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Ukuran gambar maksimal 5 MB.")
    ext = _extension(data)
    if not ext:
        raise HTTPException(400, "Bukti bayar harus gambar JPG, PNG, atau WebP.")
    return data, ext


def save(image: tuple[bytes, str]) -> str:
    data, ext = image
    folder = Path(settings.upload_dir) / "proofs"
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(16)}.{ext}"
    (folder / name).write_bytes(data)
    return name


def remove(name: str | None) -> None:
    if name:
        (Path(settings.upload_dir) / "proofs" / name).unlink(missing_ok=True)


def path_of(name: str) -> Path:
    return Path(settings.upload_dir) / "proofs" / name
