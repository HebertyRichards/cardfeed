import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core import health
from app.core.config import Settings, get_settings
from app.core.db import make_engine
from app.core.email import Mailer
from app.core.errors import RequestIdMiddleware, register_error_handlers
from app.core.redis.session import make_redis
from app.core.storage import Storage
from app.modules.admin.router import public_router as changelog_router
from app.modules.admin.router import router as admin_router
from app.modules.ai_audio.chat import ChatModel
from app.modules.ai_audio.router import router as audio_router
from app.modules.ai_audio.speech import make_speech
from app.modules.auth.router import router as auth_router
from app.modules.billing.router import router as billing_router
from app.modules.curriculum.router import router as curriculum_router
from app.modules.decks.router import router as decks_router
from app.modules.exams.router import router as exams_router
from app.modules.feed.router import router as feed_router
from app.modules.moderation.service import Moderator
from app.modules.quota.router import router as quota_router
from app.modules.srs.router import router as srs_router


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    logging.basicConfig(level=logging.INFO)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.settings = settings
        app.state.engine = make_engine(settings.database_url.get_secret_value())
        app.state.sessionmaker = async_sessionmaker(app.state.engine, expire_on_commit=False)
        app.state.redis = make_redis(settings)
        app.state.http = httpx.AsyncClient(timeout=10.0)
        app.state.mailer = Mailer(settings, app.state.http)
        app.state.storage = Storage(settings)
        app.state.chat = ChatModel(settings)
        app.state.moderator = Moderator(app.state.chat, bool(settings.moderation_model))
        app.state.speech = make_speech(settings)
        if settings.environment == "dev":
            await app.state.storage.ensure_bucket()
        try:
            yield
        finally:
            await app.state.chat.aclose()
            await app.state.http.aclose()
            await app.state.redis.aclose()
            await app.state.engine.dispose()

    docs = not settings.is_prod
    app = FastAPI(
        title="cardfeed API",
        version="0.0.0",
        description="cardfeed API",
        lifespan=lifespan,
        docs_url="/docs" if docs else None,
        redoc_url=None,
        openapi_url="/openapi.json" if docs else None,
    )
    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=True,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=["Content-Type", "X-CSRF-Token"],
            expose_headers=["X-Request-ID"],
            max_age=600,
        )
    app.add_middleware(RequestIdMiddleware)
    register_error_handlers(app)
    app.include_router(health.router)
    app.include_router(auth_router)
    app.include_router(curriculum_router)
    app.include_router(srs_router)
    app.include_router(decks_router)
    app.include_router(exams_router)
    app.include_router(feed_router)
    app.include_router(audio_router)
    app.include_router(billing_router)
    app.include_router(admin_router)
    app.include_router(quota_router)
    app.include_router(changelog_router)
    return app
