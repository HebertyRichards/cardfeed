import hashlib
from collections.abc import Sequence
from datetime import timedelta
from typing import Any

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.error_codes import ErrorCode
from app.core.errors import AppError


class RedisDown(Exception):
    """Redis failed in a helper whose caller has its own fallback (the quota counts on PostgreSQL)."""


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


async def get_many(redis: Redis, keys: Sequence[str]) -> list[str | None]:
    if not keys:
        return []
    try:
        return [_decode(value) for value in await redis.mget(keys)]
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc


async def put_many(redis: Redis, values: dict[str, str], ttl: timedelta) -> None:
    if not values:
        return
    try:
        async with redis.pipeline(transaction=False) as pipe:
            for key, value in values.items():
                pipe.set(key, value, ex=ttl)
            await pipe.execute()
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


async def add_member(redis: Redis, key: str, member: str, ttl: timedelta) -> None:
    try:
        async with redis.pipeline(transaction=True) as pipe:
            pipe.sadd(key, member)
            pipe.expire(key, ttl)
            await pipe.execute()
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc


async def remove_member(redis: Redis, key: str, member: str) -> None:
    try:
        await redis.srem(key, member)
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc


async def members(redis: Redis, key: str) -> list[str]:
    try:
        raw = await redis.smembers(key)
    except RedisError as exc:
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc
    return [m.decode() if isinstance(m, bytes) else m for m in raw]


async def run_script(redis: Redis, script: str, keys: Sequence[str], args: Sequence[int | str]) -> Any:
    """Runs a Lua script atomically; raises RedisDown so the caller can choose its fallback."""
    try:
        return await redis.eval(script, len(keys), *keys, *args)
    except RedisError as exc:
        raise RedisDown from exc


async def peek(redis: Redis, key: str) -> str | None:
    """`get` for callers with a fallback: raises RedisDown instead of answering 503."""
    try:
        return _decode(await redis.get(key))
    except RedisError as exc:
        raise RedisDown from exc
