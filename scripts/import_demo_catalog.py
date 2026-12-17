"""Validate or import the repository's demo catalog through the local Manager API."""

import argparse
from contextlib import contextmanager
from dataclasses import dataclass, field
from decimal import Decimal
from getpass import getpass
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "demo" / "catalog_manifest.json"
API_ROOT = "http://127.0.0.1:8000/api/v1/"
LOCK_ID = 0x53504F525444454D
SLUG = re.compile(r"[a-z0-9_-]{1,100}")
SKU = re.compile(r"[A-Z0-9][A-Z0-9_-]{0,63}")
PRICE = re.compile(r"[0-9]{1,8}(\.[0-9]{1,2})?")
IMAGE_PATH = re.compile(r"images/[a-z0-9_./-]+")
MAX_INT = 2_147_483_647


class ImportFailure(Exception):
    pass


def require(condition, message):
    if not condition:
        raise ImportFailure(message)


def unique(seen, value, label):
    require(value not in seen, f"Duplicate {label}: {value!r}.")
    seen.add(value)


def text_field(record, key, label, *, maximum=None, blank=False):
    value = record.get(key)
    require(
        isinstance(value, str)
        and value == value.strip()
        and (blank or bool(value))
        and (maximum is None or len(value) <= maximum),
        f"Invalid {key} for {label}.",
    )
    return value


def int_field(record, key, label):
    value = record.get(key)
    require(type(value) is int and 0 <= value <= MAX_INT, f"Invalid {key} for {label}.")
    return value


def records(record, key):
    value = record.get(key)
    require(
        isinstance(value, list) and all(isinstance(item, dict) for item in value),
        f"Expected a list of objects in {key}.",
    )
    return value


def references(manifest, key, name_limit=150):
    seen = set()
    for item in records(manifest, key):
        slug = item.get("slug")
        require(isinstance(slug, str) and SLUG.fullmatch(slug), f"Invalid {key} slug.")
        unique(seen, slug, f"{key} slug")
        text_field(item, "name", slug, maximum=name_limit)
        text_field(item, "description", slug, blank=True)
    return seen


def ordered_categories(categories):
    pending = {item["slug"]: item for item in categories}
    ordered = {}
    while pending:
        previously_pending = len(pending)
        for slug, item in list(pending.items()):
            parent = item.get("parent_slug")
            if parent is None or parent in ordered:
                ordered[slug] = pending.pop(slug)
        require(
            len(pending) < previously_pending,
            "Category tree contains a cycle or unknown parent.",
        )
    return list(ordered.values())


def validate_attributes(record, label):
    attributes = record.get("attributes")
    require(isinstance(attributes, dict), f"Missing attributes mapping for {label}.")
    for name in attributes:
        require(
            bool(name.strip()) and len(name) <= 100, f"Invalid attribute in {label}."
        )
        text_field(attributes, name, label, maximum=255)
    return attributes


def validate_image(item, directory, positions, paths):
    from django.core.files import File
    from rest_framework.exceptions import ValidationError

    from catalog.image_validation import prepare_image

    relative = text_field(item, "file", "image")
    path = PurePosixPath(relative)
    require(
        IMAGE_PATH.fullmatch(relative)
        and path.as_posix() == relative
        and ".." not in path.parts,
        f"Invalid image path: {relative}.",
    )
    absolute = directory / path
    require(
        absolute.resolve().is_relative_to(directory.resolve() / "images"),
        f"Image path leaves the images directory: {relative}.",
    )
    unique(paths, relative, "image path")
    unique(positions, int_field(item, "position", relative), "image position")
    require(type(item.get("is_primary")) is bool, f"Invalid is_primary for {relative}.")
    text_field(item, "alt_text", relative, maximum=255, blank=True)

    try:
        with absolute.open("rb") as file:
            checked = prepare_image(File(file, name=absolute.name))
    except (OSError, ValidationError) as exc:
        raise ImportFailure(f"Image invalid or unreadable: {relative}.") from exc
    suffix = "jpg" if absolute.suffix == ".jpeg" else absolute.suffix.removeprefix(".")
    require(suffix == checked.extension, f"Image extension does not match {relative}.")
    return checked.content_type


def load_manifest(path):
    with path.open(encoding="utf-8") as file:
        manifest = json.load(file)
    require(
        isinstance(manifest, dict)
        and manifest.get("schema_version") == "1.0"
        and manifest.get("currency") == "PLN"
        and manifest.get("synthetic_demo_data") is True,
        "Expected SportStore synthetic demo schema 1.0 with PLN prices.",
    )
    return manifest


def read_manifest(path):
    manifest = load_manifest(path)
    brands = references(manifest, "brands")
    categories = references(manifest, "categories")
    for category in manifest["categories"]:
        parent = category.get("parent_slug")
        require(
            parent is None or isinstance(parent, str) and parent in categories,
            f"Unknown parent for {category['slug']}.",
        )
    manifest["categories"] = ordered_categories(manifest["categories"])
    references(manifest, "products", name_limit=200)

    seen_skus = set()
    seen_images = set()
    for product in manifest["products"]:
        slug = product["slug"]
        require(
            isinstance(product.get("brand_slug"), str)
            and product["brand_slug"] in brands
            and isinstance(product.get("category_slug"), str)
            and product["category_slug"] in categories,
            f"Unknown brand or category for {slug}.",
        )
        validate_attributes(product, slug)
        variants = records(product, "variants")
        require(variants, f"Product {slug} has no variant.")
        for variant in variants:
            sku = variant.get("sku")
            require(
                isinstance(sku, str) and SKU.fullmatch(sku), f"Invalid SKU in {slug}."
            )
            unique(seen_skus, sku, "SKU")
            price = variant.get("price")
            require(
                isinstance(price, str) and PRICE.fullmatch(price),
                f"Invalid decimal price for {sku}.",
            )
            int_field(variant, "quantity", sku)
            validate_attributes(variant, sku)

        images = records(product, "images")
        positions = set()
        for image in images:
            image["content_type"] = validate_image(
                image, path.parent, positions, seen_images
            )
        require(
            sum(image["is_primary"] for image in images) == 1,
            f"Product {slug} must have exactly one primary photo.",
        )

    actual_images = {
        file.relative_to(path.parent).as_posix()
        for file in (path.parent / "images").rglob("*")
        if file.is_file()
    }
    require(
        actual_images == seen_images, "The image directory does not match the manifest."
    )
    return manifest


@dataclass
class Plan:
    brands: dict[str, int | None] = field(default_factory=dict)
    categories: dict[str, int | None] = field(default_factory=dict)
    products: dict[str, int | None] = field(default_factory=dict)
    new_skus: set[str] = field(default_factory=set)
    new_images: set[str] = field(default_factory=set)
    stock_differences: list[str] = field(default_factory=list)

    def needs_writes(self):
        return any(
            pk is None
            for group in (self.brands, self.categories, self.products)
            for pk in group.values()
        ) or bool(self.new_skus or self.new_images)


def matching_record(existing, item, extra):
    if existing is None:
        return None
    require(
        existing.is_active
        and existing.name == item["name"]
        and existing.description == item["description"]
        and all(getattr(existing, field) == value for field, value in extra.items()),
        f"Existing {existing._meta.model_name} {item['slug']} differs. No writes planned.",
    )
    return existing.pk


def image_signature(image):
    return image.position, image.alt_text, image.is_primary


def plan_images(plan, product, existing_images):
    existing_by_position = {}
    for image in existing_images:
        existing_by_position.setdefault(image.position, []).append(image)
    primary_exists = any(image.is_primary for image in existing_images)

    for item in product["images"]:
        existing = existing_by_position.get(item["position"], [])
        if existing:
            require(
                len(existing) == 1
                and existing[0].storage_key
                and image_signature(existing[0])
                == (item["position"], item["alt_text"], item["is_primary"]),
                f"Photo position {item['position']} conflicts for {product['slug']}.",
            )
        else:
            require(
                not (item["is_primary"] and primary_exists),
                f"An existing primary photo would be replaced for {product['slug']}.",
            )
            plan.new_images.add(item["file"])


def build_plan(manifest):
    from catalog.models import Brand, Category, Product, ProductVariant

    plan = Plan()
    brands = Brand.objects.in_bulk(
        [item["slug"] for item in manifest["brands"]], field_name="slug"
    )
    categories = Category.objects.select_related("parent").in_bulk(
        [item["slug"] for item in manifest["categories"]], field_name="slug"
    )
    products = (
        Product.objects.select_related("brand", "category")
        .prefetch_related("images")
        .in_bulk([item["slug"] for item in manifest["products"]], field_name="slug")
    )
    variants = ProductVariant.objects.select_related("inventory").in_bulk(
        [
            item["sku"]
            for product in manifest["products"]
            for item in product["variants"]
        ],
        field_name="sku",
    )

    for brand in manifest["brands"]:
        slug = brand["slug"]
        plan.brands[slug] = matching_record(brands.get(slug), brand, {})

    for category in manifest["categories"]:
        slug = category["slug"]
        existing = categories.get(slug)
        parent = existing.parent.slug if existing and existing.parent else None
        plan.categories[slug] = matching_record(existing, category, {})
        require(
            existing is None or parent == category.get("parent_slug"),
            f"Existing category {slug} has a different parent.",
        )

    for product in manifest["products"]:
        slug = product["slug"]
        existing = products.get(slug)
        product_id = matching_record(
            existing,
            product,
            {
                "brand_id": plan.brands[product["brand_slug"]],
                "category_id": plan.categories[product["category_slug"]],
            },
        )
        plan.products[slug] = product_id

        for item in product["variants"]:
            sku = item["sku"]
            variant = variants.get(sku)
            if variant is None:
                plan.new_skus.add(sku)
                continue
            require(
                variant.product_id == product_id
                and variant.is_active
                and variant.price == Decimal(item["price"]),
                f"Existing SKU {sku} has a different product, price or status.",
            )
            inventory = getattr(variant, "inventory", None)
            current = inventory.quantity if inventory else None
            if current != item["quantity"]:
                plan.stock_differences.append(sku)

        plan_images(plan, product, list(existing.images.all()) if existing else [])

    return plan


@contextmanager
def import_lock():
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_try_advisory_lock(%s)", [LOCK_ID])
        acquired = cursor.fetchone()[0]
    require(acquired, "Another demo importer is running against this database.")
    try:
        yield
    finally:
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_unlock(%s)", [LOCK_ID])


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class ApiFailure(ImportFailure):
    def __init__(self, status, path, request_id, error):
        self.status = status
        details = error.get("details")
        fields = ", ".join(sorted(details)) if isinstance(details, dict) else ""
        message = f"HTTP {status} {path} ({error.get('code', 'HTTP_ERROR')})"
        if fields:
            message += f" fields: {fields}"
        if request_id:
            message += f" [X-Request-ID: {request_id}]"
        super().__init__(message)


class ManagerApi:
    def __init__(self):
        self.opener = build_opener(ProxyHandler({}), NoRedirect())
        self.access = os.environ.get("SPORTSTORE_DEMO_TOKEN")
        self.refresh = None

    def sign_in(self, email):
        if not self.access:
            require(
                sys.stdin.isatty(), "Use a terminal or provide SPORTSTORE_DEMO_TOKEN."
            )
            email = email or input("Manager email: ").strip()
            password = getpass("Manager password: ")
            tokens = self.call(
                "POST",
                "auth/token/",
                200,
                payload={"email": email, "password": password},
            )
            self.access, self.refresh = tokens.get("access"), tokens.get("refresh")
            require(self.access, "The token endpoint did not return an access token.")
        profile = self.call("GET", "users/me/", 200)
        require(profile.get("role") == "MANAGER", "A MANAGER role is required.")

    def call(self, method, path, expected, *, payload=None, multipart=None):
        try:
            return self.send(method, path, expected, payload, multipart)
        except ApiFailure as exc:
            if exc.status != 401 or not self.refresh or path.startswith("auth/"):
                raise

        tokens = self.send(
            "POST", "auth/token/refresh/", 200, {"refresh": self.refresh}, None
        )
        self.access, self.refresh = tokens.get("access"), tokens.get("refresh")
        require(self.access, "Refresh did not return an access token.")
        return self.send(method, path, expected, payload, multipart)

    def send(self, method, path, expected, payload, multipart):
        headers = {"Accept": "application/json"}
        if self.access and not path.startswith("auth/"):
            headers["Authorization"] = f"Bearer {self.access}"
        body = None
        if payload is not None:
            body = json.dumps(payload).encode()
            headers["Content-Type"] = "application/json"
        if multipart is not None:
            body, headers["Content-Type"] = multipart

        request = Request(API_ROOT + path, data=body, headers=headers, method=method)
        try:
            with self.opener.open(request, timeout=45) as response:
                request_id = response.headers.get("X-Request-ID")
                if response.status != expected:
                    raise ApiFailure(response.status, path, request_id, {})
                data = json.load(response)
                require(isinstance(data, dict), f"Unexpected response for {path}.")
                return data
        except HTTPError as exc:
            error = {}
            with exc:
                try:
                    data = json.loads(exc.read(65536))
                    if isinstance(data, dict) and isinstance(data.get("error"), dict):
                        error = data["error"]
                except (ValueError, OSError):
                    pass
            raise ApiFailure(
                exc.code,
                path,
                exc.headers.get("X-Request-ID") or error.get("request_id"),
                error,
            ) from None
        except (URLError, OSError, ValueError):
            raise ImportFailure(
                f"Connection or response error for {method} {path}. "
                "Check the server and run a new preflight before retrying."
            ) from None


def image_multipart(image):
    relative = Path(image["file"])
    boundary = uuid4().hex
    parts = []
    fields = {
        "position": str(image["position"]),
        "is_primary": str(image["is_primary"]).lower(),
        "alt_text": image["alt_text"],
    }
    for key, value in fields.items():
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode()
        )
    parts.extend(
        [
            (
                f'--{boundary}\r\nContent-Disposition: form-data; name="file"; '
                f'filename="{relative.name}"\r\nContent-Type: {image["content_type"]}\r\n\r\n'
            ).encode(),
            (MANIFEST_PATH.parent / relative).read_bytes(),
            f"\r\n--{boundary}--\r\n".encode(),
        ]
    )
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def item_payload(item):
    return {key: item[key] for key in ("slug", "name", "description")}


def apply_plan(api, manifest, plan):
    from catalog.models import ProductImage

    for item in manifest["brands"]:
        slug = item["slug"]
        if plan.brands[slug] is None:
            plan.brands[slug] = api.call(
                "POST", "brands/", 201, payload=item_payload(item)
            )["id"]
            print(f"Created brand {slug}.")

    for item in manifest["categories"]:
        slug = item["slug"]
        if plan.categories[slug] is None:
            payload = {
                **item_payload(item),
                "parent": plan.categories.get(item.get("parent_slug")),
            }
            plan.categories[slug] = api.call(
                "POST", "categories/", 201, payload=payload
            )["id"]
            print(f"Created category {slug}.")

    for item in manifest["products"]:
        slug = item["slug"]
        product_id = plan.products[slug]
        if product_id is None:
            payload = {
                **item_payload(item),
                "brand": plan.brands[item["brand_slug"]],
                "category": plan.categories[item["category_slug"]],
            }
            product_id = api.call("POST", "products/", 201, payload=payload)["id"]
            print(f"Created product {slug}.")

        path = f"products/{product_id}/"
        for variant in item["variants"]:
            sku = variant["sku"]
            if sku not in plan.new_skus:
                continue
            created = api.call(
                "POST",
                path + "variants/",
                201,
                payload={"sku": sku, "price": variant["price"]},
            )
            if variant["quantity"]:
                api.call(
                    "PATCH",
                    path + f"variants/{created['id']}/inventory/",
                    200,
                    payload={"quantity": variant["quantity"]},
                )
            print(f"Created variant {sku} and initialized stock.")

        for image in item["images"]:
            if image["file"] not in plan.new_images:
                continue
            # Recheck just before upload. A primary POST can demote an existing photo.
            existing = ProductImage.objects.filter(product_id=product_id)
            require(
                not existing.filter(position=image["position"]).exists()
                and not (
                    image["is_primary"] and existing.filter(is_primary=True).exists()
                ),
                f"Photos changed during import for {slug}. Review before retrying.",
            )
            api.call("POST", path + "images/", 201, multipart=image_multipart(image))
            print(f"Uploaded {image['file']}.")


def print_manifest_summary(manifest):
    products = manifest["products"]
    variants = [item for product in products for item in product["variants"]]
    images = [item for product in products for item in product["images"]]
    print(
        f"Validated {len(manifest['brands'])} brands, {len(manifest['categories'])} "
        f"categories, {len(products)} products, {len(variants)} variants and {len(images)} photos."
    )
    print(
        f"Photos: {sum(item['is_primary'] for item in images)} primary, "
        f"{sum(not item['is_primary'] for item in images)} additional."
    )
    print(
        f"Attributes retained in the manifest: {sum(len(p['attributes']) for p in products)} "
        f"product values and {sum(len(v['attributes']) for v in variants)} variant values."
    )


def print_plan(plan):
    for name in ("brands", "categories", "products"):
        records_by_slug = getattr(plan, name)
        new_count = sum(pk is None for pk in records_by_slug.values())
        print(
            f"{name.title()}: {new_count} to create, {len(records_by_slug) - new_count} to reuse."
        )
    print(
        f"Variants to create: {len(plan.new_skus)}. Photos to upload: {len(plan.new_images)}."
    )
    if plan.stock_differences:
        print(
            "Existing stock differs and is preserved for: "
            + ", ".join(plan.stock_differences)
        )


def check_import_storage(*, uploading=False):
    from django.conf import settings

    from catalog.storage import StorageUnavailable, check_storage_database, get_storage

    backend = settings.CATALOG_STORAGE_BACKEND
    try:
        check_storage_database()
        if uploading or backend == "local":
            get_storage().check_configuration()
    except StorageUnavailable as exc:
        raise ImportFailure(f"Catalog image storage ({backend}): {exc.detail}") from exc
    print(f"Catalog image storage: {backend}.")


def import_attributes(*, dry_run):
    from django.core.management import CommandError, call_command

    try:
        call_command("import_demo_attributes", dry_run=dry_run)
    except CommandError as exc:
        raise ImportFailure(f"Catalog attributes: {exc}") from exc


def run(args):
    import django

    manifest = read_manifest(MANIFEST_PATH)
    print_manifest_summary(manifest)
    if not (args.check_existing or args.apply):
        print("Offline dry-run complete. No API, database or storage requests.")
        return

    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.local")
    django.setup()
    if not args.apply:
        check_import_storage()
        print_plan(build_plan(manifest))
        import_attributes(dry_run=True)
        print("Database dry-run complete. No writes, JWT requests or storage requests.")
        return

    with import_lock():
        plan = build_plan(manifest)
        check_import_storage(uploading=bool(plan.new_images))
        print_plan(plan)
        import_attributes(dry_run=True)
        if plan.needs_writes():
            api = ManagerApi()
            api.sign_in(args.manager_email)
            apply_plan(api, manifest, plan)
        else:
            print("Catalog already exists. Review any stock differences listed above.")
        import_attributes(dry_run=False)
    print("Import complete.")


def main():
    sys.path.insert(0, str(ROOT))
    from django.core.exceptions import ImproperlyConfigured
    from django.db import DatabaseError

    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--dry-run", action="store_true", help="Validate without writes (default)."
    )
    mode.add_argument(
        "--apply", action="store_true", help="Create catalog records and upload photos."
    )
    parser.add_argument(
        "--check-existing",
        action="store_true",
        help="Read the local database during dry-run.",
    )
    parser.add_argument(
        "--manager-email", help="Manager email for the interactive JWT login."
    )
    args = parser.parse_args()
    if args.check_existing and args.apply:
        parser.error("--apply already checks the database.")
    try:
        run(args)
    except ImportFailure as exc:
        parser.exit(1, f"Import stopped: {exc}\n")
    except (ImproperlyConfigured, DatabaseError):
        parser.exit(
            1, "Import stopped: check the Django settings and database connection.\n"
        )
    except (KeyError, OSError, ValueError):
        parser.exit(1, "Import stopped: check the manifest, files and API response.\n")


if __name__ == "__main__":
    main()
