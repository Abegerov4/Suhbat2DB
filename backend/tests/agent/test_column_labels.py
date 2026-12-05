from app.agent.nodes import GeneratedSQL, with_labels
from app.schemas.agent import ColumnMeta, QueryResult


def result() -> QueryResult:
    return QueryResult(
        columns=[
            ColumnMeta(name="region", type="text"),
            ColumnMeta(name="Revenue", type="numeric"),
        ],
        rows=[["Алматы", 1]],
        row_count=1,
        truncated=False,
        duration_ms=1,
    )


def test_labels_are_matched_by_column_name() -> None:
    labeled = with_labels(
        result(),
        [
            {"name": "revenue", "label": "Выручка, ₸", "unit": "money"},
            {"name": "unknown", "label": "Лишний", "unit": "text"},
        ],
    )
    region, revenue = labeled.columns
    assert (region.label, region.unit) == (None, None)  # подписи нет — показывается name
    assert (revenue.label, revenue.unit) == ("Выручка, ₸", "money")


def test_generator_answer_without_columns_is_still_valid() -> None:
    # старый формат ответа (и кэш evals) без columns не ломает генерацию
    assert GeneratedSQL.model_validate({"sql": "SELECT 1", "explanation": ""}).columns == []
