from uuid import uuid4

from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction

from core.logging import get_request_id, logger

from .models import Order


class OrderConfirmationError(RuntimeError):
    """Report a notification error without exposing message contents."""


@shared_task(bind=True, name="orders.send_order_confirmation", ignore_result=True)
def send_order_confirmation(self, order_id):
    fields = {"order_id": order_id, "task_id": self.request.id}
    try:
        order = Order.objects.select_related("user").get(pk=order_id)
        sent = send_mail(
            subject=f"SportStore order {order.order_number} placed",
            message=f"We received your order {order.order_number}.",
            from_email=None,
            recipient_list=[order.user.email],
            fail_silently=False,
        )
        if sent != 1:
            raise RuntimeError("The email backend did not handle the message.")
    except Order.DoesNotExist:
        logger.warning(
            "order_confirmation_skipped",
            extra={**fields, "error_code": "ORDER_NOT_FOUND"},
        )
        return
    except Exception as exc:
        logger.error(
            "order_confirmation_failed",
            extra={**fields, "exception_type": type(exc).__name__},
        )
        raise OrderConfirmationError("Order confirmation failed.") from None

    logger.info("order_confirmation_completed", extra=fields)


def enqueue_order_confirmation_on_commit(order_id):
    if not settings.CELERY_BROKER_URL:
        return

    request_id = get_request_id()

    def publish():
        task_id = str(uuid4())
        fields = {
            "order_id": order_id,
            "request_id": request_id,
            "task_id": task_id,
        }
        try:
            send_order_confirmation.apply_async(
                args=[order_id], task_id=task_id, retry=False
            )
        except Exception as exc:
            logger.error(
                "order_confirmation_publish_failed",
                extra={**fields, "exception_type": type(exc).__name__},
            )
            return

        logger.info("order_confirmation_published", extra=fields)

    transaction.on_commit(publish, robust=True)
