"""Checks only a real PostgreSQL can make; the rest of the suite runs on SQLite, where enums are plain text.

They run when `TEST_DATABASE_URL` points at a throwaway database already migrated with `alembic upgrade head`
(the CI does both) and are skipped otherwise.
"""

import asyncio
import os

import pytest
from sqlalchemy import Enum, text
from sqlalchemy.ext.asyncio import create_async_engine

import app.main  # noqa: F401  (loads every module's models into the metadata)
from app.core.db import Base

PG_URL = os.environ.get("TEST_DATABASE_URL", "")
pytestmark = pytest.mark.skipif(not PG_URL, reason="needs TEST_DATABASE_URL, a migrated throwaway PostgreSQL")


def _model_enums() -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}
    for table in Base.metadata.tables.values():
        for column in table.columns:
            if isinstance(column.type, Enum) and column.type.name:
                found[column.type.name] = list(column.type.enums)
    return found


async def _database_enums() -> dict[str, list[str]]:
    engine = create_async_engine(PG_URL)
    try:
        async with engine.connect() as conn:
            rows = await conn.execute(
                text(
                    "SELECT t.typname, e.enumlabel FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid "
                    "ORDER BY t.typname, e.enumsortorder"
                )
            )
            found: dict[str, list[str]] = {}
            for name, label in rows:
                found.setdefault(name, []).append(label)
            return found
    finally:
        await engine.dispose()


def test_every_model_enum_matches_the_migrated_database() -> None:
    """A value added to a model enum without a generated migration fails here, not on the first insert in
    production."""
    database = asyncio.run(_database_enums())
    for name, values in _model_enums().items():
        assert database.get(name) == values, name
