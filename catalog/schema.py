from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter,
    extend_schema,
    extend_schema_view,
)

from core.schema import (
    AUTH_ERRORS,
    COMMON_ERRORS,
    ERROR_RESPONSES,
    REQUEST_ID_RESPONSE,
)

from .filters import ProductQuerySerializer
from .manager_serializers import ProductInputSerializer, ProductOutputSerializer
from .product_serializers import ProductDetailSerializer, ProductListSerializer
from .serializers import BrandSerializer, CategorySerializer

category_list_create_schema = extend_schema_view(
    get=extend_schema(
        tags=["Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="categories_list",
        summary="List active categories without pagination",
        responses={
            200: CategorySerializer(many=True),
            401: ERROR_RESPONSES[401],
            **COMMON_ERRORS,
        },
    ),
    post=extend_schema(
        tags=["Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="categories_create",
        summary="Create a category",
        description="Requires MANAGER or superuser. parent is a category ID or null.",
        request=CategorySerializer,
        responses={
            201: CategorySerializer,
            400: ERROR_RESPONSES[400],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


category_detail_schema = extend_schema_view(
    get=extend_schema(
        tags=["Catalog"],
        operation_id="categories_retrieve",
        summary="Get an active category by slug",
        parameters=[
            REQUEST_ID_RESPONSE,
            OpenApiParameter(
                "lookup",
                OpenApiTypes.STR,
                OpenApiParameter.PATH,
                required=True,
                description="Category slug, such as running.",
            ),
        ],
        responses={
            200: CategorySerializer,
            401: ERROR_RESPONSES[401],
            404: ERROR_RESPONSES[404],
            **COMMON_ERRORS,
        },
    ),
    patch=extend_schema(
        tags=["Catalog"],
        operation_id="categories_update",
        summary="Partially update a category by ID",
        description="Requires MANAGER or superuser. The slug is immutable after creation.",
        parameters=[
            REQUEST_ID_RESPONSE,
            OpenApiParameter(
                "lookup",
                OpenApiTypes.STR,
                OpenApiParameter.PATH,
                required=True,
                pattern="^[0-9]+$",
                description="Numeric category ID in the path segment, such as 12.",
            ),
        ],
        request=CategorySerializer,
        responses={
            200: CategorySerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


brand_list_create_schema = extend_schema_view(
    get=extend_schema(
        tags=["Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="brands_list",
        summary="List active brands without pagination",
        responses={
            200: BrandSerializer(many=True),
            401: ERROR_RESPONSES[401],
            **COMMON_ERRORS,
        },
    ),
    post=extend_schema(
        tags=["Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="brands_create",
        summary="Create a brand",
        description="Requires MANAGER or superuser.",
        request=BrandSerializer,
        responses={
            201: BrandSerializer,
            400: ERROR_RESPONSES[400],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


brand_detail_schema = extend_schema_view(
    get=extend_schema(
        tags=["Catalog"],
        operation_id="brands_retrieve",
        summary="Get an active brand by slug",
        parameters=[
            REQUEST_ID_RESPONSE,
            OpenApiParameter(
                "lookup",
                OpenApiTypes.STR,
                OpenApiParameter.PATH,
                required=True,
                description="Brand slug, such as nike.",
            ),
        ],
        responses={
            200: BrandSerializer,
            401: ERROR_RESPONSES[401],
            404: ERROR_RESPONSES[404],
            **COMMON_ERRORS,
        },
    ),
    patch=extend_schema(
        tags=["Catalog"],
        operation_id="brands_update",
        summary="Partially update a brand by ID",
        description="Requires MANAGER or superuser. The slug is immutable after creation.",
        parameters=[
            REQUEST_ID_RESPONSE,
            OpenApiParameter(
                "lookup",
                OpenApiTypes.STR,
                OpenApiParameter.PATH,
                required=True,
                pattern="^[0-9]+$",
                description="Numeric brand ID in the path segment.",
            ),
        ],
        request=BrandSerializer,
        responses={
            200: BrandSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


product_list_create_schema = extend_schema_view(
    get=extend_schema(
        tags=["Catalog"],
        operation_id="products_list",
        summary="Browse the catalog with filtering, search, and pagination",
        description=(
            "Lists active products with an active category, brand, and at least one "
            "active variant. category and brand are slugs. The listed price is the "
            "lowest active variant price. search matches name and description. "
            "ordering accepts name, price, or -price and defaults to name. "
            "min_price must be at most max_price. Each page holds 12 products. "
            "page_size and page=last are unsupported."
        ),
        parameters=[REQUEST_ID_RESPONSE, ProductQuerySerializer],
        responses={
            200: ProductListSerializer(many=True),
            400: ERROR_RESPONSES[400],
            401: ERROR_RESPONSES[401],
            404: ERROR_RESPONSES[404],
            **COMMON_ERRORS,
        },
    ),
    post=extend_schema(
        tags=["Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="products_create",
        summary="Create a product",
        description=(
            "Requires MANAGER or superuser. category and brand are numeric IDs. "
            "Set prices on variants through the variant endpoint."
        ),
        request=ProductInputSerializer,
        responses={
            201: ProductOutputSerializer,
            400: ERROR_RESPONSES[400],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


product_detail_schema = extend_schema_view(
    get=extend_schema(
        tags=["Catalog"],
        operation_id="products_retrieve",
        summary="Get product details by slug",
        parameters=[
            REQUEST_ID_RESPONSE,
            OpenApiParameter(
                "slug",
                OpenApiTypes.STR,
                OpenApiParameter.PATH,
                required=True,
                description="Product slug, such as running-shirt.",
            ),
        ],
        responses={
            200: ProductDetailSerializer,
            401: ERROR_RESPONSES[401],
            404: ERROR_RESPONSES[404],
            **COMMON_ERRORS,
        },
    ),
    patch=extend_schema(
        tags=["Catalog"],
        operation_id="products_update",
        summary="Partially update a product by ID",
        description=(
            "Requires MANAGER or superuser. For PATCH, pass a numeric ID in the "
            "slug path parameter. The product slug is immutable. The manager "
            "response uses category and brand IDs in place of nested objects."
        ),
        parameters=[
            REQUEST_ID_RESPONSE,
            OpenApiParameter(
                "slug",
                OpenApiTypes.STR,
                OpenApiParameter.PATH,
                required=True,
                pattern="^[0-9]+$",
                description="Numeric product ID in the path segment.",
            ),
        ],
        request=ProductInputSerializer,
        responses={
            200: ProductOutputSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)
