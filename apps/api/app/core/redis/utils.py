import hashlib
from datetime import timedelta

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.error_codes import ErrorCode
from app.core.errors import AppError


def token_key(prefix: str, raw_token: str) -> str:
    """Keys hold the token hash, so a Redis dump has no usable token."""
    return f"{prefix}:{hashlib.sha256(raw_token.encode()).hexdigest()}"


def _decode(value: bytes | str | None) -> str | None:
    return value.decode() if isinstance(value, bytes) else value


async def put(redis: Redis, key: str, value: str, ttl: timedelta) -> None:
    try:
        await redis.set(key, value, ex=ttl)
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc


async def get(redis: Redis, key: str) -> str | None:
    try:
        return _decode(await redis.get(key))
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc


async def take(redis: Redis, key: str) -> str | None:
    try:
        return _decode(await redis.getdel(key))
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc


async def delete(redis: Redis, *keys: str) -> None:
    if not keys:
        return
    try:
        await redis.delete(*keys)
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc
