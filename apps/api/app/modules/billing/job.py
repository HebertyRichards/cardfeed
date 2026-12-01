"""Daily billing job (BR-010): `python -m app.modules.billing.job`, run once a day by a cron service."""

import asyncio
import logging

from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import get_settings
from app.core.db import make_engine, utcnow
from app.core.redis.session import make_redis
from app.modules.billing import service


async def main() -> None:
    settings = get_settings()
    engine = make_engine(settings.database_url.get_secret_value())
    redis = make_redis(settings)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as db:
            await service.run_daily(db, redis, utcnow())
    finally:
        await redis.aclose()
        await engine.dispose()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(main())
