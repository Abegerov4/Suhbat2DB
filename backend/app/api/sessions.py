import uuid
from typing import Any

from fastapi import APIRouter, Query, Response, status
from fastapi.sse import EventSourceResponse
from sqlalchemy import exists, or_, select, update

from app.agent.runner import RunContext
from app.api.deps import CurrentUser, DbSession, Runner
from app.core.errors import AppError, not_found
from app.models import (
    ChatSession,
    Datasource,
    DatasourceStatus,
    Message,
    MessageRole,
    StudyTask,
    User,
)
from app.schemas.agent import ChartSpec, ClarificationRequest, ErrorEvent, QueryResult
from app.schemas.api import (
    ClarifyRequest,
    MessageCreate,
    MessageOut,
    SessionCreate,
    SessionOut,
    SessionSearchHit,
    SessionUpdate,
)
from app.services.chat import acquire_session, is_busy, stop_and_wait, stop_turn, stream_turn

router = APIRouter(prefix="/sessions", tags=["sessions"])

DEFAULT_TITLE = "Новый диалог"
# Сессии исследования живут на странице «Исследование»: в истории диалогов участник
# увидел бы условие, а ведущий мог бы случайно удалить результат
NOT_STUDY = ~exists().where(StudyTask.session_id == ChatSession.id)
CLARIFICATION_PREFIX = "Уточнение: "  # ответ на уточнение — не новый вопрос (учёт в /stats)

SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
# Ответ возвращается вручную (не генератор-endpoint): проверки выше отдают обычные HTTP-ошибки
SSE_DOC: dict[int | str, dict[str, Any]] = {
    200: {
        "description": "Поток событий агента (CONTRACTS §2)",
        "content": {"text/event-stream": {}},
    }
}


async def own_session(db: DbSession, session_id: uuid.UUID, user: User) -> ChatSession:
    session = await db.get(ChatSession, session_id)
    if session is None or session.user_id != user.id:  # чужие сессии не раскрываются
        raise not_found("session")
    return session


def to_message_out(m: Message) -> MessageOut:
    return MessageOut(
        id=m.id,
        role=m.role,
        content=m.content,
        created_at=m.created_at,
        sql=m.sql,
        validation_report=m.validation_report,
        result=QueryResult.model_validate(m.result_meta) if m.result_meta else None,
        chart_spec=ChartSpec.model_validate(m.chart_spec) if m.chart_spec else None,
        clarification=(
            ClarificationRequest.model_validate(m.clarification) if m.clarification else None
        ),
        error=ErrorEvent.model_validate(m.error) if m.error else None,
        trace_id=m.trace_id,
    )


@router.get("")
async def list_sessions(db: DbSession, user: CurrentUser) -> list[SessionOut]:
    rows = await db.scalars(
        select(ChatSession)
        .where(ChatSession.user_id == user.id, NOT_STUDY)
        .order_by(ChatSession.pinned.desc(), ChatSession.updated_at.desc())
    )
    return [SessionOut.model_validate(s) for s in rows]


SEARCH_LIMIT = 20
SNIPPET_RADIUS = 60  # символов по обе стороны от совпадения


def like_pattern(text: str) -> str:
    """Подстрока для ILIKE: % и _ из запроса пользователя ищутся буквально."""
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def snippet(text: str, query: str) -> str:
    """Фрагмент сообщения вокруг первого совпадения, в одну строку."""
    flat = " ".join(text.split())
    at = flat.lower().find(query.lower())
    if at < 0:
        return flat[: SNIPPET_RADIUS * 2]
    start, end = max(0, at - SNIPPET_RADIUS), at + len(query) + SNIPPET_RADIUS
    # границы фрагмента — по словам, чтобы он не начинался с «…редний чек»
    if start:
        space = flat.find(" ", start, at)
        start = space + 1 if space >= 0 else start
    if end < len(flat):
        space = flat.rfind(" ", at + len(query), end)
        end = space if space >= 0 else end
    return ("…" if start else "") + flat[start:end] + ("…" if end < len(flat) else "")


@router.get("/search")
async def search_sessions(
    db: DbSession,
    user: CurrentUser,
    q: str = Query(min_length=2, max_length=200),
) -> list[SessionSearchHit]:
    """Поиск по названиям диалогов и тексту переписки (вопросы и ответы агента)."""
    query = q.strip()
    pattern = like_pattern(query)
    in_messages = (
        select(Message.id)
        .where(Message.session_id == ChatSession.id, Message.content.ilike(pattern))
        .correlate(ChatSession)
    )
    sessions = (
        await db.scalars(
            select(ChatSession)
            .where(
                ChatSession.user_id == user.id,
                NOT_STUDY,
                or_(ChatSession.title.ilike(pattern), exists(in_messages)),
            )
            .order_by(ChatSession.pinned.desc(), ChatSession.updated_at.desc())
            .limit(SEARCH_LIMIT)
        )
    ).all()
    hits = []
    for session in sessions:
        text = None
        if query.lower() not in session.title.lower():
            text = await db.scalar(
                select(Message.content)
                .where(Message.session_id == session.id, Message.content.ilike(pattern))
                .order_by(Message.created_at)
                .limit(1)
            )
        hits.append(
            SessionSearchHit(
                session=SessionOut.model_validate(session),
                snippet=snippet(text, query) if text else None,
            )
        )
    return hits


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_session(body: SessionCreate, db: DbSession, user: CurrentUser) -> SessionOut:
    datasource = await db.get(Datasource, body.datasource_id)
    if datasource is None:
        raise not_found("datasource")
    session = ChatSession(
        user_id=user.id,
        datasource_id=datasource.id,
        title=body.title or DEFAULT_TITLE,
        clarify_enabled=body.clarify_enabled,
    )
    db.add(session)
    await db.commit()
    return SessionOut.model_validate(session)


@router.patch("/{session_id}")
async def update_session(
    session_id: uuid.UUID, body: SessionUpdate, db: DbSession, user: CurrentUser
) -> SessionOut:
    """Переименовать диалог или закрепить его в избранном."""
    session = await own_session(db, session_id, user)
    values: dict[str, Any] = body.model_dump(exclude_unset=True, exclude_none=True)
    if values:
        # updated_at не трогается: переименованный диалог остаётся в своей дате списка
        await db.execute(
            update(ChatSession)
            .where(ChatSession.id == session.id)
            .values(**values, updated_at=ChatSession.updated_at)
        )
        await db.commit()
        await db.refresh(session)
    return SessionOut.model_validate(session)


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    session_id: uuid.UUID, db: DbSession, user: CurrentUser, runner: Runner
) -> Response:
    """Удалить диалог: сообщения и оценки удаляются каскадом, журнал SQL остаётся.

    Если агент ещё отвечает, ход сначала останавливается: иначе он сохранил бы
    ответ в уже удалённый диалог.
    """
    session = await own_session(db, session_id, user)
    await stop_and_wait(session_id)
    if is_busy(session_id):
        raise AppError(
            status.HTTP_409_CONFLICT, "session_busy", "Агент ещё отвечает в этом диалоге"
        )
    await runner.forget(session_id)
    await db.delete(session)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{session_id}/messages")
async def list_messages(
    session_id: uuid.UUID, db: DbSession, user: CurrentUser
) -> list[MessageOut]:
    await own_session(db, session_id, user)
    rows = await db.scalars(
        select(Message).where(Message.session_id == session_id).order_by(Message.created_at)
    )
    return [to_message_out(m) for m in rows]


@router.post("/{session_id}/messages", responses=SSE_DOC)
async def send_message(
    session_id: uuid.UUID, body: MessageCreate, db: DbSession, user: CurrentUser, runner: Runner
) -> EventSourceResponse:
    session = await own_session(db, session_id, user)
    datasource = await db.get(Datasource, session.datasource_id)
    if datasource is None or datasource.status != DatasourceStatus.READY:
        raise AppError(
            status.HTTP_409_CONFLICT,
            "datasource_not_ready",
            "Источник данных ещё индексируется или недоступен",
        )
    await ensure_study_open(db, session_id)
    if await pending_clarification(db, session_id) is not None:
        raise AppError(
            status.HTTP_409_CONFLICT,
            "clarification_pending",
            "Сначала ответьте на уточняющий вопрос (POST /clarify)",
        )

    acquire_session(session_id)
    question = body.content.strip()
    db.add(Message(session_id=session_id, role=MessageRole.USER, content=question))
    if session.title == DEFAULT_TITLE:
        session.title = question[:80]
    await db.commit()

    ctx = RunContext(
        session_id=session_id,
        datasource_id=datasource.id,
        user_id=user.id,
        clarify_enabled=session.clarify_enabled,
    )
    return EventSourceResponse(
        stream_turn(session_id, runner.run(ctx, question)), headers=SSE_HEADERS
    )


async def ensure_study_open(db: DbSession, session_id: uuid.UUID) -> None:
    """В задании исследования сообщения идут только между «Начать» и «Готово».

    Иначе число ходов в выгрузке не соответствовало бы измеренному времени.
    """
    task = await db.scalar(select(StudyTask).where(StudyTask.session_id == session_id))
    if task is not None and (task.started_at is None or task.finished_at is not None):
        raise AppError(
            status.HTTP_409_CONFLICT,
            "study_task_closed",
            "Задание ещё не начато или уже завершено",
        )


async def pending_clarification(
    db: DbSession, session_id: uuid.UUID
) -> ClarificationRequest | None:
    """Уточнение ожидает ответа, если последнее сообщение — вопрос агента."""
    last = await db.scalar(
        select(Message)
        .where(Message.session_id == session_id)
        .order_by(Message.created_at.desc())
        .limit(1)
    )
    if last is None or last.role != MessageRole.ASSISTANT or last.clarification is None:
        return None
    return ClarificationRequest.model_validate(last.clarification)


@router.post("/{session_id}/clarify", responses=SSE_DOC)
async def clarify(
    session_id: uuid.UUID, body: ClarifyRequest, db: DbSession, user: CurrentUser, runner: Runner
) -> EventSourceResponse:
    session = await own_session(db, session_id, user)
    await ensure_study_open(db, session_id)
    clarification = await pending_clarification(db, session_id)
    if clarification is None:
        raise AppError(
            status.HTTP_409_CONFLICT, "no_pending_clarification", "Нет вопроса, ожидающего ответа"
        )

    ambiguities = {a.id: a for a in clarification.ambiguities}
    parts = []
    for answer in body.answers:
        ambiguity = ambiguities.get(answer.ambiguity_id)
        option = (
            next((o for o in ambiguity.options if o.id == answer.option_id), None)
            if ambiguity
            else None
        )
        if ambiguity is None or (option is None and not (answer.free_text or "").strip()):
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_clarification",
                f"Некорректный ответ на уточнение «{answer.ambiguity_id}»",
            )
        parts.append(f"{ambiguity.span} → {option.label if option else answer.free_text}")

    acquire_session(session_id)
    db.add(
        Message(
            session_id=session_id,
            role=MessageRole.USER,
            content=CLARIFICATION_PREFIX + "; ".join(parts),
        )
    )
    await db.commit()

    ctx = RunContext(
        session_id=session_id,
        datasource_id=session.datasource_id,
        user_id=user.id,
        clarify_enabled=session.clarify_enabled,
    )
    return EventSourceResponse(
        stream_turn(session_id, runner.resume(ctx, clarification, body.answers)),
        headers=SSE_HEADERS,
    )


@router.post("/{session_id}/stop", status_code=status.HTTP_204_NO_CONTENT)
async def stop(session_id: uuid.UUID, db: DbSession, user: CurrentUser) -> Response:
    """Остановить ответ агента. Поток завершится событиями error (cancelled) и done.

    Обрыв соединения ход не останавливает: ответ дописывается и сохраняется.
    """
    await own_session(db, session_id, user)
    stop_turn(session_id)  # повторный вызов и вызов без активного хода — не ошибка
    return Response(status_code=status.HTTP_204_NO_CONTENT)
