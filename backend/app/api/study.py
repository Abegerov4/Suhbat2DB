"""Пилотное исследование (DIP-53, FR-19, FR-21): задания участников и выгрузка результатов.

Ведущий — администратор БД. Он готовит задания, передаёт участнику экран задания,
отмечает успех и выгружает CSV. Участник условие A/B не видит.
"""

import csv
import io
import uuid

from fastapi import APIRouter, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.api.deps import AdminUser, CurrentUser, DbSession, Runner
from app.api.sessions import delete_session, own_session
from app.api.stats import present
from app.core.errors import AppError, not_found
from app.models import ChatSession, Datasource, Message, MessageRole, StudyTask, User
from app.schemas.api import StudyTaskCreate, StudyTaskOut, StudyTaskUpdate, StudyTaskView

router = APIRouter(prefix="/study", tags=["study"])

CSV_COLUMNS = (
    "participant_code",
    "task_code",
    "condition",
    "success",
    "turns",
    "clarifications",
    "time_seconds",
)


async def load_tasks(db: DbSession, task_id: uuid.UUID | None = None) -> list[StudyTaskOut]:
    counts = (
        select(
            Message.session_id,
            func.count().filter(Message.role == MessageRole.USER).label("turns"),
            func.count().filter(present(Message.clarification)).label("clarifications"),
        )
        .group_by(Message.session_id)
        .subquery()
    )
    query = (
        select(
            StudyTask,
            ChatSession.clarify_enabled,
            func.coalesce(counts.c.turns, 0),
            func.coalesce(counts.c.clarifications, 0),
        )
        .join(ChatSession, ChatSession.id == StudyTask.session_id)
        .outerjoin(counts, counts.c.session_id == StudyTask.session_id)
        # порядок прохождения: в нём ведущий создавал задания
        .order_by(StudyTask.participant_code, StudyTask.created_at)
    )
    if task_id is not None:
        query = query.where(StudyTask.id == task_id)
    rows = await db.execute(query)
    return [
        StudyTaskOut(
            id=task.id,
            session_id=task.session_id,
            participant_code=task.participant_code,
            task_code=task.task_code,
            task_text=task.task_text,
            condition="A" if clarify else "B",
            success=task.success,
            turns=turns,
            clarifications=clarifications,
            time_seconds=(
                round((task.finished_at - task.started_at).total_seconds())
                if task.started_at and task.finished_at
                else None
            ),
            started_at=task.started_at,
            finished_at=task.finished_at,
        )
        for task, clarify, turns, clarifications in rows.all()
    ]


async def task_or_404(db: DbSession, task_id: uuid.UUID) -> StudyTask:
    task = await db.get(StudyTask, task_id)
    if task is None:
        raise not_found("study_task")
    return task


# --- Ведущий -------------------------------------------------------------------------------


@router.get("/tasks")
async def list_tasks(db: DbSession, _: AdminUser) -> list[StudyTaskOut]:
    return await load_tasks(db)


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
async def create_task(body: StudyTaskCreate, db: DbSession, admin: AdminUser) -> StudyTaskOut:
    if await db.get(Datasource, body.datasource_id) is None:
        raise not_found("datasource")
    session = ChatSession(
        user_id=admin.id,
        datasource_id=body.datasource_id,
        title=f"{body.participant_code} · {body.task_code}",
        clarify_enabled=body.condition == "A",
    )
    db.add(session)
    await db.flush()
    task = StudyTask(
        session_id=session.id,
        participant_code=body.participant_code,
        task_code=body.task_code,
        task_text=body.task_text,
    )
    db.add(task)
    try:
        await db.commit()
    except IntegrityError as e:
        raise AppError(
            status.HTTP_409_CONFLICT,
            "study_task_exists",
            f"У участника {body.participant_code} уже есть задание {body.task_code}",
        ) from e
    return (await load_tasks(db, task.id))[0]


@router.patch("/tasks/{task_id}")
async def update_task(
    task_id: uuid.UUID, body: StudyTaskUpdate, db: DbSession, _: AdminUser
) -> StudyTaskOut:
    """Отметить, решил ли участник задание; null снимает отметку."""
    task = await task_or_404(db, task_id)
    task.success = body.success
    await db.commit()
    return (await load_tasks(db, task_id))[0]


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(task_id: uuid.UUID, db: DbSession, _: AdminUser, runner: Runner) -> Response:
    """Удалить задание вместе с диалогом, в том числе созданное другим ведущим."""
    task = await task_or_404(db, task_id)
    session = await db.get_one(ChatSession, task.session_id)
    owner = await db.get_one(User, session.user_id)
    return await delete_session(session.id, db, owner, runner)


@router.get(
    "/export",
    response_class=Response,
    responses={200: {"content": {"text/csv": {}}, "description": "Результаты без имён и email"}},
)
async def export_tasks(db: DbSession, _: AdminUser) -> Response:
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(CSV_COLUMNS)
    for task in await load_tasks(db):
        values = task.model_dump(include=set(CSV_COLUMNS))
        # 1/0 вместо True/False: так успех сразу суммируется в таблицах и pandas
        values["success"] = None if task.success is None else int(task.success)
        writer.writerow([values[c] for c in CSV_COLUMNS])
    return Response(out.getvalue(), media_type="text/csv; charset=utf-8")


# --- Участник ------------------------------------------------------------------------------


async def own_task(db: DbSession, session_id: uuid.UUID, user: User) -> StudyTask:
    await own_session(db, session_id, user)
    task = await db.scalar(select(StudyTask).where(StudyTask.session_id == session_id))
    if task is None:
        raise not_found("study_task")
    return task


async def task_view(db: DbSession, task: StudyTask, user: User) -> StudyTaskView:
    next_session_id = await db.scalar(
        select(StudyTask.session_id)
        .join(ChatSession, ChatSession.id == StudyTask.session_id)
        .where(
            StudyTask.participant_code == task.participant_code,
            StudyTask.id != task.id,
            StudyTask.finished_at.is_(None),
            ChatSession.user_id == user.id,
        )
        .order_by(StudyTask.created_at)
        .limit(1)
    )
    return StudyTaskView(
        session_id=task.session_id,
        participant_code=task.participant_code,
        task_code=task.task_code,
        task_text=task.task_text,
        started_at=task.started_at,
        finished_at=task.finished_at,
        next_session_id=next_session_id,
    )


@router.get("/sessions/{session_id}")
async def get_task(session_id: uuid.UUID, db: DbSession, user: CurrentUser) -> StudyTaskView:
    return await task_view(db, await own_task(db, session_id, user), user)


@router.post("/sessions/{session_id}/start")
async def start_task(session_id: uuid.UUID, db: DbSession, user: CurrentUser) -> StudyTaskView:
    """Начать отсчёт времени. Повторный вызов время не сбрасывает."""
    task = await own_task(db, session_id, user)
    await db.execute(
        update(StudyTask)
        .where(StudyTask.id == task.id, StudyTask.started_at.is_(None))
        .values(started_at=func.now())
    )
    await db.commit()
    await db.refresh(task)
    return await task_view(db, task, user)


@router.post("/sessions/{session_id}/finish")
async def finish_task(session_id: uuid.UUID, db: DbSession, user: CurrentUser) -> StudyTaskView:
    """Закончить задание. Повторный вызов сохраняет первое время."""
    task = await own_task(db, session_id, user)
    if task.started_at is None:
        raise AppError(status.HTTP_409_CONFLICT, "study_task_closed", "Задание ещё не начато")
    await db.execute(
        update(StudyTask)
        .where(StudyTask.id == task.id, StudyTask.finished_at.is_(None))
        .values(finished_at=func.now())
    )
    await db.commit()
    await db.refresh(task)
    return await task_view(db, task, user)
