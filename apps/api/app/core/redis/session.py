from typing import Annotated

from fastapi import Depends, Request
from redis.asyncio import Redis as Redis  # re-exported: modules take the type from here

from app.core.config import Settings


def make_redis(settings: Settings) -> Redis:
    return Redis.from_url(settings.redis_url.get_secret_value(), socket_timeout=2, socket_connect_timeout=2)


def get_redis(request: Request) -> Redis:
    redis: Redis = request.app.state.redis
    return redis


RedisDep = Annotated[Redis, Depends(get_redis)]
