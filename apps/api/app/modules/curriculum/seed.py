"""Seeds the starting curriculum: python -m app.modules.curriculum.seed (from apps/api)."""

import asyncio
import json
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.core.db import make_engine
from app.modules.curriculum import service
from app.modules.curriculum.models import Language, Level
from app.modules.curriculum.schemas import CardIn

DATA = Path(__file__).parent / "seed_data"


def load(language: Language) -> dict[Level, list[CardIn]]:
    raw = json.loads((DATA / f"{language}.json").read_text(encoding="utf-8"))
    return {Level(level): [CardIn.model_validate(card) for card in cards] for level, cards in raw.items()}


async def seed_all(db: AsyncSession) -> int:
    added = 0
    for language in Language:
        for level, cards in load(language).items():
            added += await service.seed(db, language, level, cards)
    return added


async def main() -> None:
    engine = make_engine(get_settings().database_url.get_secret_value())
    try:
        async with async_sessionmaker(engine)() as db:
            print(f"{await seed_all(db)} cards added")
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
