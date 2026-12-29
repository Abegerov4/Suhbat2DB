"""Режим исследования (DIP-53): условие скрыто от участника, выгрузка без личных данных."""

import csv
import io
from typing import Any

import pytest
from httpx import AsyncClient

from app.models import UserRole
from tests.conftest import auth_headers, create_user, requires_db
from tests.test_sessions import ask, make_datasource

pytestmark = requires_db

Headers = dict[str, str]
QUESTION = "Продажи за прошлый квартал"


async def create(
    client: AsyncClient, headers: Headers, datasource_id: str, **fields: str
) -> dict[str, Any]:
    body = {
        "datasource_id": datasource_id,
        "participant_code": "P01",
        "task_code": "T1",
        "task_text": "Узнайте продажи за прошлый квартал",
        "condition": "A",
    } | fields
    r = await client.post("/api/study/tasks", json=body, headers=headers)
    assert r.status_code == 201, r.text
    task: dict[str, Any] = r.json()
    return task


async def export(client: AsyncClient, headers: Headers) -> tuple[str, list[dict[str, str]]]:
    r = await client.get("/api/study/export", headers=headers)
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    return r.text, list(csv.DictReader(io.StringIO(r.text)))


async def test_pilot_in_both_conditions_and_export(
    client: AsyncClient, admin_headers: Headers
) -> None:
    datasource_id = await make_datasource()
    a = await create(client, admin_headers, datasource_id)
    b = await create(client, admin_headers, datasource_id, task_code="T2", condition="B")

    for task, clarifies in ((a, True), (b, False)):
        url = f"/api/study/sessions/{task['session_id']}"
        view = (await client.post(f"{url}/start", headers=admin_headers)).json()
        assert view["started_at"] and view["finished_at"] is None
        # участнику условие не сообщается ни полем, ни косвенно
        assert not {"condition", "clarify_enabled", "success"} & view.keys()

        events = [t for t, _ in await ask(client, admin_headers, task["session_id"], QUESTION)]
        assert ("clarification" in events) is clarifies

        done = (await client.post(f"{url}/finish", headers=admin_headers)).json()
        assert done["finished_at"]
        assert done["next_session_id"] == (b["session_id"] if task is a else None)

    r = await client.patch(
        f"/api/study/tasks/{b['id']}", json={"success": True}, headers=admin_headers
    )
    assert r.status_code == 200 and r.json()["success"] is True

    text, rows = await export(client, admin_headers)
    assert [(r["participant_code"], r["task_code"], r["condition"]) for r in rows] == [
        ("P01", "T1", "A"),
        ("P01", "T2", "B"),
    ]
    assert [(r["success"], r["turns"], r["clarifications"]) for r in rows] == [
        ("", "1", "1"),
        ("1", "1", "0"),
    ]
    assert all(int(r["time_seconds"]) >= 0 for r in rows)
    # NFR-17: ни email ведущего, ни текста вопросов
    assert "@" not in text and "admin" not in text and QUESTION not in text


async def test_messages_only_between_start_and_finish(
    client: AsyncClient, admin_headers: Headers
) -> None:
    task = await create(client, admin_headers, await make_datasource())
    messages = f"/api/sessions/{task['session_id']}/messages"
    url = f"/api/study/sessions/{task['session_id']}"

    async def rejected() -> None:
        r = await client.post(messages, json={"content": "Вопрос"}, headers=admin_headers)
        assert r.status_code == 409 and r.json()["error"]["code"] == "study_task_closed"

    await rejected()
    assert (await client.post(f"{url}/finish", headers=admin_headers)).status_code == 409

    first = (await client.post(f"{url}/start", headers=admin_headers)).json()
    again = (await client.post(f"{url}/start", headers=admin_headers)).json()
    assert again["started_at"] == first["started_at"]  # обновление страницы время не сбрасывает
    await ask(client, admin_headers, task["session_id"], QUESTION)

    first = (await client.post(f"{url}/finish", headers=admin_headers)).json()
    again = (await client.post(f"{url}/finish", headers=admin_headers)).json()
    assert again["finished_at"] == first["finished_at"]
    await rejected()
    r = await client.post(
        f"/api/sessions/{task['session_id']}/clarify",
        json={"answers": [{"ambiguity_id": "metric", "option_id": "revenue"}]},
        headers=admin_headers,
    )
    assert r.status_code == 409 and r.json()["error"]["code"] == "study_task_closed"


async def test_study_sessions_are_not_in_history(
    client: AsyncClient, admin_headers: Headers
) -> None:
    datasource_id = await make_datasource()
    await create(client, admin_headers, datasource_id)
    r = await client.post(
        "/api/sessions",
        json={"datasource_id": datasource_id, "title": "P01 обычный"},
        headers=admin_headers,
    )
    usual = r.json()["id"]
    listed = (await client.get("/api/sessions", headers=admin_headers)).json()
    assert [s["id"] for s in listed] == [usual]
    r = await client.get("/api/sessions/search", params={"q": "P01"}, headers=admin_headers)
    assert [h["session"]["id"] for h in r.json()] == [usual]


async def test_duplicate_and_delete(client: AsyncClient, admin_headers: Headers) -> None:
    datasource_id = await make_datasource()
    task = await create(client, admin_headers, datasource_id)
    body = {
        "datasource_id": datasource_id,
        "participant_code": "P01",
        "task_code": "T1",
        "task_text": "x",
        "condition": "B",
    }
    r = await client.post("/api/study/tasks", json=body, headers=admin_headers)
    assert r.status_code == 409 and r.json()["error"]["code"] == "study_task_exists"

    # удалить может и другой администратор
    await create_user("second@test.kz", UserRole.ADMIN)
    second = await auth_headers(client, "second@test.kz")
    r = await client.delete(f"/api/study/tasks/{task['id']}", headers=second)
    assert r.status_code == 204
    assert (await client.get("/api/study/tasks", headers=admin_headers)).json() == []
    r = await client.get(f"/api/sessions/{task['session_id']}/messages", headers=admin_headers)
    assert r.status_code == 404
    r = await client.delete(f"/api/study/tasks/{task['id']}", headers=admin_headers)
    assert r.status_code == 404


@pytest.mark.parametrize(
    "fields",
    [{"participant_code": "Айгерим"}, {"participant_code": "P1"}, {"task_code": "T0"},
     {"condition": "C"}, {"task_text": "  "}],
)  # fmt: skip
async def test_only_codes_are_accepted(
    client: AsyncClient, admin_headers: Headers, fields: dict[str, str]
) -> None:
    body = {
        "datasource_id": await make_datasource(),
        "participant_code": "P01",
        "task_code": "T1",
        "task_text": "x",
        "condition": "A",
    } | fields
    r = await client.post("/api/study/tasks", json=body, headers=admin_headers)
    assert r.status_code == 422


async def test_analyst_has_no_access(
    client: AsyncClient, admin_headers: Headers, analyst_headers: Headers
) -> None:
    task = await create(client, admin_headers, await make_datasource())
    for path in ("tasks", "export"):
        r = await client.get(f"/api/study/{path}", headers=analyst_headers)
        assert r.status_code == 403
    r = await client.get(f"/api/study/sessions/{task['session_id']}", headers=analyst_headers)
    assert r.status_code == 404
