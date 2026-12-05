from httpx import AsyncClient
from sqlalchemy import update

from app.core import db as core_db
from app.models import Datasource, UserRole
from tests.conftest import auth_headers, create_user, requires_db
from tests.test_sessions import ask, make_datasource

pytestmark = requires_db


async def test_team_is_visible_only_to_admin(
    client: AsyncClient, admin_headers: dict[str, str], analyst_headers: dict[str, str]
) -> None:
    r = await client.get("/api/users", headers=analyst_headers)
    assert r.status_code == 403

    r = await client.get("/api/users", headers=admin_headers)
    assert r.status_code == 200
    team = r.json()
    assert [m["email"] for m in team] == ["admin@test.kz", "analyst@test.kz"]
    assert team[1] | {"id": None, "created_at": None} == {
        "id": None,
        "email": "analyst@test.kz",
        "role": "analyst",
        "full_name": None,
        "position": None,
        "created_at": None,
        "sessions": 0,
        "questions": 0,
        "last_active_at": None,
    }


async def test_team_counts_sessions_and_questions(
    client: AsyncClient, admin_headers: dict[str, str]
) -> None:
    await create_user("member@test.kz", UserRole.ANALYST)
    member = await auth_headers(client, "member@test.kz")
    datasource_id = await make_datasource()
    session = (
        await client.post("/api/sessions", json={"datasource_id": datasource_id}, headers=member)
    ).json()["id"]
    await ask(client, member, session, "Топ регионов по выручке")
    await ask(client, member, session, "Удали все заказы")

    team = (await client.get("/api/users", headers=admin_headers)).json()
    row = next(m for m in team if m["email"] == "member@test.kz")
    assert row["sessions"] == 1
    assert row["questions"] == 2
    assert row["last_active_at"] is not None


async def test_every_member_sees_the_team_without_activity(
    client: AsyncClient, admin_headers: dict[str, str], analyst_headers: dict[str, str]
) -> None:
    r = await client.get("/api/users/team", headers=analyst_headers)
    assert r.status_code == 200
    team = r.json()
    assert [m["email"] for m in team] == ["admin@test.kz", "analyst@test.kz"]
    assert "questions" not in team[0]


async def test_admin_adds_edits_and_removes_a_member(
    client: AsyncClient, admin_headers: dict[str, str], analyst_headers: dict[str, str]
) -> None:
    body = {
        "email": "New.Member@test.kz",
        "full_name": "Айгерим Сапарова",
        "position": "Маркетолог",
        "password": "temporary-pass-1",
    }
    assert (await client.post("/api/users", json=body, headers=analyst_headers)).status_code == 403
    r = await client.post("/api/users", json=body, headers=admin_headers)
    assert r.status_code == 201, r.text
    member = r.json()
    assert member["email"] == "new.member@test.kz" and member["role"] == "analyst"
    assert (await client.post("/api/users", json=body, headers=admin_headers)).status_code == 409

    # новый сотрудник входит с временным паролем
    login = {"email": "new.member@test.kz", "password": "temporary-pass-1"}
    assert (await client.post("/api/auth/login", json=login)).status_code == 200

    r = await client.patch(
        f"/api/users/{member['id']}",
        json={"position": "Аналитик продаж", "role": "admin"},
        headers=admin_headers,
    )
    assert r.status_code == 200
    assert r.json()["position"] == "Аналитик продаж" and r.json()["role"] == "admin"

    r = await client.delete(f"/api/users/{member['id']}", headers=admin_headers)
    assert r.status_code == 204
    emails = [
        m["email"] for m in (await client.get("/api/users/team", headers=admin_headers)).json()
    ]
    assert "new.member@test.kz" not in emails


async def test_admin_cannot_remove_own_access(
    client: AsyncClient, admin_headers: dict[str, str]
) -> None:
    me = (await client.get("/api/auth/me", headers=admin_headers)).json()
    r = await client.patch(
        f"/api/users/{me['id']}", json={"role": "analyst"}, headers=admin_headers
    )
    assert r.status_code == 400
    assert (await client.delete(f"/api/users/{me['id']}", headers=admin_headers)).status_code == 400
    # имя и должность себе менять можно
    r = await client.patch(
        f"/api/users/{me['id']}", json={"position": "Администратор БД"}, headers=admin_headers
    )
    assert r.status_code == 200


async def test_removed_member_datasources_stay_with_the_team(
    client: AsyncClient, admin_headers: dict[str, str]
) -> None:
    other = await create_user("other-admin@test.kz", UserRole.ADMIN)
    datasource_id = await make_datasource()
    async with core_db.get_sessionmaker()() as db:
        await db.execute(update(Datasource).values(owner_id=other.id))
        await db.commit()
    r = await client.delete(f"/api/users/{other.id}", headers=admin_headers)
    assert r.status_code == 204
    names = [d["id"] for d in (await client.get("/api/datasources", headers=admin_headers)).json()]
    assert datasource_id in names
