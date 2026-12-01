from functools import lru_cache
from typing import Annotated, Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime config from environment variables. No defaults for anything that points at a service."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["dev", "test", "prod"] = "prod"
    database_url: SecretStr
    redis_url: SecretStr

    # Browser origins allowed to call the API directly. Empty while the web goes through the BFF
    # (ADR 0004); never "*". Comma-separated in env: CORS_ORIGINS=https://a.example,https://b.example
    cors_origins: Annotated[list[str], NoDecode] = []

    # Public web URL, used to build links in emails (never the Host header).
    web_base_url: str

    # Google sign-in (ADR 0005). Leave empty to turn it off.
    google_client_id: str | None = None
    google_client_secret: SecretStr | None = None
    google_redirect_uri: str | None = None  # the BFF callback, e.g. https://app.example/api/auth/google

    # ADR 0003: one AI provider per deployment, all values from env.
    ai_provider: Literal["groq", "google", "ollama"]
    llm_api_url: str
    llm_model: str
    llm_api_key: SecretStr | None = None  # Ollama runs without a key.

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [o.strip() for o in value.split(",") if o.strip()]
        return value

    @field_validator("cors_origins")
    @classmethod
    def _no_wildcard(cls, value: list[str]) -> list[str]:
        for origin in value:
            allowed = origin.startswith("https://") or origin.startswith("http://127.0.0.1")
            if origin == "*" or not allowed:
                raise ValueError("CORS origins must be explicit https origins (or http://127.0.0.1 in dev)")
        return value

    @property
    def is_prod(self) -> bool:
        return self.environment == "prod"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # values come from env
