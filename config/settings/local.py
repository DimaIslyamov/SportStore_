from .base import *

DEBUG = env.bool("DJANGO_DEBUG", default=True)
CATALOG_LOCAL_MEDIA_ENABLED = DEBUG and CATALOG_STORAGE_BACKEND == "local"

if CATALOG_LOCAL_MEDIA_ENABLED and not CATALOG_LOCAL_MEDIA_ORIGIN:
    CATALOG_LOCAL_MEDIA_ORIGIN = (
        f"http://127.0.0.1:{env.int('DJANGO_HOST_PORT', default=8000)}"
    )
