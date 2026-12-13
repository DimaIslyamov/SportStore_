import json
from contextlib import closing
from unittest.mock import Mock
from uuid import UUID, uuid4

import pytest
from django.db import connection
from kombu.exceptions import OperationalError

from catalog.models import Inventory
from core.logging import JsonFormatter, logger
from orders import idempotency, services, tasks
from orders.models import IdempotencyRecord, Order
from payments.models import Payment
from tests.checkout.test_checkout_idempotency import post, token

pytestmark = pytest.mark.django_db(transaction=True)


@pytest.fixture
def publisher(settings, monkeypatch):
    settings.CELERY_BROKER_URL = "redis://127.0.0.1:1/0"
    publish = Mock()
    monkeypatch.setattr(tasks.send_order_confirmation, "apply_async", publish)
    return publish


@pytest.fixture
def confirmation_events(monkeypatch, caplog):
    monkeypatch.setattr(logger, "propagate", True)

    def entries():
        formatter = JsonFormatter()
        return [
            json.loads(formatter.format(record))
            for record in caplog.records
            if record.name == "sportstore"
            and record.msg.startswith("order_confirmation_")
        ]

    return entries


def test_publish_after_commit_and_only_once_on_replay(
    checkout_factory, publisher, confirmation_events
):
    case = checkout_factory()
    access, key = token(case.user), uuid4()

    def observe_commit(*, args, task_id, retry):
        (order_id,) = args
        assert retry is False and str(UUID(task_id)) == task_id
        assert connection.get_autocommit()
        producer_pid = connection.connection.info.backend_pid
        with closing(connection.copy(alias="order_confirmation_reader")) as reader:
            with reader.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT pg_backend_pid(), o.id, r.status, r.response_status_code
                    FROM orders_order AS o
                    JOIN orders_idempotencyrecord AS r ON r.resource_id = o.id
                    WHERE r.key = %s AND o.id = %s
                    """,
                    [key, order_id],
                )
                reader_pid, visible_id, record_status, code = cursor.fetchone()
        assert reader_pid != producer_pid
        assert (visible_id, record_status, code) == (order_id, "COMPLETED", 201)

    publisher.side_effect = observe_commit
    created = post(access, key, case.address.pk)
    replay = post(access, key, case.address.pk)
    conflict = post(access, key, case.address.pk + 1)

    assert created.status_code == replay.status_code == 201
    assert replay.json() == created.json()
    assert conflict.status_code == 409
    assert conflict.json()["error"]["code"] == "IDEMPOTENCY_KEY_REUSED"
    publisher.assert_called_once()
    (event,) = confirmation_events()
    assert event["event"] == "order_confirmation_published"
    assert event["order_id"] == created.json()["id"]
    assert event["task_id"] == publisher.call_args.kwargs["task_id"]
    assert event["request_id"] == created.headers["X-Request-ID"]
    assert replay.headers["X-Request-ID"] != event["request_id"]


def test_rollback_discards_a_registered_callback(
    checkout_factory, checkout_state, publisher, monkeypatch, confirmation_events
):
    case = checkout_factory()
    access, key = token(case.user), uuid4()
    before = checkout_state()
    original_enqueue = idempotency.enqueue_order_confirmation_on_commit
    registrations = []

    def enqueue_then_fail(order_id):
        pending = len(connection.run_on_commit)
        original_enqueue(order_id)
        registrations.append(len(connection.run_on_commit) - pending)
        raise RuntimeError("Injected rollback after registration.")

    monkeypatch.setattr(
        idempotency, "enqueue_order_confirmation_on_commit", enqueue_then_fail
    )
    failed = post(access, key, case.address.pk)

    assert failed.status_code == 500
    assert registrations == [1]
    publisher.assert_not_called()
    assert not confirmation_events()
    assert checkout_state() == before
    record = IdempotencyRecord.objects.get(key=key)
    assert record.status == IdempotencyRecord.Status.PROCESSING
    assert record.resource_id is None


@pytest.mark.parametrize("failure", ["validation", "stock"])
def test_checkout_failures_do_not_publish(checkout_factory, publisher, failure):
    case = checkout_factory()
    key = uuid4()
    address_id = case.address.pk
    if failure == "validation":
        address_id = 0
    else:
        Inventory.objects.filter(variant=case.variants[0]).update(quantity=0)

    result = post(token(case.user), key, address_id)

    if failure == "validation":
        assert result.status_code == 400
        assert not IdempotencyRecord.objects.filter(key=key).exists()
    else:
        assert result.status_code == 409
        assert result.json()["error"]["code"] == "OUT_OF_STOCK"
        assert IdempotencyRecord.objects.get(key=key).status == "FAILED"
    publisher.assert_not_called()
    assert not Order.objects.exists()


def test_broker_failure_preserves_created_order_and_replay(
    checkout_factory, checkout_state, publisher, confirmation_events
):
    case = checkout_factory(quantities=(2,))
    access, key = token(case.user), uuid4()
    marker = "secret@example.invalid should never be logged"
    publisher.side_effect = OperationalError(marker)

    created = post(access, key, case.address.pk)
    assert created.status_code == 201
    body = created.json()
    record = IdempotencyRecord.objects.get(key=key)
    assert record.status == "COMPLETED" and record.resource_id == body["id"]
    assert record.response_body == body and record.response_status_code == 201
    assert Order.objects.get(pk=body["id"]).status == Order.Status.PENDING
    assert Inventory.objects.get(variant=case.variants[0]).quantity == 8
    after = checkout_state()
    replay = post(access, key, case.address.pk)
    assert replay.status_code == 201 and replay.json() == body
    assert checkout_state() == after
    publisher.assert_called_once()

    (event,) = confirmation_events()
    assert event["event"] == "order_confirmation_publish_failed"
    assert event["order_id"] == body["id"]
    assert event["request_id"] == created.headers["X-Request-ID"]
    assert event["task_id"] == publisher.call_args.kwargs["task_id"]
    assert event["exception_type"] == "OperationalError"
    assert marker not in json.dumps(event)


def test_suite_disables_producer_even_for_a_committed_checkout(
    checkout_factory, monkeypatch, settings
):
    assert settings.CELERY_BROKER_URL == ""
    case = checkout_factory()
    publish = Mock()
    monkeypatch.setattr(tasks.send_order_confirmation, "apply_async", publish)

    assert post(token(case.user), uuid4(), case.address.pk).status_code == 201
    publish.assert_not_called()


def test_worker_renders_confirmation_without_mutating_business_data(
    checkout_factory, checkout_state, confirmation_events, mailoutbox
):
    case = checkout_factory()
    order = services.checkout(user=case.user, address_id=case.address.pk)
    before = checkout_state()
    task_id = str(uuid4())

    result = tasks.send_order_confirmation.apply(args=[order.pk], task_id=task_id)

    assert result.successful()
    (message,) = mailoutbox
    assert message.to == [case.user.email]
    assert order.order_number in message.subject and order.order_number in message.body
    (event,) = confirmation_events()
    assert event["event"] == "order_confirmation_completed"
    assert event["request_id"] == "-"
    assert event["order_id"] == order.pk and event["task_id"] == task_id
    assert case.user.email not in json.dumps(event)
    assert checkout_state() == before and not Payment.objects.exists()


def test_worker_skips_missing_order(confirmation_events, mailoutbox):
    task_id = str(uuid4())

    result = tasks.send_order_confirmation.apply(args=[999999], task_id=task_id)

    assert result.successful() and not mailoutbox
    (event,) = confirmation_events()
    assert event["event"] == "order_confirmation_skipped"
    assert event["error_code"] == "ORDER_NOT_FOUND"
    assert event["order_id"] == 999999 and event["task_id"] == task_id


def test_worker_failure_is_sanitized_and_does_not_retry(
    checkout_factory, checkout_state, confirmation_events, monkeypatch
):
    case = checkout_factory()
    order = services.checkout(user=case.user, address_id=case.address.pk)
    before = checkout_state()
    destination = "private@example.invalid"
    send = Mock(side_effect=RuntimeError(destination))
    retry = Mock()
    monkeypatch.setattr(tasks, "send_mail", send)
    monkeypatch.setattr(tasks.send_order_confirmation, "retry", retry)
    task_id = str(uuid4())

    with pytest.raises(
        tasks.OrderConfirmationError, match=r"^Order confirmation failed\.$"
    ):
        tasks.send_order_confirmation.apply(
            args=[order.pk], task_id=task_id, throw=True
        )

    send.assert_called_once()
    retry.assert_not_called()
    (event,) = confirmation_events()
    assert event["event"] == "order_confirmation_failed"
    assert event["exception_type"] == "RuntimeError"
    assert event["order_id"] == order.pk and event["task_id"] == task_id
    assert destination not in json.dumps(event)
    assert checkout_state() == before and not Payment.objects.exists()


def test_structured_logging_drops_non_uuid_task_id(confirmation_events):
    logger.info(
        "order_confirmation_completed", extra={"task_id": "x" * 36, "order_id": 1}
    )

    (event,) = confirmation_events()
    assert event["event"] == "order_confirmation_completed" and event["order_id"] == 1
    assert "task_id" not in event
