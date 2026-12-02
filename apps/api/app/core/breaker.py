import time
from collections.abc import Callable


class CircuitBreaker:
    """Stops calling a provider that keeps failing (ADR 0003): after `threshold` failures in a row it refuses
    calls for `cooldown_seconds`, then lets one call through; a success closes it again. Per process, in
    memory: each API worker learns on its own, which is enough to stop piling timeouts on a dead provider."""

    def __init__(
        self, threshold: int = 5, cooldown_seconds: float = 30.0, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self._threshold = threshold
        self._cooldown = cooldown_seconds
        self._clock = clock
        self._failures = 0
        self._open_until: float | None = None

    def allow(self) -> bool:
        if self._open_until is None:
            return True
        now = self._clock()
        if now < self._open_until:
            return False
        # One probe per cooldown: concurrent calls keep waiting, and a probe that never records (cancelled)
        # lets the next one through after another cooldown instead of leaving the breaker stuck.
        self._open_until = now + self._cooldown
        return True

    def record(self, ok: bool) -> None:
        if ok:
            self._failures, self._open_until = 0, None
            return
        self._failures += 1
        if self._failures >= self._threshold:
            self._open_until = self._clock() + self._cooldown
