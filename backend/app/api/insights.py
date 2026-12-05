"""Сводка продаж для «Главной»: фиксированные запросы к источнику только на чтение.

Работает для схемы продаж (как у демо-базы): заказы, позиции, товары, клиенты,
регионы, платежи. Период отсчитывается от последнего заказа в базе, а не от
сегодняшней даты: данные источника могут заканчиваться раньше.
"""

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Query, status

from app.api.datasources import get_or_404
from app.api.deps import CurrentUser, DbSession
from app.core.errors import AppError
from app.core.security import decrypt
from app.models import DatasourceStatus
from app.schemas.api import Insights, InsightsKpi, Share
from app.services.target_db import target_pools
from app.validator.executor import ExecutionError, execute_readonly
from app.validator.limits import Limits

router = APIRouter(prefix="/datasources", tags=["insights"])

REQUIRED = (
    "orders",
    "order_items",
    "products",
    "categories",
    "customers",
    "cities",
    "regions",
    "payments",
    "returns",
)
LIMITS = Limits(max_rows=50, statement_timeout_ms=5000)
# заказ засчитывается в выручку, если не отменён
SOLD = "o.status <> 'cancelled'"


def window(column: str, days: int, previous: bool = False) -> str:
    """Условие «последние N дней до последнего заказа» или предыдущие N дней."""
    if previous:
        return (
            f"{column} > a.t - interval '{2 * days} days' "
            f"AND {column} <= a.t - interval '{days} days'"
        )
    return f"{column} > a.t - interval '{days} days'"


def num(value: Any) -> float:
    return float(value or 0)


@router.get("/{datasource_id}/insights")
async def insights(
    datasource_id: uuid.UUID,
    db: DbSession,
    _: CurrentUser,
    days: Annotated[int, Query(ge=7, le=365)] = 90,
) -> Insights:
    datasource = await get_or_404(db, datasource_id)
    if datasource.status != DatasourceStatus.READY:
        raise AppError(status.HTTP_409_CONFLICT, "not_ready", "Источник ещё не готов")
    pool = await target_pools.get(datasource.id, decrypt(datasource.connection_encrypted))
    a = "a AS (SELECT max(created_at) AS t FROM orders)"

    async with pool.acquire() as conn:

        async def rows(sql: str) -> list[list[Any]]:
            try:
                return (await execute_readonly(sql, conn, LIMITS)).rows
            except ExecutionError as e:
                raise AppError(
                    status.HTTP_422_UNPROCESSABLE_ENTITY, "insights_failed", str(e)
                ) from e

        names = ", ".join(f"'{t}'" for t in REQUIRED)
        found = await rows(
            "SELECT count(*) FROM information_schema.tables "
            f"WHERE table_schema = 'public' AND table_name IN ({names})"
        )
        if found[0][0] < len(REQUIRED):
            return Insights(supported=False, period_days=days)

        [[until, revenue, revenue_prev, orders, orders_prev]] = await rows(
            f"""WITH {a}
            SELECT a.t::date,
                   sum(o.total_amount) FILTER (WHERE {window("o.created_at", days)}),
                   sum(o.total_amount) FILTER (WHERE {window("o.created_at", days, True)}),
                   count(*) FILTER (WHERE {window("o.created_at", days)}),
                   count(*) FILTER (WHERE {window("o.created_at", days, True)})
            FROM orders o, a WHERE {SOLD} GROUP BY a.t"""
        )
        [[customers, customers_prev]] = await rows(
            f"""WITH {a}
            SELECT count(*) FILTER (WHERE {window("c.registered_at", days)}),
                   count(*) FILTER (WHERE {window("c.registered_at", days, True)})
            FROM customers c, a"""
        )
        [[returned, returned_prev]] = await rows(
            f"""WITH {a}
            SELECT sum(r.amount) FILTER (WHERE {window("r.returned_at", days)}),
                   sum(r.amount) FILTER (WHERE {window("r.returned_at", days, True)})
            FROM returns r, a"""
        )
        monthly = await rows(
            f"""WITH {a}
            SELECT to_char(date_trunc('month', o.created_at), 'YYYY-MM'), sum(o.total_amount)
            FROM orders o, a
            WHERE {SOLD} AND o.created_at > date_trunc('month', a.t) - interval '11 months'
            GROUP BY 1 ORDER BY 1"""
        )
        products = await rows(
            f"""WITH {a}
            SELECT p.name, c.name, sum(i.quantity * i.unit_price), sum(i.quantity)
            FROM order_items i
            JOIN orders o ON o.id = i.order_id
            JOIN products p ON p.id = i.product_id
            JOIN categories c ON c.id = p.category_id, a
            WHERE {SOLD} AND {window("o.created_at", days)}
            GROUP BY p.name, c.name ORDER BY 3 DESC LIMIT 5"""
        )

        async def shares(select: str, joins: str, where: str = "") -> list[Share]:
            data = await rows(
                f"""WITH {a}
                SELECT {select}, sum(o.total_amount) FROM orders o {joins}, a
                WHERE {SOLD} AND {window("o.created_at", days)} {where}
                GROUP BY 1 ORDER BY 2 DESC"""
            )
            return [Share(name=str(n), value=num(v)) for n, v in data]

        categories = [
            Share(name=str(n), value=num(v))
            for n, v in await rows(
                f"""WITH {a}
                SELECT c.name, sum(i.quantity * i.unit_price)
                FROM order_items i
                JOIN orders o ON o.id = i.order_id
                JOIN products p ON p.id = i.product_id
                JOIN categories c ON c.id = p.category_id, a
                WHERE {SOLD} AND {window("o.created_at", days)}
                GROUP BY 1 ORDER BY 2 DESC"""
            )
        ]
        # регион клиента: где живёт покупатель, а не где работает менеджер
        regions = await shares(
            "r.name",
            "JOIN customers cu ON cu.id = o.customer_id "
            "JOIN cities ci ON ci.id = cu.city_id JOIN regions r ON r.id = ci.region_id",
        )
        channels = await shares("o.channel", "")
        payments = [
            Share(name=str(n), value=num(v))
            for n, v in await rows(
                f"""WITH {a}
                SELECT p.method, sum(p.amount) FROM payments p, a
                WHERE {window("p.paid_at", days)} GROUP BY 1 ORDER BY 2 DESC"""
            )
        ]

    def avg(total: Any, count: Any) -> float:
        return num(total) / count if count else 0.0

    return Insights(
        supported=True,
        period_days=days,
        data_until=until,
        kpi=InsightsKpi(
            revenue=num(revenue),
            revenue_prev=num(revenue_prev),
            orders=orders,
            orders_prev=orders_prev,
            avg_check=avg(revenue, orders),
            avg_check_prev=avg(revenue_prev, orders_prev),
            new_customers=customers,
            new_customers_prev=customers_prev,
            returns=num(returned),
            returns_prev=num(returned_prev),
        ),
        monthly=[Share(name=m, value=num(v)) for m, v in monthly],
        top_products=[
            Share(name=n, value=num(v), group=c, count=int(q)) for n, c, v, q in products
        ],
        categories=categories,
        regions=regions[:8],
        channels=channels,
        payments=payments,
    )
