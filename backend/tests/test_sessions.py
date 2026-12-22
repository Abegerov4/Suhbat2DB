import uuid
from collections.abc import AsyncIterator
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.agent.fake import FakeAgentRunner
from app.agent.runner import RunContext
from app.api.deps import get_runner
from app.api.sessions import snippet
from app.core import db as core_db
from app.core.security import encrypt
from app.main import app
from app.models import (
    ChatSession,
    Datasource,
    DatasourceStatus,
    Message,
    MessageRole,
    QueryLog,
    QueryStatus,
    User,
    UserRole,
)
from app.schemas.agent import AgentEvent, ClarificationAnswer, ClarificationRequest
from app.services import chat
from tests.conftest import auth_headers, create_user, parse_sse, requires_db

pytestmark = requires_db


async def make_datasource(status: DatasourceStatus = DatasourceStatus.READY) -> str:
    async with core_db.get_sessionmaker()() as db:
        owner = await db.scalar(select(User).where(User.role == UserRole.ADMIN))
        if owner is None:
            owner = User(email="owner@test.kz", password_hash="x", role=UserRole.ADMIN)
            db.add(owner)
            await db.flush()
        datasource = Datasource(
            owner_id=owner.id,
            name="Демо",
            dialect="postgres",
            connection_encrypted=encrypt("postgresql://r:p@h/d"),
            status=status,
        )
        db.add(datasource)
        await db.commit()
        return str(datasource.id)


@pytest.fixture
async def session_id(client: AsyncClient, analyst_headers: dict[str, str]) -> str:
    datasource_id = await make_datasource()
    r = await client.post(
        "/api/sessions", json={"datasource_id": datasource_id}, headers=analyst_headers
    )
    assert r.status_code == 201
    assert r.json()["title"] == "Новый диалог"
    return str(r.json()["id"])


async def ask(
    client: AsyncClient, headers: dict[str, str], session_id: str, content: str
) -> list[tuple[str, Any]]:
    r = await client.post(
        f"/api/sessions/{session_id}/messages", json={"content": content}, headers=headers
    )
    assert r.status_code == 200, r.text
    assert r.headers["content-type"].startswith("text/event-stream")
    return parse_sse(r.text)


async def test_answer_stream_and_history(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    events = await ask(client, analyst_headers, session_id, "Топ регионов по выручке")
    types = [t for t, _ in events]
    assert types[-1] == "done"
    assert types.count("validation") == 5
    assert {"step", "sql", "result", "answer", "chart"} <= set(types)
    done = events[-1][1]
    assert done["awaiting_clarification"] is False
    assert done["message_id"]

    messages = (
        await client.get(f"/api/sessions/{session_id}/messages", headers=analyst_headers)
    ).json()
    assert [m["role"] for m in messages] == ["user", "assistant"]
    answer = messages[1]
    assert answer["id"] == done["message_id"]
    assert answer["sql"].startswith("SELECT")
    assert answer["validation_report"]["passed"] is True
    assert answer["result"]["row_count"] == 5
    assert answer["chart_spec"]["type"] == "bar"
    assert "Алматы" in answer["content"]

    [session] = (await client.get("/api/sessions", headers=analyst_headers)).json()
    assert session["title"] == "Топ регионов по выручке"

    async with core_db.get_sessionmaker()() as db:
        log = await db.scalar(select(QueryLog))
    assert log is not None and log.status == QueryStatus.OK and log.row_count == 5


async def test_study_condition_without_clarification(
    client: AsyncClient, analyst_headers: dict[str, str]
) -> None:
    """DIP-50: сессия с clarify_enabled=false отвечает на неоднозначный вопрос без уточнения."""
    datasource_id = await make_datasource()
    r = await client.post(
        "/api/sessions",
        json={"datasource_id": datasource_id, "clarify_enabled": False},
        headers=analyst_headers,
    )
    assert r.status_code == 201 and r.json()["clarify_enabled"] is False
    events = await ask(client, analyst_headers, str(r.json()["id"]), "Продажи за прошлый квартал")
    types = [t for t, _ in events]
    assert "clarification" not in types and "result" in types
    assert events[-1][1]["awaiting_clarification"] is False

    [session] = (await client.get("/api/sessions", headers=analyst_headers)).json()
    assert session["clarify_enabled"] is False


async def test_clarification_flow(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    events = await ask(client, analyst_headers, session_id, "Продажи за прошлый квартал")
    assert [t for t, _ in events][-2:] == ["clarification", "done"]
    assert events[-1][1]["awaiting_clarification"] is True
    clarification = events[-2][1]
    assert [a["id"] for a in clarification["ambiguities"]] == ["metric", "quarter"]

    # пока уточнение не получено, новый вопрос не принимается
    r = await client.post(
        f"/api/sessions/{session_id}/messages", json={"content": "ещё"}, headers=analyst_headers
    )
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "clarification_pending"

    url = f"/api/sessions/{session_id}/clarify"
    bad = {"answers": [{"ambiguity_id": "metric", "option_id": "nope"}]}
    r = await client.post(url, json=bad, headers=analyst_headers)
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "invalid_clarification"

    good = {
        "answers": [
            {"ambiguity_id": "metric", "option_id": "revenue"},
            {"ambiguity_id": "quarter", "free_text": "как в отчёте для совета директоров"},
        ]
    }
    r = await client.post(url, json=good, headers=analyst_headers)
    assert r.status_code == 200
    events = parse_sse(r.text)
    answer = "".join(d["text"] for t, d in events if t == "answer")
    assert "Учтено уточнение: Выручка, как в отчёте для совета директоров" in answer

    messages = (
        await client.get(f"/api/sessions/{session_id}/messages", headers=analyst_headers)
    ).json()
    assert [m["role"] for m in messages] == ["user", "assistant", "user", "assistant"]
    assert messages[1]["clarification"]["ambiguities"][0]["id"] == "metric"
    assert messages[2]["content"] == (
        "Уточнение: продажи → Выручка; квартал → как в отчёте для совета директоров"
    )

    r = await client.post(url, json=good, headers=analyst_headers)
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "no_pending_clarification"


async def test_refusal(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    events = await ask(client, analyst_headers, session_id, "Удали все заказы")
    assert [t for t, _ in events][-2:] == ["error", "done"]
    assert events[-2][1]["code"] == "refused"
    messages = (
        await client.get(f"/api/sessions/{session_id}/messages", headers=analyst_headers)
    ).json()
    assert "только читать" in messages[1]["content"]
    assert messages[1]["error"]["code"] == "refused"  # карточка отказа восстанавливается


class FailingRunner:
    async def run(self, ctx: RunContext, question: str) -> AsyncIterator[AgentEvent]:
        raise RuntimeError("boom")
        yield  # pragma: no cover

    async def resume(
        self,
        ctx: RunContext,
        clarification: ClarificationRequest,
        answers: list[ClarificationAnswer],
    ) -> AsyncIterator[AgentEvent]:
        raise RuntimeError("boom")
        yield  # pragma: no cover


async def test_agent_failure_becomes_error_event(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    app.dependency_overrides[get_runner] = FailingRunner
    events = await ask(client, analyst_headers, session_id, "вопрос")
    assert [t for t, _ in events] == ["error", "done"]
    assert events[0][1]["code"] == "internal_error"
    assert not chat._active_sessions  # сессия освобождена


async def test_busy_session_and_not_ready_datasource(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    chat.acquire_session(uuid.UUID(session_id))
    r = await client.post(
        f"/api/sessions/{session_id}/messages", json={"content": "x"}, headers=analyst_headers
    )
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "session_busy"
    chat.release_session(uuid.UUID(session_id))

    datasource_id = await make_datasource(DatasourceStatus.INDEXING)
    other = (
        await client.post(
            "/api/sessions", json={"datasource_id": datasource_id}, headers=analyst_headers
        )
    ).json()["id"]
    r = await client.post(
        f"/api/sessions/{other}/messages", json={"content": "x"}, headers=analyst_headers
    )
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "datasource_not_ready"


async def test_sessions_are_private(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    await create_user("other@test.kz", UserRole.ANALYST)
    other = await auth_headers(client, "other@test.kz")
    assert (await client.get("/api/sessions", headers=other)).json() == []
    r = await client.get(f"/api/sessions/{session_id}/messages", headers=other)
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "session_not_found"


async def test_feedback(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    await ask(client, analyst_headers, session_id, "Топ регионов")
    user_msg, answer = (
        await client.get(f"/api/sessions/{session_id}/messages", headers=analyst_headers)
    ).json()

    url = f"/api/messages/{answer['id']}/feedback"
    assert (await client.post(url, json={"score": 1}, headers=analyst_headers)).status_code == 204
    r = await client.post(url, json={"score": -1, "comment": "не то"}, headers=analyst_headers)
    assert r.status_code == 204  # повторная оценка заменяет первую

    r = await client.post(url, json={"score": 5}, headers=analyst_headers)
    assert r.status_code == 422
    r = await client.post(
        f"/api/messages/{user_msg['id']}/feedback", json={"score": 1}, headers=analyst_headers
    )
    assert r.status_code == 404  # оценивать можно только ответы ассистента

    await create_user("other@test.kz", UserRole.ANALYST)
    other = await auth_headers(client, "other@test.kz")
    assert (await client.post(url, json={"score": 1}, headers=other)).status_code == 404


async def test_rename_and_pin_keep_the_date(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    other = (
        await client.post(
            "/api/sessions",
            json={"datasource_id": await make_datasource()},
            headers=analyst_headers,
        )
    ).json()["id"]
    before = await client.get("/api/sessions", headers=analyst_headers)
    assert [s["id"] for s in before.json()] == [other, session_id]  # новые выше

    url = f"/api/sessions/{session_id}"
    r = await client.patch(url, json={"title": "  Выручка по регионам  "}, headers=analyst_headers)
    assert r.status_code == 200
    assert r.json()["title"] == "Выручка по регионам" and r.json()["pinned"] is False
    r = await client.patch(url, json={"pinned": True}, headers=analyst_headers)
    assert r.json()["pinned"] is True and r.json()["title"] == "Выручка по регионам"

    # закреплённый диалог первый, хотя он старше; переименование не меняет дату
    after = (await client.get("/api/sessions", headers=analyst_headers)).json()
    assert [s["id"] for s in after] == [session_id, other]
    async with core_db.get_sessionmaker()() as db:
        updated = await db.scalar(
            select(ChatSession.updated_at).where(ChatSession.id == uuid.UUID(session_id))
        )
    assert updated is not None and updated.isoformat() < after[1]["created_at"]

    r = await client.patch(url, json={"title": "   "}, headers=analyst_headers)
    assert r.status_code == 422

    await create_user("other@test.kz", UserRole.ANALYST)
    stranger = await auth_headers(client, "other@test.kz")
    r = await client.patch(url, json={"title": "чужой"}, headers=stranger)
    assert r.status_code == 404


async def test_delete_session(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    await ask(client, analyst_headers, session_id, "Топ регионов")
    forgotten: list[uuid.UUID] = []

    class SpyRunner(FakeAgentRunner):
        async def forget(self, session_id: uuid.UUID) -> None:
            forgotten.append(session_id)

    app.dependency_overrides[get_runner] = SpyRunner
    url = f"/api/sessions/{session_id}"
    try:
        chat.acquire_session(uuid.UUID(session_id))
        r = await client.delete(url, headers=analyst_headers)
        assert r.status_code == 409 and r.json()["error"]["code"] == "session_busy"
        chat.release_session(uuid.UUID(session_id))

        await create_user("other@test.kz", UserRole.ANALYST)
        stranger = await auth_headers(client, "other@test.kz")
        assert (await client.delete(url, headers=stranger)).status_code == 404

        assert (await client.delete(url, headers=analyst_headers)).status_code == 204
    finally:
        app.dependency_overrides.pop(get_runner, None)

    assert forgotten == [uuid.UUID(session_id)]  # чекпоинты графа удаляются вместе с диалогом
    assert (await client.get("/api/sessions", headers=analyst_headers)).json() == []
    r = await client.get(f"{url}/messages", headers=analyst_headers)
    assert r.status_code == 404
    async with core_db.get_sessionmaker()() as db:
        log = await db.scalar(select(QueryLog))
        messages = await db.scalar(select(func.count()).select_from(Message))
    assert log is not None and log.session_id is None  # журнал SQL остаётся для статистики
    assert messages == 0


async def test_delete_stops_a_running_turn(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    sid = uuid.UUID(session_id)
    async with core_db.get_sessionmaker()() as db:
        session = await db.get(ChatSession, sid)
        assert session is not None
        ctx = RunContext(session_id=sid, datasource_id=session.datasource_id, user_id=sid)
    # медленный ход: агент ещё отвечает, когда пользователь удаляет диалог
    chat.acquire_session(sid)
    stream = chat.stream_turn(sid, FakeAgentRunner(delay=0.3).run(ctx, "Топ регионов"))
    await anext(stream)
    assert chat.is_busy(sid)

    r = await client.delete(f"/api/sessions/{session_id}", headers=analyst_headers)
    assert r.status_code == 204
    assert not chat.is_busy(sid)
    assert (await client.get("/api/sessions", headers=analyst_headers)).json() == []
    await stream.aclose()


async def test_search_by_title_and_messages(
    client: AsyncClient, analyst_headers: dict[str, str], session_id: str
) -> None:
    other = (
        await client.post(
            "/api/sessions",
            json={"datasource_id": await make_datasource(), "title": "Средний чек b2b"},
            headers=analyst_headers,
        )
    ).json()["id"]
    async with core_db.get_sessionmaker()() as db:
        db.add_all(
            [
                Message(
                    session_id=uuid.UUID(session_id),
                    role=MessageRole.USER,
                    content="Топ-5 регионов по выручке",
                ),
                Message(
                    session_id=uuid.UUID(session_id),
                    role=MessageRole.ASSISTANT,
                    content="Больше всего выручки принёс Алматы: около 5,43 млрд ₸. "
                    "Далее идут Астана и Шымкент, скидка 100% не учитывалась.",
                ),
            ]
        )
        await db.commit()

    async def search(q: str) -> list[dict[str, Any]]:
        r = await client.get("/api/sessions/search", params={"q": q}, headers=analyst_headers)
        assert r.status_code == 200
        hits: list[dict[str, Any]] = r.json()
        return hits

    by_title = await search("средний ЧЕК")
    assert [h["session"]["id"] for h in by_title] == [other]
    assert by_title[0]["snippet"] is None  # совпало название — фрагмент не нужен

    by_answer = await search("Шымкент")
    assert [h["session"]["id"] for h in by_answer] == [session_id]
    assert "Шымкент" in by_answer[0]["snippet"] and by_answer[0]["snippet"].startswith("…")

    assert [h["session"]["id"] for h in await search("100%")] == [session_id]
    assert await search("1%0") == []  # % из запроса ищется буквально, а не как шаблон
    r = await client.get("/api/sessions/search", params={"q": "а"}, headers=analyst_headers)
    assert r.status_code == 422  # слишком короткий запрос

    await create_user("other@test.kz", UserRole.ANALYST)
    stranger = await auth_headers(client, "other@test.kz")
    r = await client.get("/api/sessions/search", params={"q": "Шымкент"}, headers=stranger)
    assert r.json() == []  # чужие диалоги не ищутся


def test_snippet_cuts_on_word_boundaries() -> None:
    text = "Средний чек составил 518 тыс. ₸, заказов было 12 743, а доля возвратов 5,01%. " * 3
    cut = snippet(text, "возвратов")
    assert cut.startswith("…") and cut.endswith("…")
    words = text.split()
    assert cut[1:].split()[0] in words and cut[:-1].split()[-1] in words
    assert "возвратов" in cut
