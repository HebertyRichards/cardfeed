from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.error_codes import ErrorCode
from app.core.errors import AppError


async def enforce(redis: Redis, rules: list[tuple[str, int, int]]) -> None:
    """Rules are (key, max_hits, window_seconds)."""
    try:
        async with redis.pipeline(transaction=True) as pipe:
            for key, _, window in rules:
                pipe.set(f"rl:{key}", 0, ex=window, nx=True)
                pipe.incr(f"rl:{key}")
            results = await pipe.execute()
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc
    counts = results[1::2]
    if any(count > limit for count, (_, limit, _) in zip(counts, rules, strict=True)):
        raise AppError(ErrorCode.TOO_MANY_REQUESTS)
