from drf_spectacular.utils import OpenApiExample, extend_schema, extend_schema_view

from core.schema import (
    AUTH_ERRORS,
    COMMON_ERRORS,
    ERROR_RESPONSES,
    REQUEST_ID_RESPONSE,
    RETRY_AFTER_RESPONSE,
    TokenPairOutputSerializer,
)

from .serializers import (
    AccountTokenRefreshSerializer,
    AddressSerializer,
    EmailTokenObtainPairSerializer,
    LogoutSerializer,
    RegisterSerializer,
    UserProfileSerializer,
)

register_schema = extend_schema_view(
    post=extend_schema(
        tags=["Authentication"],
        operation_id="auth_register",
        summary="Register a customer",
        description=(
            "Creates a CUSTOMER. StrictInputMixin rejects role, is_staff, and other "
            "read-only or unknown fields. The response omits passwords."
            " Throttle scope auth_register: 5 requests per hour per IP address."
        ),
        parameters=[REQUEST_ID_RESPONSE, RETRY_AFTER_RESPONSE],
        request=RegisterSerializer,
        responses={
            201: UserProfileSerializer,
            400: ERROR_RESPONSES[400],
            415: ERROR_RESPONSES[415],
            429: ERROR_RESPONSES[429],
            **COMMON_ERRORS,
        },
        examples=[
            OpenApiExample(
                "Protected role field",
                value={
                    "error": {
                        "code": "VALIDATION_ERROR",
                        "message": "Invalid input.",
                        "details": {"role": ["This field cannot be submitted."]},
                        "request_id": "8f413c8d-2975-4ed3-951f-4a8c875491e2",
                    }
                },
                response_only=True,
                status_codes=[400],
            ),
        ],
    ),
)


token_obtain_schema = extend_schema_view(
    post=extend_schema(
        tags=["Authentication"],
        operation_id="auth_token_create",
        summary="Obtain access and refresh tokens using email and password",
        description="Throttle scope auth_login: 5 requests per minute per IP address.",
        parameters=[REQUEST_ID_RESPONSE, RETRY_AFTER_RESPONSE],
        request=EmailTokenObtainPairSerializer,
        responses={
            200: TokenPairOutputSerializer,
            400: ERROR_RESPONSES[400],
            401: ERROR_RESPONSES[401],
            415: ERROR_RESPONSES[415],
            429: ERROR_RESPONSES[429],
            **COMMON_ERRORS,
        },
    ),
)


token_refresh_schema = extend_schema_view(
    post=extend_schema(
        tags=["Authentication"],
        operation_id="auth_token_refresh",
        summary="Rotate the refresh token and issue a new token pair",
        description=(
            "With ROTATE_REFRESH_TOKENS=True, the response includes access and refresh. "
            "The old refresh token is blacklisted. Store the new refresh token."
            " Throttle scope auth_refresh: 30 requests per minute per IP address."
        ),
        parameters=[REQUEST_ID_RESPONSE, RETRY_AFTER_RESPONSE],
        request=AccountTokenRefreshSerializer,
        responses={
            200: TokenPairOutputSerializer,
            400: ERROR_RESPONSES[400],
            401: ERROR_RESPONSES[401],
            415: ERROR_RESPONSES[415],
            429: ERROR_RESPONSES[429],
            **COMMON_ERRORS,
        },
    ),
)


logout_schema = extend_schema_view(
    post=extend_schema(
        tags=["Authentication"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="auth_logout",
        summary="Blacklist your own refresh token",
        description=(
            "Requires a Bearer access token and the same user's refresh token in JSON. "
            "A 204 response has an empty body. Another user's refresh token returns 403."
        ),
        request=LogoutSerializer,
        responses={
            204: None,
            400: ERROR_RESPONSES[400],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


profile_schema = extend_schema_view(
    get=extend_schema(
        tags=["Users"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="users_me_retrieve",
        summary="Get your profile",
        responses={200: UserProfileSerializer, **AUTH_ERRORS, **COMMON_ERRORS},
    ),
    patch=extend_schema(
        tags=["Users"],
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="users_me_update",
        summary="Partially update your profile",
        description=(
            "Accepts first_name, last_name, and phone. "
            "Rejects email, role, and other read-only or unknown fields."
        ),
        request=UserProfileSerializer,
        responses={
            200: UserProfileSerializer,
            400: ERROR_RESPONSES[400],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)


ADDRESS_DESCRIPTION = (
    "Requires CUSTOMER. Only your own addresses are accessible. "
    "Another user's address ID returns 404. The server sets user and updates "
    "is_default atomically."
)


addresses_schema = extend_schema_view(
    list=extend_schema(
        tags=["Addresses"],
        description=ADDRESS_DESCRIPTION,
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="addresses_list",
        summary="List your addresses without pagination",
        responses={200: AddressSerializer(many=True), **AUTH_ERRORS, **COMMON_ERRORS},
    ),
    create=extend_schema(
        tags=["Addresses"],
        description=ADDRESS_DESCRIPTION,
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="addresses_create",
        request=AddressSerializer,
        responses={
            201: AddressSerializer,
            400: ERROR_RESPONSES[400],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
    retrieve=extend_schema(
        tags=["Addresses"],
        description=ADDRESS_DESCRIPTION,
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="addresses_retrieve",
        responses={
            200: AddressSerializer,
            404: ERROR_RESPONSES[404],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
    partial_update=extend_schema(
        tags=["Addresses"],
        description=ADDRESS_DESCRIPTION,
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="addresses_update",
        request=AddressSerializer,
        responses={
            200: AddressSerializer,
            400: ERROR_RESPONSES[400],
            404: ERROR_RESPONSES[404],
            415: ERROR_RESPONSES[415],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
    destroy=extend_schema(
        tags=["Addresses"],
        description=ADDRESS_DESCRIPTION,
        parameters=[REQUEST_ID_RESPONSE],
        operation_id="addresses_delete",
        request=None,
        responses={
            204: None,
            404: ERROR_RESPONSES[404],
            **AUTH_ERRORS,
            **COMMON_ERRORS,
        },
    ),
)
