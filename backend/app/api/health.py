from fastapi import APIRouter

from app.api.deps import CurrentUser
from app.core.config import get_settings
from app.schemas.api import AgentInfo, AgentModel

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/agent")
async def agent_info(_: CurrentUser) -> AgentInfo:
    """Какие модели использует агент. Меняются в настройках сервера, не из интерфейса."""
    s = get_settings()
    openai = s.llm_primary_provider == "openai"
    strong = s.llm_openai_strong if openai else s.llm_anthropic_strong
    fast = s.llm_openai_fast if openai else s.llm_anthropic_fast
    return AgentInfo(
        provider=s.llm_primary_provider,
        mode=s.agent_mode,
        models=[
            AgentModel(task="Генерация SQL и поиск неоднозначности", model=strong),
            AgentModel(task="Проверка вопроса и текст ответа", model=fast),
            AgentModel(task="Поиск нужных таблиц", model=s.embedding_model),
        ],
    )
