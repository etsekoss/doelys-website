"""Private UTC access segments, cleaned by the hold-aware retention service."""

import logging
import os
from datetime import UTC, datetime

from app.config import RetentionSettings


class DailyAccessHandler(logging.Handler):
    def __init__(self, directory):
        super().__init__()
        self.directory = directory
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)

    def emit(self, record):
        date = datetime.fromtimestamp(record.created, UTC).date().isoformat()
        path = self.directory / f"access-{date}.log"
        try:
            descriptor = os.open(
                path, os.O_WRONLY | os.O_CREAT | os.O_APPEND | os.O_NOFOLLOW, 0o600
            )
            with os.fdopen(descriptor, "a", encoding="utf-8") as file:
                file.write(self.format(record).replace("\n", "\\n").replace("\r", "\\r") + "\n")
        except OSError:
            # Do not echo the original record when writing fails.
            logging.getLogger(__name__).error("Private access log unavailable")


def configure():
    directory = RetentionSettings().retention_access_log_dir
    if directory is not None:
        logger = logging.getLogger("uvicorn.access")
        logger.handlers = [DailyAccessHandler(directory)]
        logger.propagate = False
