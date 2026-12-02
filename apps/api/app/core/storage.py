"""S3-compatible object storage (a Railway bucket in production; R2 or S3 work the same way).

Buckets are private: files reach the browser through short-lived presigned URLs, which also keeps bucket
egress free. Credentials come only from settings.
"""

import asyncio
import logging
from datetime import timedelta

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import Settings
from app.core.error_codes import ErrorCode
from app.core.errors import AppError

logger = logging.getLogger("cardfeed.storage")


class Storage:
    def __init__(self, settings: Settings) -> None:
        self._bucket = settings.s3_bucket
        key, secret = settings.s3_access_key_id, settings.s3_secret_access_key
        if not (self._bucket and settings.s3_endpoint_url and key and secret):
            self._client = None
            return
        self._client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url,
            region_name=settings.s3_region,
            aws_access_key_id=key,
            aws_secret_access_key=secret.get_secret_value(),
            config=Config(
                signature_version="s3v4",
                s3={"addressing_style": settings.s3_addressing_style},
                connect_timeout=5,
                read_timeout=15,
                retries={"max_attempts": 3, "mode": "standard"},  # the first try plus 2 retries
            ),
        )

    @property
    def enabled(self) -> bool:
        return self._client is not None

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        if self._client is None:
            raise AppError(ErrorCode.STORAGE_UNAVAILABLE)
        try:
            await asyncio.to_thread(
                self._client.put_object,
                Bucket=self._bucket,
                Key=key,
                Body=data,
                ContentType=content_type,
                CacheControl="private, max-age=31536000, immutable",
            )
        except (BotoCoreError, ClientError) as exc:
            logger.warning("storage put failed type=%s", type(exc).__name__)
            raise AppError(ErrorCode.STORAGE_UNAVAILABLE) from exc

    async def ensure_bucket(self) -> None:
        """Dev only: the local SeaweedFS from compose.yaml starts without the bucket."""
        if self._client is None:
            return
        try:
            await asyncio.to_thread(self._client.create_bucket, Bucket=self._bucket)
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") not in (
                "BucketAlreadyOwnedByYou",
                "BucketAlreadyExists",
            ):
                logger.warning("storage bucket not created type=%s", type(exc).__name__)
        except BotoCoreError as exc:
            logger.warning("storage bucket not created type=%s", type(exc).__name__)

    def url(self, key: str, ttl: timedelta) -> str:
        """Signed locally, without a network call."""
        if self._client is None:
            raise AppError(ErrorCode.STORAGE_UNAVAILABLE)
        url: str = self._client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self._bucket, "Key": key},
            ExpiresIn=int(ttl.total_seconds()),
        )
        return url
