"""Text to speech, apart from the text model (ADR 0015). `TTS_PROVIDER=polly` uses Amazon Polly neural
voices; `none` turns voice off and the app runs without new audio.

Callers get None when the provider fails, so they can give the quota unit back and answer 503.
"""

import asyncio
import logging
from typing import Protocol

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.core.breaker import CircuitBreaker
from app.core.config import Settings

logger = logging.getLogger("cardfeed.speech")

# Neural voices per BCP 47 language; a language missing here has no voice yet.
VOICES = {
    "en-US": "Joanna",
    "en-GB": "Amy",
    "es-ES": "Lucia",
    "es-MX": "Mia",
    "es-US": "Lupe",
    "pt-BR": "Camila",
    "pt-PT": "Ines",
    "fr-FR": "Lea",
    "de-DE": "Vicki",
    "it-IT": "Bianca",
}
MAX_CHARACTERS = 3000  # Polly's limit per request is higher; nothing in the app speaks more than this


class Speech(Protocol):
    @property
    def enabled(self) -> bool: ...

    async def synthesize(self, text: str, language: str) -> bytes | None: ...


class NoSpeech:
    enabled = False

    async def synthesize(self, text: str, language: str) -> bytes | None:
        return None


class PollySpeech:
    enabled = True

    def __init__(self, region: str, key: str, secret: str) -> None:
        self._client = boto3.client(
            "polly",
            region_name=region,
            aws_access_key_id=key,
            aws_secret_access_key=secret,
            config=Config(
                connect_timeout=5,
                read_timeout=15,
                retries={"max_attempts": 3, "mode": "standard"},  # the first try plus 2 retries
            ),
        )
        self._breaker = CircuitBreaker()

    async def synthesize(self, text: str, language: str) -> bytes | None:
        voice = VOICES.get(language)
        if voice is None or not text or len(text) > MAX_CHARACTERS:
            logger.warning("speech refused language=%s length=%d", language, len(text))
            return None
        if not self._breaker.allow():
            logger.warning("speech skipped: circuit open")
            return None
        try:
            response = await asyncio.to_thread(
                self._client.synthesize_speech,
                Engine="neural",
                OutputFormat="mp3",
                TextType="text",
                Text=text,
                VoiceId=voice,
                LanguageCode=language,
            )
            data: bytes = await asyncio.to_thread(response["AudioStream"].read)
        except (BotoCoreError, ClientError) as exc:
            logger.warning("speech failed type=%s", type(exc).__name__)
            self._breaker.record(False)
            return None
        self._breaker.record(bool(data))
        return data or None


def make_speech(settings: Settings) -> Speech:
    key, secret = settings.polly_access_key_id, settings.polly_secret_access_key
    if settings.tts_provider == "polly":
        if key and secret is not None:
            return PollySpeech(settings.polly_region, key, secret.get_secret_value())
        logger.warning(
            "TTS_PROVIDER=polly without POLLY_ACCESS_KEY_ID and POLLY_SECRET_ACCESS_KEY: voice is off"
        )
    return NoSpeech()
