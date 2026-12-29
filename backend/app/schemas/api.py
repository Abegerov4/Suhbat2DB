"""Модели запросов и ответов REST API (CONTRACTS §1)."""

import uuid
from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.models import DatasourceStatus, MessageRole, UserRole
from app.schemas.agent import (
    ChartSpec,
    ClarificationAnswer,
    ClarificationRequest,
    ErrorEvent,
    QueryResult,
)


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Auth ----------------------------------------------------------------------------------


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserOut(ORMModel):
    id: uuid.UUID
    email: str
    role: UserRole
    full_name: str | None = None
    position: str | None = None


class MemberCreate(BaseModel):
    """Новый сотрудник: администратор БД задаёт временный пароль."""

    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    position: str | None = Field(default=None, max_length=120)
    role: UserRole = UserRole.ANALYST
    password: str = Field(min_length=8, max_length=128)


class MemberUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    position: str | None = Field(default=None, max_length=120)
    role: UserRole | None = None


class TeamMemberOut(UserOut):
    """Сотрудник в разделе «Команда»: профиль и активность в диалогах."""

    created_at: datetime
    sessions: int
    questions: int
    last_active_at: datetime | None


class Token(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"


# --- Datasources ---------------------------------------------------------------------------


class DatasourceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    connection_url: str = Field(
        min_length=1,
        max_length=2000,
        description="postgresql://user:password@host:port/dbname (роль только для чтения)",
    )


class DatasourceOut(ORMModel):
    id: uuid.UUID
    name: str
    dialect: Literal["postgres"]
    status: DatasourceStatus
    error: str | None
    indexed_at: datetime | None
    tables_count: int | None = None


# --- Sessions & messages -------------------------------------------------------------------


class SessionCreate(BaseModel):
    datasource_id: uuid.UUID
    title: str | None = Field(default=None, max_length=200)
    # условие пилотного исследования (DIP-50); в обычной работе уточнение включено
    clarify_enabled: bool = True


class SessionOut(ORMModel):
    id: uuid.UUID
    datasource_id: uuid.UUID
    title: str
    pinned: bool = False
    clarify_enabled: bool = True
    created_at: datetime


class SessionSearchHit(BaseModel):
    """Диалог, найденный по названию или по тексту переписки."""

    session: SessionOut
    # фрагмент сообщения вокруг совпадения; None — совпало только название
    snippet: str | None = None


class SessionUpdate(BaseModel):
    """Переименование и закрепление диалога; поля без значения не меняются."""

    title: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
        | None
    ) = None
    pinned: bool | None = None


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class ClarifyRequest(BaseModel):
    answers: list[ClarificationAnswer] = Field(min_length=1)


class MessageOut(BaseModel):
    id: uuid.UUID
    role: MessageRole
    content: str
    created_at: datetime
    sql: str | None = None
    validation_report: dict[str, Any] | None = None
    result: QueryResult | None = None
    chart_spec: ChartSpec | None = None
    clarification: ClarificationRequest | None = None
    error: ErrorEvent | None = None
    trace_id: str | None = None


class FeedbackCreate(BaseModel):
    score: Literal[1, -1]
    comment: str | None = Field(default=None, max_length=2000)


# --- Пилотное исследование -----------------------------------------------------------------


class StudyTaskCreate(BaseModel):
    datasource_id: uuid.UUID
    # только код: имя или email участника сюда не вписать (NFR-17)
    participant_code: str = Field(pattern=r"^P[0-9]{2}$", examples=["P01"])
    task_code: str = Field(pattern=r"^T[1-9][0-9]?$", examples=["T1"])
    task_text: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
    ]
    condition: Literal["A", "B"] = Field(description="A — с уточнениями, B — без них")


class StudyTaskUpdate(BaseModel):
    success: bool | None


class StudyTaskView(BaseModel):
    """Задание глазами участника: условие A/B не раскрывается."""

    session_id: uuid.UUID
    participant_code: str
    task_code: str
    task_text: str
    started_at: datetime | None
    finished_at: datetime | None
    # следующее незаконченное задание этого участника
    next_session_id: uuid.UUID | None = None


class StudyTaskOut(BaseModel):
    """Задание в таблице ведущего и строка выгрузки."""

    id: uuid.UUID
    session_id: uuid.UUID
    participant_code: str
    task_code: str
    task_text: str
    condition: Literal["A", "B"]
    success: bool | None
    turns: int = Field(description="Сообщения участника: вопросы и ответы на уточнения")
    clarifications: int = Field(description="Уточняющие вопросы агента")
    time_seconds: int | None = Field(description="От «Начать» до «Готово»")
    started_at: datetime | None
    finished_at: datetime | None


# --- Stats ---------------------------------------------------------------------------------


class DailyActivity(BaseModel):
    date: date
    questions: int = 0
    answered: int = 0
    clarifications: int = 0
    refused: int = 0


class BlockedLevel(BaseModel):
    level: int
    name: str
    count: int


class StatsOut(BaseModel):
    """Ход диалога завершается ответом (answered), уточнением или отказом (refused)."""

    questions: int
    answered: int
    clarifications: int
    refused: int
    sessions: int
    datasources: int
    datasources_ready: int
    queries_ok: int
    queries_blocked: int
    queries_failed: int
    avg_duration_ms: int | None
    blocked_by_level: list[BlockedLevel]
    feedback_up: int
    feedback_down: int
    activity: list[DailyActivity]


class AgentModel(BaseModel):
    task: str
    model: str


class AgentInfo(BaseModel):
    provider: str
    mode: str
    models: list[AgentModel]


class Share(BaseModel):
    """Значение в разрезе: месяц, товар, категория, регион, канал, способ оплаты."""

    name: str
    value: float
    group: str | None = None
    count: int | None = None


class InsightsKpi(BaseModel):
    revenue: float
    revenue_prev: float
    orders: int
    orders_prev: int
    avg_check: float
    avg_check_prev: float
    new_customers: int
    new_customers_prev: int
    returns: float
    returns_prev: float


class Insights(BaseModel):
    """Сводка продаж за последние period_days дней до data_until и за такой же период до них."""

    supported: bool
    period_days: int
    data_until: date | None = None
    kpi: InsightsKpi | None = None
    monthly: list[Share] = []
    top_products: list[Share] = []
    categories: list[Share] = []
    regions: list[Share] = []
    channels: list[Share] = []
    payments: list[Share] = []
