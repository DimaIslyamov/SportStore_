# SportStore

## Project Overview

SportStore is a diploma project for an online sporting goods store. Its React
storefront and Manager Dashboard use a Django REST Framework API backed by
PostgreSQL. Customers can browse products, manage a cart, place orders, simulate
payments, and track delivery. Managers maintain the shared catalog, stock,
product images, and order fulfillment.

The verified end-to-end workflow is registration and JWT login → catalog and
variant selection → cart → checkout → Fake Payment → PAID → PROCESSING →
SHIPPED → DELIVERED. Checkout clears the cart and decrements stock. Replaying
checkout or payment with the same idempotency key and payload returns the
recorded result.
The backend calculates prices and totals in PLN and returns them as decimal
strings.

## Technology Stack

| Area | Technologies |
| --- | --- |
| Frontend | React, TypeScript, React Router, Vite, Tailwind CSS, Node.js 24.24.0 |
| Language & Framework | Python 3.13 in Docker, Django 5.2 |
| API & Authentication | Django REST Framework, SimpleJWT |
| Database | PostgreSQL 17, psycopg |
| Infrastructure | Docker Compose, Nginx, Django development server, Gunicorn (WSGI), WhiteNoise, Redis and Celery |
| File Storage | Django FileSystemStorage or Amazon S3 via boto3, with Pillow for image validation |
| API Documentation | drf-spectacular, OpenAPI 3.0.3, Swagger UI |
| Testing & Code Quality | pytest, pytest-django, Ruff |

Dependency constraints are defined in [requirements.txt](requirements.txt) and
[requirements-dev.txt](requirements-dev.txt).

## Features

### Accounts & Authentication

- Custom user model with email-based login and CUSTOMER / MANAGER roles.
- JWT access tokens, rotating refresh tokens, and refresh-token blacklisting on
  logout.
- Customer registration, profile updates, and owner-scoped addresses with a
  default-address option. Public registration always creates a CUSTOMER.

### Product Catalog

- Hierarchical categories, brands, products, variants, and product/variant attributes.
- Public catalog with category, brand, price, and stock filters; text search;
  ordering by name or price; pagination with 12 products per page.
- Manager operations for categories, brands, products, variants, inventory, and product images.
- Variant-level prices and stock quantities; validated multipart image uploads to
  the configured storage backend, metadata updates, and primary-image selection.

### Shopping Cart

- Customer-owned cart with item addition, quantity updates, and removal.
- Adding the same variant increases the existing item's quantity.
- Server-calculated line totals and subtotal. Cart contents do not reserve stock;
  availability is checked again at checkout.

### Orders & Checkout

- Atomic checkout with PostgreSQL row locks, stock validation, stock decrement,
  and cart clearing in one transaction.
- Historical item, price, currency, and shipping-address snapshots.
- Idempotent checkout with stored responses and conflicts for reused keys with
  different payloads.
- Role-aware order visibility and controlled status transitions from PENDING
  through PAID, PROCESSING, SHIPPED, and DELIVERED.
- Customer cancellation of PENDING or PAID orders with stock restored once.

### Payments

- A synchronous fake provider simulates successful and failed payment attempts;
  it does not process real monetary transactions.
- Payment idempotency, owner checks, and server-controlled amount/currency from
  the order.
- Successful payment moves the order to PAID. Manual status changes cannot mark
  an order paid without a matching successful payment.

### API Reliability

- A unified `error` envelope containing `code`, `message`, `details`, and `request_id`.
- A server-generated `X-Request-ID` on responses and structured request/business
  event logging.
- Role permissions, queryset-level ownership checks, and strict input validation
  for business payloads.
- Scoped throttling for registration, login, token refresh, checkout, and
  payment, plus independent Django and JWT signing secrets.
- Automated API, model, service, query-count, transaction, and PostgreSQL
  concurrency tests.

## Project Structure

```text
SportStore_/
├── frontend/             # Energy Lab storefront, Customer account, Manager Dashboard, Nginx
├── demo/                 # Demo catalog manifest and photographs
├── accounts/             # Users, JWT, roles, addresses
├── catalog/              # Catalog, variants, inventory, images, S3 storage
├── cart/                 # Customer carts and item operations
├── orders/               # Checkout, snapshots, idempotency, lifecycle, confirmation task
├── payments/             # Payment attempts and fake provider
├── core/                 # Health, errors, request IDs, logging, shared models and schema
├── config/               # Django settings and root URL configuration
├── tests/                # Root tests for accounts, public catalog, and security
│   ├── cart/
│   ├── catalog_management/
│   ├── checkout/         # Includes idempotency and order confirmation
│   ├── observability/
│   ├── openapi/
│   ├── order_domain/
│   ├── order_lifecycle/
│   └── payments/
├── scripts/              # Catalog importer and development tools
├── manage.py
├── compose.yaml          # Development, async, and isolated validation
├── Dockerfile
├── Makefile
├── .env.example
├── requirements.txt
└── requirements-dev.txt
```

Views coordinate HTTP handling, serializers validate and represent data, services
implement business operations, and queryset helpers prepare optimized reads.
PostgreSQL constraints and transactions enforce data integrity.

In Compose, Nginx serves the compiled React application and falls back to
`index.html` for direct frontend routes. Requests to `/api/` are forwarded to
`django:8000` on the Compose network with their original path and query string.
The browser uses the same origin for the app and API. Django connects to
PostgreSQL over that network. Product image URLs point to Django's published
media origin in Local Demo or directly to the configured S3 bucket.

## Getting Started — Development

### 1. Clone the repository

Use Git and Docker Compose 2.24 or newer. The Make targets require Make.

```bash
git clone https://github.com/DimaIslyamov/SportStore_.git
cd SportStore_
cp .env.example .env
```

### 2. Configure the environment

Edit `.env` before starting the services:

| Variables | Configuration |
| --- | --- |
| `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY` | Replace the placeholders with two independent randomly generated keys |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Set the development database name, user, and a URL-safe password |
| `DATABASE_URL` | For host-based Python commands, match the database credentials and `POSTGRES_HOST_PORT` |
| `DJANGO_ALLOWED_HOSTS` | Keep the supplied localhost values for the default local setup |
| `FRONTEND_HOST_PORT`, `DJANGO_HOST_PORT`, `POSTGRES_HOST_PORT` | Default loopback ports are 8080 for the store, 8000 for Django, and 5433 for PostgreSQL |

Compose overrides `DATABASE_URL` inside the Django container to connect to
`postgres:5432`. The example host connection uses `127.0.0.1:5433`. Keep `.env`
private; it is excluded from Git.

Choose `CATALOG_STORAGE_BACKEND=local` for a credential-free demo. The default
`s3` mode requires `CATALOG_S3_BUCKET`,
`CATALOG_S3_REGION`, and valid credentials resolved through Boto3's standard
credential provider chain. For environment-based credentials, set
`AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`; temporary credentials also require
`AWS_SESSION_TOKEN`. The backend needs `s3:PutObject` and `s3:DeleteObject` access
to the `sportstore/catalog/` prefix. Compose does not provision a bucket.
Unavailable or unconfigured storage can return HTTP 503 for uploads.

For uploaded images, the backend stores an unsigned regional S3 object URL in
`image_url`, which the client fetches directly from S3. These URLs have no
application-set expiry; access depends on the object existing and S3 read
permissions. The application does not generate presigned URLs or proxy private
images, and a SportStore JWT does not authorize S3 downloads.

Use the approved development bucket for S3 Demo. Check that the existing
delivery policy lets the browser read the catalog image URLs. Preserve the AWS
access controls and use a separate database for each storage mode because
stored URLs and object keys refer to the selected backend.

### 3. Start PostgreSQL and build Django

```bash
docker compose up -d --wait postgres
docker compose build django
```

### 4. Apply the existing migrations and start the store

```bash
docker compose run --rm django python manage.py migrate
make up
```

Migrations are included in the repository. A first-time setup uses `migrate`;
generating initial migrations is not part of installation.

### 5. Verify the application

```bash
docker compose ps
curl -fsS http://127.0.0.1:8080/api/v1/health/
docker compose exec django python manage.py check
```

Open the [store](http://127.0.0.1:8080/) and [Swagger UI](http://127.0.0.1:8000/api/docs/).
The proxied health endpoint should return HTTP 200 with
`{"status":"ok","database":"ok"}`. The fresh database starts with an empty
catalog. Register a Customer from the store. To create a Manager, register a
separate account and promote that existing active user:

```bash
docker compose exec django python manage.py promote_manager manager@example.com
```

Replace the example email with the account you registered. Sign in again to
open the [Manager Dashboard](http://127.0.0.1:8080/manager). Django Admin is available
at [http://127.0.0.1:8000/admin/](http://127.0.0.1:8000/admin/); create a technical
administrator with `docker compose exec django python manage.py createsuperuser`
if needed.

Use `make up` for subsequent development starts and `make logs` to follow the
Django logs. `make down` removes the development containers and network,
including optional async containers, and retains the PostgreSQL and catalog
media volumes.
The default project remains `sportstore`.

## Demo Catalog

The demo manifest and photos are in `demo/`, including 24 products and 30 photos.
Once the development services are
healthy and the existing migrations are applied, preview the import with
`make seed-demo`. This validates the files and checks PostgreSQL for catalog and
attribute conflicts. Attribute values for missing products or variants appear
as waiting for catalog records.

For an approved import, register a demo account, promote it with
`docker compose exec django python manage.py promote_manager <email>`, and
configure the storage backend. Run `make seed-demo DEMO_APPLY=1` from a
terminal and enter the Manager credentials when prompted. Use a dedicated demo
database while the importer is running. Existing stock quantities are preserved.

The importer creates catalog records through the Manager API first, then adds
product and variant attributes in a single Django transaction. Matching values
are reused and conflicting values stop the attribute import. The attribute step
uses the same manifest in both storage modes. To preview just that step, run
`docker compose exec -T django python manage.py import_demo_attributes --dry-run`.

### Local Demo without AWS

Use a fresh clone or a dedicated working copy with its own `.env`. Compose loads
the `.env` next to `compose.yaml` into Django through `env_file`, so changing only
the CLI flag `--env-file` still leaves the original service environment file in
use. Set `CATALOG_STORAGE_BACKEND=local`, `DJANGO_DEBUG=True`, and leave the AWS
variables blank. Use a separate Compose project and a fresh database for Local Demo.

```bash
export COMPOSE_PROJECT_NAME=sportstore-local
docker compose up -d --wait postgres
docker compose build django
docker compose run --rm django python manage.py migrate
make up
make seed-demo
```

If the standard ports are in use, set the three host ports
in `.env` before starting. Local image URLs use `http://127.0.0.1:<DJANGO_HOST_PORT>`
by default. Set `CATALOG_LOCAL_MEDIA_ORIGIN` to use another browser-facing HTTP
origin. Keep that origin reachable after import because it is stored with each
photo. Django serves the catalog media only with local development settings and
`DEBUG=True`. The project's `catalog_media` volume persists across restarts.

After the preview, register and promote a Manager in the demo database, then
run `make seed-demo DEMO_APPLY=1`. Open the store on `FRONTEND_HOST_PORT`.

### S3 Demo

Use a separate working copy, project name, and database for S3 Demo. Select
`CATALOG_STORAGE_BACKEND=s3` and fill in the approved development bucket, its
region, and existing credentials in that copy's `.env`. Choose free host ports
and follow the same startup, migration, and `seed-demo` steps. The browser
loads the S3 URLs returned by the API.

### Vite development

With Django running, use the Node version from `frontend/.node-version`.
The development server reads `SPORTSTORE_API_TARGET` and defaults to Django on
`127.0.0.1:8000`. Open the URL printed by Vite.

```bash
cd frontend
npm ci
SPORTSTORE_API_TARGET=http://127.0.0.1:8000 npm run dev
```

## Optional Order Confirmation — Redis and Celery

A successful new checkout attempts to queue an order confirmation after the
transaction commits. The worker uses the console email backend. Replaying a
checkout returns the stored result without another notification. An empty
`CELERY_BROKER_URL` in the development environment disables publication.

```bash
make up-celery
make ps-celery
make logs-celery
```

`make up-celery` waits for healthy PostgreSQL and Redis, then starts Django and
the worker with `redis://redis:6379/0`. The host Redis port defaults to 16379 on
loopback. Redis uses temporary storage. Let queued tasks finish before stopping
it. To return to the default development stack with your `.env` broker setting,
run `make stop-celery` followed by `make up`. `make stop-celery` also stops the
development services started alongside the async profile.

## Isolated Docker Validation

| Setting | Development | Validation |
| --- | --- | --- |
| Services | `postgres`, `django`, `frontend` | `postgres-validation`, `django-validation` |
| Django | Local settings, runserver, source bind mount | Base settings, Gunicorn and WhiteNoise, code and collected static files from the image |
| Host access | Loopback ports 8080 for the store, 8000 for Django, and 5433 for PostgreSQL by default | Loopback port 18023 for Django; PostgreSQL is available within the Compose network |
| Project and volume | `sportstore`, `sportstore_postgres_data` | `sportstore-validation`, `sportstore-validation_validation_postgres_data` |

Generate `.env.validation` once from the repository root. The command creates a
private file, refuses to overwrite an existing one, and generates independent
keys. Keep the file with the new validation project for later starts.

```bash
python3 - <<'PYENV'
import os
import secrets

fd = os.open(".env.validation", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "w", encoding="utf-8") as env_file:
    env_file.write("POSTGRES_DB=sportstore_validation\nPOSTGRES_USER=sportstore_validation\n")
    for name in ("POSTGRES_PASSWORD", "DJANGO_SECRET_KEY", "JWT_SIGNING_KEY"):
        env_file.write(f"{name}={secrets.token_urlsafe(64)}\n")
PYENV
```

Define `dc_validation` in your shell. It selects the validation project and env
file and clears exported variables that could override the validation credentials.
Pass explicit service names when starting the stack. A profile enables its
services alongside unprofiled services in the configuration.

```bash
dc_validation() {
  env -u POSTGRES_DB -u POSTGRES_USER -u POSTGRES_PASSWORD \
      -u DJANGO_SECRET_KEY -u JWT_SIGNING_KEY \
    docker compose --env-file .env.validation -f compose.yaml \
      -p sportstore-validation --profile validation "$@"
}

dc_validation config --quiet
dc_validation build django-validation
dc_validation up -d --wait postgres-validation
dc_validation run --rm --no-deps -T django-validation python manage.py migrate --noinput
dc_validation up -d --wait django-validation
dc_validation ps
curl -fsS http://127.0.0.1:18023/api/v1/health/
curl -fsSI http://127.0.0.1:18023/static/admin/css/base.css
```

The API health response should be `{"status":"ok","database":"ok"}` and the
Admin stylesheet should return HTTP 200. Use `dc_validation logs django-validation`
for the API logs. Stop with `dc_validation stop postgres-validation django-validation`
and resume with `dc_validation start --wait postgres-validation django-validation`.
`dc_validation down` removes the project containers and network and retains the
new validation volume. The legacy validation volume is kept separately for rollback.

## API Documentation

- [Swagger UI](http://127.0.0.1:8000/api/docs/) — interactive API documentation.
- [OpenAPI Schema](http://127.0.0.1:8000/api/schema/) — OpenAPI 3.0.3, YAML by
  default; JSON via `Accept: application/vnd.oai.openapi+json`.
- Business API prefix: `/api/v1/`.

These URLs use the default development port. For isolated validation, use
`127.0.0.1:18023` with the same paths. Swagger UI loads its assets from a CDN.

The API annotations live in `schema.py` inside the relevant apps, with
manager catalog annotations in `catalog/manager_schema.py`. Views import their
schema decorators. `core/schema.py` defines shared response and header annotations.

### Authenticate in Swagger

1. Create a customer with `POST /api/v1/auth/register/`, including `email`,
   `password`, and `password_confirm`.
2. Submit email/password to `POST /api/v1/auth/token/` to obtain `access` and
   `refresh` tokens.
3. Click **Authorize** for `jwtAuth` and paste the **access token only**. Swagger
   adds the `Bearer` prefix to the Authorization header.
4. Use `POST /api/v1/auth/token/refresh/` with the refresh token to obtain a new
   pair. Refresh tokens rotate; save the new pair.

Catalog GET endpoints allow anonymous access. Address, cart, checkout, cancel,
and payment operations require CUSTOMER; catalog writes and order status updates
require MANAGER or a superuser. Customers see their own orders; managers can read
all orders. JWT authentication and role/ownership checks are separate concerns.

Representative endpoints:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/v1/auth/register/` | Register a customer |
| POST | `/api/v1/auth/token/` | Obtain JWT tokens |
| GET | `/api/v1/products/` | Browse, filter, search, and sort products |
| GET | `/api/v1/products/{slug}/` | Read product details and variants |
| GET | `/api/v1/cart/` | Read the customer's cart |
| POST | `/api/v1/cart/items/` | Add a variant with a quantity |
| POST | `/api/v1/orders/checkout/` | Create an order using an owned `address_id` |
| GET | `/api/v1/orders/{id}/` | Read order snapshots and current status |
| POST | `/api/v1/orders/{id}/payments/` | Simulate a payment attempt |

Checkout and payment require an `Idempotency-Key` UUID header, for example
`Idempotency-Key: 7df51125-94b2-4cb8-918b-580220ab413e`. Reuse the same key and
payload when retrying the same operation; generate a **new UUID for every new
attempt**. Checkout replay returns the original HTTP 201 and saved JSON, while
payment replay returns HTTP 200 with the existing payment. Each HTTP request gets
a new Request ID. Payment accepts `outcome: "success"` or `"failed"`, defaulting
to success; the order supplies the amount and currency.

## Testing & Code Quality

The frontend job in [GitHub Actions](.github/workflows/ci.yml) uses the Node
version from `frontend/.node-version`. Reproduce the job locally from the
repository root:

```bash
cd frontend
npm ci
npm run lint
npm run typecheck
npm run build
cd ..
git diff --check
```

With the development Docker services running, execute the checks from the
repository root:

```bash
# Django checks and migration drift check
docker compose exec django python manage.py check
docker compose exec django python manage.py makemigrations --check --dry-run

# Full pytest suite
docker compose exec django python -m pytest -q

# Lint and formatting checks
docker compose exec django python -m ruff check .
docker compose exec django python -m ruff format --check .

# Dependency consistency
docker compose exec django python -m pip check

# Generate and validate OpenAPI; fail on generation warnings
docker compose exec django python manage.py spectacular \
  --file /tmp/sportstore-openapi.yaml --validate --fail-on-warn
```

The generated schema file is inside the container. Tests use a separate
PostgreSQL test database; the configured database user must be able to create it.
The suite covers business workflows, permissions, ownership, snapshots,
transaction rollback, idempotency, query counts, and concurrent operations on
real PostgreSQL. Image tests use fake storage instead of live AWS calls.

The full PostgreSQL regression suite contains **1163 test cases**, including the
Accounts migration tests. Tests live under `tests/` and use the domain directories
listed above. To collect node IDs, use `python -m pytest --collect-only`.
The historical CI run and the local refactoring regression both passed all 1163.
For local parity with CI settings, use `DJANGO_SETTINGS_MODULE=config.settings.base`
with an isolated PostgreSQL instance and a role that can create a test database.

With Make installed, `make docker-check` and `make docker-test` are shortcuts for
the corresponding checks and test command above.

For host-based development, install Python 3.13 and Make, keep PostgreSQL running, and
configure the host `DATABASE_URL` in `.env`:

```bash
python3.13 -m venv .venv
make install
make check
make test
make lint
```

The Makefile uses `.venv/bin/python` by default. `make check` runs Django system
checks and `makemigrations --check --dry-run`; `make test` runs pytest;
`make lint` runs Ruff lint and formatting checks.

## Project Status & Scope

**Diploma MVP.** The store covers catalog browsing, Customer checkout and Fake
Payment, and Manager fulfillment through delivery. The workflow defines separate
GitHub Actions jobs for frontend and backend quality checks. Redis and Celery
support optional order confirmation after checkout.

Manager catalog reads use the public API, which hides inactive records and
products without an active variant. The editor retains the response for an
open form. Image uploads with an uncertain result require a fresh read of the
published image list before retry. The payment provider is simulation-only.
Catalog caching, reviews, wishlists, promotions, real payments, refunds, and
public deployment remain outside the diploma scope.
