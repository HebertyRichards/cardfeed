from decimal import Decimal
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["dev", "test", "prod"] = "prod"
    database_url: SecretStr
    redis_url: SecretStr

    cors_origins: Annotated[list[str], NoDecode] = []

    # Links in emails use this, never the Host header.
    web_base_url: str

    # Email over the Resend HTTP API (SMTP ports are blocked on the host). Empty key: not sent.
    resend_api_key: SecretStr | None = None
    email_from: str | None = None

    # S3-compatible bucket for audio (ADR 0014). In Railway, reference the bucket's BUCKET, ENDPOINT,
    # REGION, ACCESS_KEY_ID and SECRET_ACCESS_KEY. Empty: audio is off.
    s3_bucket: str | None = None
    s3_endpoint_url: str | None = None
    s3_region: str = "auto"
    s3_addressing_style: Literal["virtual", "path"] = "virtual"
    s3_access_key_id: str | None = None
    s3_secret_access_key: SecretStr | None = None

    # Voice (ADR 0003): "polly" needs an IAM key allowed only `polly:SynthesizeSpeech`; "none": voice off.
    tts_provider: Literal["polly", "none"] = "none"
    polly_region: str = "us-east-1"
    polly_access_key_id: str | None = None
    polly_secret_access_key: SecretStr | None = None

    google_client_id: str | None = None
    google_client_secret: SecretStr | None = None
    google_redirect_uri: str | None = None

    ai_provider: Literal["groq", "google", "ollama"]
    llm_api_url: str
    llm_model: str
    # Cheaper model for curriculum drafting and checking (ADR 0008); empty means llm_model.
    llm_draft_model: str | None = None
    llm_api_key: SecretStr | None = None
    # Safety classifier for moderation (ADR 0013) on the same endpoint; empty keeps public text pending.
    moderation_model: str | None = None
    # USD per million tokens, for the AI cost per user in the admin console (step 3.4). Empty: cost unknown.
    llm_input_price: Decimal | None = None
    llm_output_price: Decimal | None = None
    llm_draft_input_price: Decimal | None = None
    llm_draft_output_price: Decimal | None = None

    @field_validator(
        "llm_input_price",
        "llm_output_price",
        "llm_draft_input_price",
        "llm_draft_output_price",
        mode="before",
    )
    @classmethod
    def _empty_price(cls, value: object) -> object:
        return None if value == "" else value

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
    return Settings()
