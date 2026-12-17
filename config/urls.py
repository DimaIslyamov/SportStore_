from pathlib import Path

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
)

from catalog.storage import LOCAL_OBJECT_PREFIX


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path("api/v1/", include("core.urls")),
    path("api/v1/", include("accounts.urls")),
    path("api/v1/", include("catalog.urls")),
    path("api/v1/cart/", include("cart.urls")),
    path("api/v1/orders/", include("orders.urls")),
]

if settings.CATALOG_LOCAL_MEDIA_ENABLED:
    urlpatterns += static(
        settings.MEDIA_URL + LOCAL_OBJECT_PREFIX,
        document_root=Path(settings.MEDIA_ROOT) / LOCAL_OBJECT_PREFIX,
    )
