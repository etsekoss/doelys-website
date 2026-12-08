"""Private CV quarantine, structural validation and fail-closed malware scanning."""

import hashlib
import os
import shutil
import socket
import struct
import subprocess
import sys
from functools import cache
from pathlib import Path
from threading import BoundedSemaphore
from uuid import UUID, uuid4

from app.config import ApplicationSettings
from app.services.careers import CareerError

MAX_CV_BYTES = 5 * 1024 * 1024
settings = cache(ApplicationSettings)
analysis_slots = BoundedSemaphore(2)


def path_for(key: UUID, *, quarantine: bool = False) -> Path:
    return (
        settings().application_storage_dir
        / ("quarantine" if quarantine else "documents")
        / f"{key}.pdf"
    )


def scan(data: bytes) -> None:
    config = settings()
    try:
        with socket.create_connection(
            (config.clamav_host, config.clamav_port), timeout=config.clamav_timeout_seconds
        ) as connection:
            connection.settimeout(config.clamav_timeout_seconds)
            connection.sendall(b"zINSTREAM\0")
            for offset in range(0, len(data), 65536):
                chunk = data[offset : offset + 65536]
                connection.sendall(struct.pack("!I", len(chunk)) + chunk)
            connection.sendall(struct.pack("!I", 0))
            response = bytearray()
            while b"\0" not in response and len(response) < 4096:
                chunk = connection.recv(1024)
                if not chunk:
                    break
                response.extend(chunk)
        if bytes(response) == b"stream: OK\0":
            return
        if bytes(response).endswith(b" FOUND\0"):
            raise CareerError(422, "unsafe_cv", [("cv", "unsafe_cv")])
    except OSError as error:
        raise CareerError(503, "scanner_unavailable") from error
    raise CareerError(503, "scanner_unavailable")


def prepare(data: bytes, filename: str, content_type: str) -> tuple[UUID, str]:
    if not data or len(data) > MAX_CV_BYTES:
        raise CareerError(413 if data else 422, "invalid_cv", [("cv", "cv_size")])
    if (
        not filename.lower().endswith(".pdf")
        or content_type not in {"application/pdf", "application/octet-stream"}
        or not data.startswith(b"%PDF-")
        or not data.rstrip().endswith(b"%%EOF")
    ):
        raise CareerError(422, "invalid_cv", [("cv", "invalid_cv")])
    key = uuid4()
    temporary, final = path_for(key, quarantine=True), path_for(key)
    if not analysis_slots.acquire(blocking=False):
        raise CareerError(503, "scanner_busy")
    try:
        return prepare_file(data, key, temporary, final)
    finally:
        analysis_slots.release()


def prepare_file(data: bytes, key: UUID, temporary: Path, final: Path) -> tuple[UUID, str]:
    if shutil.disk_usage(settings().application_storage_dir).free < 128 * 1024 * 1024:
        raise CareerError(503, "storage_unavailable")
    for folder in (temporary.parent, final.parent):
        folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    try:
        descriptor = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(descriptor, "wb") as target:
            target.write(data)
            target.flush()
            os.fsync(target.fileno())
        scan(data)
        try:
            result = subprocess.run(  # noqa: S603 -- fixed module; path is an internally generated UUID.
                [sys.executable, "-m", "app.services.pdf_check", str(temporary)],
                timeout=8,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )
        except subprocess.TimeoutExpired as error:
            raise CareerError(422, "invalid_cv", [("cv", "invalid_cv")]) from error
        if result.returncode:
            raise CareerError(422, "invalid_cv", [("cv", "invalid_cv")])
        os.replace(temporary, final)
        return key, hashlib.sha256(data).hexdigest()
    except Exception:
        temporary.unlink(missing_ok=True)
        final.unlink(missing_ok=True)
        raise


def remove(key: UUID) -> None:
    path_for(key).unlink(missing_ok=True)
    path_for(key, quarantine=True).unlink(missing_ok=True)
