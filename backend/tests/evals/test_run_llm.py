from pydantic import SecretStr

from app.core.config import get_settings
from evals.config import load_config
from evals.run import MixedProviderLLM


def test_one_openai_node_in_claude_agent() -> None:
    config = load_config("agent_haiku_v3_mini_sql_t07")
    settings = get_settings().model_copy(
        update={
            "llm_primary_provider": "anthropic",
            "llm_fallback_provider": None,
            "anthropic_api_key": SecretStr("sk-a"),
            "openai_api_key": SecretStr("sk-b"),
        }
    )
    llm = MixedProviderLLM(settings, config.models, config.temperatures, seed=2)  # type: ignore[arg-type]

    sql = llm._chat("anthropic", "generate_sql")
    assert type(sql).__name__ == "ChatOpenAI"
    assert sql.model_name == "gpt-4.1-mini"  # type: ignore[attr-defined]
    assert sql.temperature == 0.7  # type: ignore[attr-defined]
    assert sql.seed == 2  # type: ignore[attr-defined]

    guard = llm._chat("anthropic", "guard")
    assert type(guard).__name__ == "ChatAnthropic"
    assert guard.model == "claude-haiku-5-5"  # type: ignore[attr-defined]
