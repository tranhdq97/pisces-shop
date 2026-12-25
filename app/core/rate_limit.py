"""Throttle repeated failures (login, reset codes).

Kept in memory, so each server process counts separately; that is enough for this single-process app.
"""

import time
from collections import defaultdict

from app.core.exceptions import AppException


class FailureLimiter:
    def __init__(self, *, max_failures: int, window_seconds: int) -> None:
        self._max_failures = max_failures
        self._window = window_seconds
        self._failures: dict[str, list[float]] = defaultdict(list)

    def _recent(self, key: str) -> list[float]:
        cutoff = time.monotonic() - self._window
        recent = [t for t in self._failures.get(key, []) if t > cutoff]
        if recent:
            self._failures[key] = recent
        else:
            self._failures.pop(key, None)
        return recent

    def check(self, key: str) -> None:
        if len(self._recent(key)) >= self._max_failures:
            raise AppException(
                status_code=429,
                detail="Too many failed attempts. Please wait a few minutes and try again.",
                code="too_many_attempts",
            )

    def record_failure(self, key: str) -> None:
        self._failures[key] = [*self._recent(key), time.monotonic()]

    def clear(self, key: str) -> None:
        self._failures.pop(key, None)


login_limiter = FailureLimiter(max_failures=10, window_seconds=300)
reset_limiter = FailureLimiter(max_failures=5, window_seconds=900)
