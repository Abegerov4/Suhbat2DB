"""Сводка продаж: на демо-базе (локально, TEST_DEMO_DB_URL) и на базе другой схемы."""

import os

import pytest
from httpx import AsyncClient

from app.core import db as core_db
from app.core.security import encrypt
from app.models import Datasource, DatasourceStatus, User, UserRole
from tests.conftest import requires_db

pytestmark = requires_db
DEMO_URL = os.environ.get("TEST_DEMO_DB_URL")


async def ready_datasource(url: str) -> str:
    async with core_db.get_sessionmaker()() as db:
        owner = User(email="owner@test.kz", password_hash="x", role=UserRole.ADMIN)
        db.add(owner)
        await db.flush()
        datasource = Datasource(
            owner_id=owner.id,
            name="Источник",
            dialect="postgres",
            connection_encrypted=encrypt(url),
            status=DatasourceStatus.READY,
        )
        db.add(datasource)
        await db.commit()
        return str(datasource.id)


async def test_other_schema_is_not_supported(
    client: AsyncClient, analyst_headers: dict[str, str], target_urls: dict[str, str]
) -> None:
    datasource_id = await ready_datasource(target_urls["reader"])
    r = await client.get(f"/api/datasources/{datasource_id}/insights", headers=analyst_headers)
    assert r.status_code == 200, r.text
    assert r.json()["supported"] is False
    assert r.json()["kpi"] is None


async def test_insights_require_login(client: AsyncClient) -> None:
    r = await client.get("/api/datasources/00000000-0000-0000-0000-000000000000/insights")
    assert r.status_code == 401


@pytest.mark.skipif(not DEMO_URL, reason="TEST_DEMO_DB_URL не задан")
async def test_demo_sales_insights(client: AsyncClient, analyst_headers: dict[str, str]) -> None:
    assert DEMO_URL
    datasource_id = await ready_datasource(DEMO_URL)
    r = await client.get(
        f"/api/datasources/{datasource_id}/insights?days=90", headers=analyst_headers
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["supported"] is True and data["data_until"]
    kpi = data["kpi"]
    assert kpi["revenue"] > 0 and kpi["orders"] > 0
    assert kpi["avg_check"] == pytest.approx(kpi["revenue"] / kpi["orders"])
    assert len(data["monthly"]) == 12
    assert len(data["top_products"]) == 5 and data["top_products"][0]["group"]
    assert {c["name"] for c in data["channels"]} <= {"online", "store"}
    # доли считаются от одной выручки: категории — по позициям, каналы — по заказам
    assert sum(c["value"] for c in data["channels"]) == pytest.approx(kpi["revenue"])
