/**
 * Форматирование SQL для показа: агент присылает запрос одной строкой, и в
 * панели длинный запрос с CTE читался с трудом. Правила:
 * - основные предложения (SELECT, FROM, WHERE, GROUP BY…) — с новой строки;
 * - JOIN и AND/OR в WHERE/HAVING — с отступом, AND из BETWEEN остаётся на месте;
 * - колонки SELECT — по одной на строку;
 * - подзапрос в скобках (начинается с SELECT или WITH) — отдельным блоком
 *   с отступом, каждый CTE — с новой строки;
 * - внутри функций (sum(…), extract(YEAR FROM …), FILTER (WHERE …)) текст
 *   не трогается, строковые литералы и комментарии тоже.
 * Запрос, в котором уже есть переносы, показывается как есть. Копируется
 * всегда исходный текст.
 */
const CLAUSES = [
  "UNION ALL",
  "UNION",
  "INTERSECT",
  "EXCEPT",
  "WITH",
  "SELECT",
  "FROM",
  "WHERE",
  "GROUP BY",
  "HAVING",
  "WINDOW",
  "ORDER BY",
  "LIMIT",
  "OFFSET",
].map((k) => k.split(" "));
const JOINS = [
  "LEFT OUTER JOIN",
  "RIGHT OUTER JOIN",
  "FULL OUTER JOIN",
  "LEFT JOIN",
  "RIGHT JOIN",
  "FULL JOIN",
  "INNER JOIN",
  "CROSS JOIN",
  "JOIN",
].map((k) => k.split(" "));

const PROTECTED_RE = /'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\//g;
const TOKEN_RE = /\u0000\d+\u0000|\s+|[(),]|[^\s(),\u0000]+/g;

type Level = {
  formatting: boolean;
  sub: boolean;
  clause: string;
  indent: number; // на сколько уровней сдвинут блок подзапроса
};

export function formatSql(sql: string): string {
  const source = sql.trim();
  if (source.includes("\n") || source.length <= 60) return source;

  // литералы заменяются метками, чтобы ключевые слова внутри них не разбивались
  const saved: string[] = [];
  const masked = source.replace(PROTECTED_RE, (m) => {
    saved.push(m);
    return `\u0000${saved.length - 1}\u0000`;
  });
  const tokens = masked.match(TOKEN_RE) ?? [];
  const words = tokens.map((t) => (/^\s+$/.test(t) ? null : t.toUpperCase()));

  let out = "";
  let depth = 0;
  let between = false;
  const stack: Level[] = [
    { formatting: true, sub: true, clause: "", indent: 0 },
  ];
  const level = () => stack[stack.length - 1];
  const atLineStart = () => out === "" || /\n *$/.test(out);
  const newline = (extra = 0) => {
    out = out.trimEnd();
    if (out) out += "\n" + "  ".repeat(depth + extra);
  };
  /** Следующие непробельные токены, начиная с i. */
  const ahead = (i: number, n: number) => {
    const found: { word: string; index: number }[] = [];
    for (let j = i; j < tokens.length && found.length < n; j++)
      if (words[j] !== null) found.push({ word: words[j]!, index: j });
    return found;
  };
  /** Ключевая фраза из списка, начинающаяся с токена i: её длина в токенах. */
  const phrase = (i: number, list: string[][]) => {
    for (const kw of list) {
      const next = ahead(i, kw.length);
      if (kw.every((w, k) => next[k]?.word === w))
        return next[next.length - 1].index;
    }
    return -1;
  };

  /** Есть ли в списке колонок, начиная с i, запятая верхнего уровня. */
  const manyColumns = (i: number) => {
    let parens = 0;
    for (let j = i; j < tokens.length; j++) {
      if (tokens[j] === "(") parens++;
      else if (tokens[j] === ")" && --parens < 0) return false;
      else if (parens === 0 && tokens[j] === ",") return true;
      else if (parens === 0 && phrase(j, CLAUSES) >= 0) return false;
    }
    return false;
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const word = words[i];
    const { formatting, clause } = level();

    if (word === null) {
      if (!atLineStart() && !out.endsWith("(")) out += " ";
      continue;
    }
    if (token === "(") {
      const sub = /^(SELECT|WITH)$/.test(ahead(i + 1, 1)[0]?.word ?? "");
      const inner = formatting && sub;
      // подзапрос среди колонок SELECT сдвигается глубже самих колонок
      const indent = inner ? (clause === "SELECT" ? 2 : 1) : 0;
      stack.push({ formatting: inner, sub, clause: "", indent });
      out += "(";
      if (inner) {
        depth += indent;
        newline();
      }
      continue;
    }
    if (token === ")") {
      const closed = stack.length > 1 ? stack.pop()! : level();
      if (closed.indent) {
        depth -= closed.indent;
        newline(closed.indent - 1); // скобка встаёт на уровень строки, где открылась
      }
      out += ")";
      continue;
    }
    if (token === ",") {
      out += ",";
      if (formatting && clause === "SELECT") newline(1);
      else if (formatting && clause === "WITH") newline();
      continue;
    }
    if (!formatting) {
      out += token;
      continue;
    }

    const clauseEnd = phrase(i, CLAUSES);
    if (clauseEnd >= 0) {
      if (!atLineStart()) newline();
      const text = tokens
        .slice(i, clauseEnd + 1)
        .join("")
        .replace(/\s+/g, " ");
      level().clause = text.toUpperCase();
      out += text;
      // колонки SELECT — по одной на строку под SELECT; одна колонка
      // (SELECT 1 в EXISTS) остаётся в той же строке
      if (level().clause === "SELECT" && manyColumns(clauseEnd + 1)) newline(1);
      i = clauseEnd;
      continue;
    }
    const joinEnd = phrase(i, JOINS);
    if (joinEnd >= 0) {
      newline(1);
      out += tokens
        .slice(i, joinEnd + 1)
        .join("")
        .replace(/\s+/g, " ");
      i = joinEnd;
      continue;
    }
    if (word === "BETWEEN") between = true;
    if ((word === "AND" || word === "OR") && /WHERE|HAVING/.test(clause)) {
      if (word === "AND" && between) between = false;
      else newline(1);
    }
    out += token;
  }

  return out
    .replace(/\u0000(\d+)\u0000/g, (_, i: string) => saved[Number(i)])
    .trim();
}
