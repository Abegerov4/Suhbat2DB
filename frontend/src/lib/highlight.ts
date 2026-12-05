/**
 * Подсветка SQL: только грамматика SQL и две темы, JS-движок регулярных
 * выражений (без WASM). Модуль грузится лениво — при первом показе SQL.
 */
import type { HighlighterCore, ShikiTransformer } from "shiki/core";

let highlighter: Promise<HighlighterCore> | null = null;

function getHighlighter() {
  highlighter ??= (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] =
      await Promise.all([
        import("shiki/core"),
        import("shiki/engine/javascript"),
      ]);
    return createHighlighterCore({
      themes: [
        import("@shikijs/themes/github-light"),
        import("@shikijs/themes/github-dark"),
      ],
      langs: [import("@shikijs/langs/sql")],
      engine: createJavaScriptRegexEngine(),
    });
  })();
  return highlighter;
}

/** Отступ продолжения перенесённой строки — сверх её собственного отступа. */
export const HANG_CH = 4;

/**
 * Строки кода — блоки с «висячим» отступом: если длинная строка переносится,
 * продолжение встаёт правее её начала, а не у левого края. Переводы строк
 * между блоками убираются, иначе в pre-wrap они дали бы пустые строки.
 */
const hangingIndent: ShikiTransformer = {
  name: "hanging-indent",
  code(node) {
    node.children = node.children.filter(
      (child) => !(child.type === "text" && child.value === "\n"),
    );
  },
  line(node, line) {
    const text = this.source.split("\n")[line - 1] ?? "";
    const hang = text.length - text.trimStart().length + HANG_CH;
    node.properties.style = `display:block;padding-left:${hang}ch;text-indent:-${hang}ch`;
  },
  // shiki склеивает пробелы с соседним текстом (" '2025-01-01'"): токены
  // делятся по пробелам, чтобы ниже пометить слова целиком
  tokens(lines) {
    return lines.map((line) =>
      line.flatMap((token) => {
        let offset = token.offset;
        return token.content
          .split(/(\s+)/)
          .filter(Boolean)
          .map((content) => {
            const part = { ...token, content, offset };
            offset += content.length;
            return part;
          });
      }),
    );
  },
  // слово (дата '2025-01-01', o.created_at) не рвётся посередине:
  // строка переносится только по пробелам
  span(node, _line, _col, _lineElement, token) {
    if (!/\s/.test(token.content)) {
      const style = node.properties.style ?? "";
      node.properties.style = `${style};white-space:pre`;
    }
  },
};

export async function highlightSql(sql: string): Promise<string> {
  const h = await getHighlighter();
  return h.codeToHtml(sql, {
    lang: "sql",
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
    transformers: [hangingIndent],
  });
}
