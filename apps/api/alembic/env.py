import asyncio
from logging.config import fileConfig

import alembic_postgresql_enum  # noqa: F401  (teaches autogenerate to create and change ENUM types)
from alembic import context
from sqlalchemy.ext.asyncio import create_async_engine

# Import each module's models here as they are created, so autogenerate sees them.
import app.modules.admin.models
import app.modules.ai_audio.models
import app.modules.auth.models
import app.modules.billing.models
import app.modules.curriculum.models
import app.modules.decks.models
import app.modules.exams.models
import app.modules.feed.models
import app.modules.quota.models
import app.modules.srs.models  # noqa: F401
from app.core.config import get_settings
from app.core.db import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_offline() -> None:
    context.configure(
        url=get_settings().database_url.get_secret_value(),
        target_metadata=target_metadata,
        literal_binds=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def _run_sync(connection) -> None:  # type: ignore[no-untyped-def]
    context.configure(connection=connection, target_metadata=target_metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


async def run_online() -> None:
    engine = create_async_engine(get_settings().database_url.get_secret_value())
    async with engine.connect() as connection:
        await connection.run_sync(_run_sync)
    await engine.dispose()


if context.is_offline_mode():
    run_offline()
else:
    asyncio.run(run_online())
