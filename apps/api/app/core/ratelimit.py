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


async def consume(redis: Redis, key: str, limit: int, window: int, code: ErrorCode) -> int:
    """Takes one unit of a counter that may be given back with `refund`; returns the new count.
    Over the limit the unit is returned at once, so a refused call never uses the allowance."""
    try:
        async with redis.pipeline(transaction=True) as pipe:
            pipe.incr(f"use:{key}")
            pipe.expire(f"use:{key}", window)
            count, _ = await pipe.execute()
        if count > limit:
            await redis.decr(f"use:{key}")
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc
    if count > limit:
        raise AppError(code)
    return int(count)


async def refund(redis: Redis, key: str) -> None:
    try:
        await redis.decr(f"use:{key}")
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc


async def used(redis: Redis, key: str) -> int:
    try:
        value = await redis.get(f"use:{key}")
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc
    return max(0, int(value or 0))
