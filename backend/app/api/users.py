"""Раздел «Команда»: состав видят все сотрудники, менять его может администратор БД."""

import uuid

from fastapi import APIRouter, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.api.deps import AdminUser, CurrentUser, DbSession
from app.api.sessions import CLARIFICATION_PREFIX
from app.core.errors import AppError
from app.core.security import hash_password_async
from app.models import ChatSession, Datasource, Message, MessageRole, User
from app.schemas.api import MemberCreate, MemberUpdate, TeamMemberOut, UserOut

router = APIRouter(prefix="/users", tags=["users"])

# администратор БД первым, дальше по имени
ORDER = (User.role, func.coalesce(User.full_name, User.email))


@router.get("/team")
async def list_team(db: DbSession, _: CurrentUser) -> list[UserOut]:
    """Состав команды без активности: виден каждому сотруднику."""
    users = await db.scalars(select(User).order_by(*ORDER))
    return [UserOut.model_validate(u) for u in users]


@router.get("")
async def list_users(db: DbSession, _: AdminUser) -> list[TeamMemberOut]:
    sessions = (
        select(
            ChatSession.user_id,
            func.count(ChatSession.id).label("sessions"),
            func.max(ChatSession.updated_at).label("last_active_at"),
        )
        .group_by(ChatSession.user_id)
        .subquery()
    )
    questions = (
        select(ChatSession.user_id, func.count(Message.id).label("questions"))
        .join(Message, Message.session_id == ChatSession.id)
        # ответ на уточнение продолжает прежний вопрос, а не задаёт новый
        .where(
            Message.role == MessageRole.USER,
            Message.content.not_like(f"{CLARIFICATION_PREFIX}%"),
        )
        .group_by(ChatSession.user_id)
        .subquery()
    )
    rows = await db.execute(
        select(
            User,
            func.coalesce(sessions.c.sessions, 0),
            func.coalesce(questions.c.questions, 0),
            sessions.c.last_active_at,
        )
        .outerjoin(sessions, sessions.c.user_id == User.id)
        .outerjoin(questions, questions.c.user_id == User.id)
        .order_by(*ORDER)
    )
    return [
        TeamMemberOut(
            id=user.id,
            email=user.email,
            role=user.role,
            full_name=user.full_name,
            position=user.position,
            created_at=user.created_at,
            sessions=n_sessions,
            questions=n_questions,
            last_active_at=last_active,
        )
        for user, n_sessions, n_questions, last_active in rows.all()
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_member(body: MemberCreate, db: DbSession, _: AdminUser) -> UserOut:
    user = User(
        email=body.email.lower(),
        full_name=body.full_name.strip(),
        position=(body.position or "").strip() or None,
        role=body.role,
        password_hash=await hash_password_async(body.password),
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as e:
        raise AppError(
            status.HTTP_409_CONFLICT, "email_taken", "Пользователь с таким email уже есть"
        ) from e
    return UserOut.model_validate(user)


async def member_or_404(db: DbSession, user_id: uuid.UUID) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise AppError(status.HTTP_404_NOT_FOUND, "not_found", "Сотрудник не найден")
    return user


def keep_own_access(admin: User, target: User) -> None:
    # без этого администратор может случайно остаться без доступа к управлению базами
    if target.id == admin.id:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            "own_access",
            "Свою роль и учётную запись меняет другой администратор БД",
        )


@router.patch("/{user_id}")
async def update_member(
    user_id: uuid.UUID, body: MemberUpdate, db: DbSession, admin: AdminUser
) -> UserOut:
    user = await member_or_404(db, user_id)
    if body.role is not None and body.role != user.role:
        keep_own_access(admin, user)
        user.role = body.role
    if body.full_name is not None:
        user.full_name = body.full_name.strip()
    if "position" in body.model_fields_set:
        user.position = (body.position or "").strip() or None
    await db.commit()
    return UserOut.model_validate(user)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_member(user_id: uuid.UUID, db: DbSession, admin: AdminUser) -> Response:
    user = await member_or_404(db, user_id)
    keep_own_access(admin, user)
    # подключённые им базы остаются у команды: владельцем становится текущий администратор
    await db.execute(
        update(Datasource).where(Datasource.owner_id == user.id).values(owner_id=admin.id)
    )
    await db.delete(user)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
