import asyncio
from collections.abc import Awaitable
from typing import Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

router = APIRouter(prefix="/health", tags=["health"])

CHECK_TIMEOUT_SECONDS = 2.0


@router.get(
    "/live",
    summary="Liveness",
    description="Returns 200 while the process is up. Does not touch the database or Redis.",
)
async def live() -> dict[str, str]:
    return {"status": "ok"}


async def _check_db(engine: AsyncEngine) -> bool:
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    return True


async def _check_redis(redis: Redis) -> bool:
    return bool(await redis.ping())


async def _run(check: Awaitable[bool]) -> Literal["ok", "fail"]:
    try:
        ok = await asyncio.wait_for(check, CHECK_TIMEOUT_SECONDS)
    except Exception:
        return "fail"
    return "ok" if ok else "fail"


@router.get(
    "/ready",
    summary="Readiness",
    description=(
        "Checks PostgreSQL and Redis with a 2-second timeout each. Returns 200 when both answer, "
        "503 otherwise. The body lists each check as `ok` or `fail`, never the error detail."
    ),
    responses={503: {"description": "A dependency is down"}},
)
async def ready(request: Request) -> JSONResponse:
    checks = {
        "database": await _run(_check_db(request.app.state.engine)),
        "redis": await _run(_check_redis(request.app.state.redis)),
    }
    healthy = all(v == "ok" for v in checks.values())
    return JSONResponse(
        status_code=200 if healthy else 503,
        content={"status": "ok" if healthy else "unavailable", "checks": checks},
    )
