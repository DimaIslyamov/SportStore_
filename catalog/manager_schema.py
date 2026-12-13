from drf_spectacular.utils import extend_schema, extend_schema_view

from core.schema import (
    AUTH_ERRORS,
    COMMON_ERRORS,
    ERROR_RESPONSES,
    REQUEST_ID_RESPONSE,
)

from .manager_serializers import (
    ImageInputSerializer,
    InventoryInputSerializer,
    InventoryOutputSerializer,
    VariantInputSerializer,
    VariantOutputSerializer,
)
from .product_serializers import ProductImageSerializer

IMAGE_METADATA_SCHEMA = {
    "type": "object",
    "properties": {
        "alt_text": {"type": "string", "maxLength": 255},
        "position": {"type": "integer", "minimum": 0, "maximum": 2147483647},
        "is_primary": {"type": "boolean"},
    },
    "additionalProperties": False,
}


variant_create_schema = extend_schema_view(
    post=extend_schema(
        tags=["Manager Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="variants_create",
        summary="Create a variant with zero inventory",
        description="Requires MANAGER or superuser. product_id identifies the product.",
        request=VariantInputSerializer,
        responses={
            201: VariantOutputSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


variant_update_schema = extend_schema_view(
    patch=extend_schema(
        tags=["Manager Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="variants_update",
        summary="Partially update a product variant",
        description=(
            "Requires MANAGER or superuser. The SKU is immutable. The variant owns "
            "its price and must belong to the product identified by product_id."
        ),
        request=VariantInputSerializer,
        responses={
            200: VariantOutputSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


inventory_schema = extend_schema_view(
    get=extend_schema(
        tags=["Manager Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="inventory_retrieve",
        summary="Get variant inventory",
        description="Requires MANAGER or superuser. The variant must belong to the product.",
        responses={
            200: InventoryOutputSerializer,
            404: ERROR_RESPONSES[404],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
    patch=extend_schema(
        tags=["Manager Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="inventory_update",
        summary="Set the variant's inventory quantity",
        description=(
            "Requires MANAGER or superuser. quantity is required and replaces the "
            "current quantity. Its range is 0 to 2147483647."
        ),
        request=InventoryInputSerializer,
        responses={
            200: InventoryOutputSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


image_create_schema = extend_schema_view(
    post=extend_schema(
        tags=["Manager Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="images_create",
        summary="Upload a product image",
        description=(
            "Requires MANAGER or superuser. Submit the file field as multipart/form-data. "
            "Accepts one static JPEG, PNG, or WebP up to 5 MiB, with up to 6000 pixels "
            "per side and up to 20 million pixels total. "
            "A storage failure returns 503 image_storage_unavailable."
        ),
        request={"multipart/form-data": ImageInputSerializer},
        responses={
            201: ProductImageSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            503: ERROR_RESPONSES[503],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


image_detail_schema = extend_schema_view(
    patch=extend_schema(
        tags=["Manager Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="images_update",
        summary="Update metadata or replace an image",
        description=(
            "Requires MANAGER or superuser. PATCH accepts partial updates and file "
            "is optional. Submit metadata as JSON or form-urlencoded data and use "
            "multipart/form-data to replace the file. Upload limits match those for creation."
        ),
        request={
            "multipart/form-data": ImageInputSerializer,
            "application/json": IMAGE_METADATA_SCHEMA,
            "application/x-www-form-urlencoded": IMAGE_METADATA_SCHEMA,
        },
        responses={
            200: ProductImageSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            503: ERROR_RESPONSES[503],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
    delete=extend_schema(
        tags=["Manager Catalog"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="images_delete",
        summary="Delete an image",
        request=None,
        responses={
            204: None,
            404: ERROR_RESPONSES[404],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)
