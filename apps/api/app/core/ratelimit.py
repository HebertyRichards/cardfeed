from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.errors import AppError


async def enforce(redis: Redis, rules: list[tuple[str, int, int]]) -> None:
    """Fixed-window limits as (key, max_hits, window_seconds). Fails closed if Redis is down."""
    try:
        async with redis.pipeline(transaction=True) as pipe:
            for key, _, window in rules:
                pipe.set(f"rl:{key}", 0, ex=window, nx=True)
                pipe.incr(f"rl:{key}")
            results = await pipe.execute()
    except RedisError as exc:
        raise AppError(503, "TEMPORARILY_UNAVAILABLE", "Try again in a few minutes") from exc
    counts = results[1::2]
    if any(count > limit for count, (_, limit, _) in zip(counts, rules, strict=True)):
        raise AppError(429, "TOO_MANY_REQUESTS", "Too many attempts, try again later")
