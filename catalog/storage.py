from dataclasses import dataclass
import logging
import os
from pathlib import Path
import re
from urllib.parse import quote, urlsplit
from uuid import uuid4

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import connection
from rest_framework.exceptions import APIException

from .models import ProductImage

logger = logging.getLogger(__name__)
OBJECT_PREFIX = "sportstore/catalog/"
LOCAL_OBJECT_PREFIX = "sportstore/catalog-local/"
STORAGE_MODE_LOCK_ID = 0x53504F5254494D47


class StorageUnavailable(APIException):
    status_code = 503
    default_detail = "Image storage is temporarily unavailable."
    default_code = "image_storage_unavailable"


@dataclass(frozen=True)
class StoredObject:
    key: str
    url: str


class S3Storage:
    def check_configuration(self):
        bucket = settings.CATALOG_S3_BUCKET
        region = settings.CATALOG_S3_REGION
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", bucket):
            raise StorageUnavailable()
        if not re.fullmatch(r"[a-z]{2}-[a-z]+-\d+", region):
            raise StorageUnavailable()
        return bucket, region

    def _client(self, region):
        import boto3
        from botocore.config import Config

        return boto3.client(
            "s3",
            region_name=region,
            config=Config(
                connect_timeout=3,
                read_timeout=10,
                retries={"mode": "standard", "total_max_attempts": 3},
            ),
        )

    def upload(self, image):
        from botocore.exceptions import BotoCoreError, ClientError

        bucket, region = self.check_configuration()
        key = f"{OBJECT_PREFIX}{uuid4().hex}.{image.extension}"
        try:
            image.file.seek(0)
            self._client(region).put_object(
                Bucket=bucket, Key=key, Body=image.file, ContentType=image.content_type
            )
        except (BotoCoreError, ClientError) as exc:
            logger.error("Catalog image upload failed; key=%s", key)
            raise StorageUnavailable() from exc
        return StoredObject(
            key=key,
            url=f"https://{bucket}.s3.{region}.amazonaws.com/{quote(key, safe='/')}",
        )

    def delete(self, key):
        from botocore.exceptions import BotoCoreError, ClientError

        if not re.fullmatch(
            re.escape(OBJECT_PREFIX) + r"[0-9a-f]{32}\.(jpg|png|webp)", key
        ):
            raise StorageUnavailable()
        bucket, region = self.check_configuration()
        try:
            self._client(region).delete_object(Bucket=bucket, Key=key)
        except (BotoCoreError, ClientError) as exc:
            raise StorageUnavailable() from exc


class LocalStorage:
    def check_configuration(self):
        if not (settings.CATALOG_LOCAL_MEDIA_ENABLED and settings.DEBUG):
            raise StorageUnavailable("Local image storage requires local development.")

        origin = settings.CATALOG_LOCAL_MEDIA_ORIGIN
        try:
            parsed = urlsplit(origin)
            port = parsed.port
        except ValueError:
            raise StorageUnavailable("Invalid local media origin.") from None
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
            or port == 0
        ):
            raise StorageUnavailable("Invalid local media origin.")

        root = Path(settings.MEDIA_ROOT)
        directory = root if root.exists() else root.parent
        if not directory.is_dir() or not os.access(directory, os.W_OK | os.X_OK):
            raise StorageUnavailable("Local image directory is not writable.")
        return FileSystemStorage(
            location=root, base_url=origin.rstrip("/") + settings.MEDIA_URL
        )

    def upload(self, image):
        storage = self.check_configuration()
        key = f"{LOCAL_OBJECT_PREFIX}{uuid4().hex}.{image.extension}"
        try:
            image.file.seek(0)
            key = storage.save(key, image.file)
        except OSError as exc:
            logger.error("Local catalog image upload failed; key=%s", key)
            raise StorageUnavailable() from exc
        return StoredObject(key=key, url=storage.url(key))

    def delete(self, key):
        if not re.fullmatch(
            re.escape(LOCAL_OBJECT_PREFIX)
            + r"[0-9a-f]{32}(?:_[A-Za-z0-9]{7})?\.(jpg|png|webp)",
            key,
        ):
            raise StorageUnavailable()
        try:
            self.check_configuration().delete(key)
        except OSError as exc:
            raise StorageUnavailable() from exc


def get_storage():
    return (
        LocalStorage() if settings.CATALOG_STORAGE_BACKEND == "local" else S3Storage()
    )


def check_storage_database(*, lock=False):
    # Serialize image writes across backend modes. The lock ends at commit.
    if lock:
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [STORAGE_MODE_LOCK_ID])

    local_key = {"storage_key__startswith": LOCAL_OBJECT_PREFIX}
    if settings.CATALOG_STORAGE_BACKEND == "local":
        foreign_images = ProductImage.objects.exclude(**local_key)
    else:
        foreign_images = ProductImage.objects.filter(**local_key)
    if foreign_images.exists():
        raise StorageUnavailable(
            "Use a separate catalog database for this image storage."
        )


def cleanup_object(storage, key):
    if not key:
        return
    try:
        storage.delete(key)
    except Exception:
        logger.error("Catalog image cleanup failed; key=%s", key)
