from dataclasses import dataclass, field
from pathlib import Path

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, transaction
from django.utils.text import slugify

from catalog.models import (
    Attribute,
    Product,
    ProductAttributeValue,
    ProductVariant,
    VariantAttribute,
)
from scripts.import_demo_catalog import (
    MANIFEST_PATH,
    SKU,
    SLUG,
    ImportFailure,
    load_manifest,
    records,
    require,
    validate_attributes,
)


@dataclass
class ManifestAttributes:
    definitions: dict[str, Attribute] = field(default_factory=dict)
    products: dict[str, dict[str, str]] = field(default_factory=dict)
    variants: dict[str, dict[str, str]] = field(default_factory=dict)
    variant_products: dict[str, str] = field(default_factory=dict)

    def values(self, record, label, model):
        values = {}
        value_field = model._meta.get_field("value")
        for name, value in validate_attributes(record, label).items():
            slug = slugify(name)
            definition = self.definitions.get(slug)
            if definition is None:
                definition = Attribute(name=name, slug=slug, unit="")
                definition.clean_fields()
                self.definitions[slug] = definition
            elif definition.name != name:
                raise CommandError(
                    f"Attribute names {definition.name!r} and {name!r} share slug {slug!r}."
                )
            values[slug] = value_field.clean(value, None)
        return values


def read_attributes(path):
    data = ManifestAttributes()
    for product in records(load_manifest(path), "products"):
        slug = product.get("slug")
        require(isinstance(slug, str) and SLUG.fullmatch(slug), "Invalid product slug.")
        require(slug not in data.products, f"Duplicate product slug {slug!r}.")
        data.products[slug] = data.values(product, slug, ProductAttributeValue)

        for variant in records(product, "variants"):
            sku = variant.get("sku")
            require(
                isinstance(sku, str) and SKU.fullmatch(sku), f"Invalid SKU in {slug}."
            )
            require(sku not in data.variants, f"Duplicate variant SKU {sku!r}.")
            data.variants[sku] = data.values(variant, sku, VariantAttribute)
            data.variant_products[sku] = slug
    return data


@dataclass
class ValuePlan:
    creates: list[tuple[int, str, str]] = field(default_factory=list)
    reused: int = 0
    pending: int = 0

    def summary(self):
        return (
            f"{len(self.creates)} to create, {self.reused} to reuse, "
            f"{self.pending} waiting for catalog records."
        )

    def save(self, model, owner_field, definitions):
        model.objects.bulk_create(
            model(
                **{owner_field: owner_id},
                attribute_id=definitions[slug].pk,
                value=value,
            )
            for owner_id, slug, value in self.creates
        )


def records_for_import(model, dry_run):
    records = model.objects.all()
    return records if dry_run else records.order_by("pk").select_for_update()


def plan_values(model, owner_field, owners, expected, definitions, dry_run):
    plan = ValuePlan()
    stored = {
        (owner_id, attribute_id): value
        for owner_id, attribute_id, value in records_for_import(model, dry_run)
        .filter(
            **{f"{owner_field}__in": [owner.pk for owner in owners.values()]},
            attribute_id__in=[item.pk for item in definitions.values() if item.pk],
        )
        .values_list(owner_field, "attribute_id", "value")
    }

    for identifier, values in expected.items():
        owner = owners.get(identifier)
        if owner is None:
            plan.pending += len(values)
            continue

        for slug, value in values.items():
            definition = definitions[slug]
            key = (owner.pk, definition.pk)
            if key not in stored:
                plan.creates.append((owner.pk, slug, value))
            elif stored[key] == value:
                plan.reused += 1
            else:
                raise CommandError(
                    f"{identifier}: attribute {slug!r} already has a different value."
                )
    return plan


class Command(BaseCommand):
    help = "Import demo product and variant attributes from the catalog manifest."

    def add_arguments(self, parser):
        parser.add_argument("--manifest", type=Path, default=MANIFEST_PATH)
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **options):
        try:
            data = read_attributes(options["manifest"])
            if options["dry_run"]:
                self.process(data, dry_run=True)
            else:
                with transaction.atomic():
                    self.process(data, dry_run=False)
        except (ImportFailure, ValidationError, OSError, ValueError) as exc:
            raise CommandError(f"Invalid demo attribute manifest: {exc}") from exc
        except IntegrityError as exc:
            raise CommandError(
                "Demo attribute write conflicted with the database. Run a fresh dry-run."
            ) from exc

    def process(self, data, *, dry_run):
        products = records_for_import(Product, dry_run).in_bulk(
            data.products, field_name="slug"
        )
        variants = records_for_import(ProductVariant, dry_run).in_bulk(
            data.variants, field_name="sku"
        )
        for sku, variant in variants.items():
            slug = data.variant_products[sku]
            expected_product = products.get(slug)
            if expected_product is None or variant.product_id != expected_product.pk:
                raise CommandError(
                    f"SKU {sku!r} belongs to a different product than {slug!r}."
                )

        missing_products = data.products.keys() - products.keys()
        missing_variants = data.variants.keys() - variants.keys()
        if not dry_run and (missing_products or missing_variants):
            missing = []
            if missing_products:
                missing.append(f"product {min(missing_products)!r}")
            if missing_variants:
                missing.append(f"SKU {min(missing_variants)!r}")
            raise CommandError(
                f"Catalog records are missing ({', '.join(missing)}). Import the catalog first."
            )

        existing = records_for_import(Attribute, dry_run).in_bulk(
            data.definitions, field_name="slug"
        )
        for slug, attribute in existing.items():
            if attribute.name != data.definitions[slug].name or attribute.unit:
                raise CommandError(
                    f"Attribute {slug!r} already has a different definition."
                )
        definitions = {**data.definitions, **existing}
        new_definitions = [item for item in definitions.values() if item.pk is None]
        product_plan = plan_values(
            ProductAttributeValue,
            "product_id",
            products,
            data.products,
            definitions,
            dry_run,
        )
        variant_plan = plan_values(
            VariantAttribute,
            "variant_id",
            variants,
            data.variants,
            definitions,
            dry_run,
        )

        if not dry_run:
            Attribute.objects.bulk_create(new_definitions)
            product_plan.save(ProductAttributeValue, "product_id", definitions)
            variant_plan.save(VariantAttribute, "variant_id", definitions)

        self.stdout.write(
            f"Attribute definitions: {len(new_definitions)} "
            f"{'to create' if dry_run else 'created'}, {len(existing)} reused."
        )
        if dry_run:
            self.stdout.write(f"Product attribute values: {product_plan.summary()}")
            self.stdout.write(f"Variant attribute values: {variant_plan.summary()}")
            self.stdout.write("Attributes dry-run complete.")
        else:
            self.stdout.write(
                f"Product attribute values: {len(product_plan.creates)} created, "
                f"{product_plan.reused} reused."
            )
            self.stdout.write(
                f"Variant attribute values: {len(variant_plan.creates)} created, "
                f"{variant_plan.reused} reused."
            )
