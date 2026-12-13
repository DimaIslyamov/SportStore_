from drf_spectacular.utils import (
    OpenApiExample,
    extend_schema,
    extend_schema_view,
)

from core.schema import (
    AUTH_ERRORS,
    COMMON_ERRORS,
    ERROR_RESPONSES,
    REQUEST_ID_RESPONSE,
)

from .serializers import (
    CartItemAddInputSerializer,
    CartItemOutputSerializer,
    CartItemQuantityInputSerializer,
    CartOutputSerializer,
)

cart_schema = extend_schema_view(
    get=extend_schema(
        tags=["Cart"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="cart_retrieve",
        summary="Get your cart",
        description=(
            "Requires CUSTOMER. GET leaves the database unchanged. "
            "If there is no saved cart, id, created_at, and updated_at are null. "
            "The server calculates totals. The cart does not reserve inventory."
        ),
        responses={200: CartOutputSerializer, **AUTH_ERRORS, **COMMON_ERRORS},
    ),
)


cart_item_create_schema = extend_schema_view(
    post=extend_schema(
        tags=["Cart"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="cart_items_create",
        summary="Add a variant or increase the quantity of an existing cart item",
        description=(
            "Requires CUSTOMER. variant is an ID and quantity ranges from 1 to 999. "
            "Returns 201 for a new item or 200 when increasing an existing quantity. "
            "The server sets the price and checks stock again at checkout."
        ),
        request=CartItemAddInputSerializer,
        responses={
            200: CartItemOutputSerializer,
            201: CartItemOutputSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
        examples=[
            OpenApiExample(
                "Add two units of a variant",
                value={"variant": 100, "quantity": 2},
                request_only=True,
            ),
        ],
    ),
)


cart_item_detail_schema = extend_schema_view(
    patch=extend_schema(
        tags=["Cart"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="cart_items_update",
        summary="Set the quantity of your cart item",
        description=(
            "Requires CUSTOMER. quantity is an absolute integer from 1 to 999. "
            "Another user's cart item returns 404."
        ),
        request=CartItemQuantityInputSerializer,
        responses={
            200: CartItemOutputSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
    delete=extend_schema(
        tags=["Cart"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="cart_items_delete",
        summary="Remove your cart item",
        request=None,
        responses={
            204: None,
            404: ERROR_RESPONSES[404],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)
