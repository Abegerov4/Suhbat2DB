import { Fragment, type ReactNode } from "react";

import { cn } from "./utils";

/**
 * Безопасный markdown ответа: только **жирный**, списки и переносы строк.
 * HTML, ссылки и картинки не поддерживаются намеренно (ai_security §8):
 * ответ модели может содержать текст из данных, и он остаётся текстом.
 */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={i} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const list = BULLET.test(line) ? BULLET : NUMBER.test(line) ? NUMBER : null;
    if (list) {
      const items: string[] = [];
      while (i < lines.length && list.test(lines[i])) {
        items.push(lines[i].replace(list, ""));
        i++;
      }
      const Tag = list === BULLET ? "ul" : "ol";
      blocks.push(
        <Tag
          key={blocks.length}
          className={cn(Tag === "ul" ? "list-disc" : "list-decimal", "pl-5")}
        >
          {items.map((item, k) => (
            <li key={k}>{inline(item)}</li>
          ))}
        </Tag>,
      );
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !BULLET.test(lines[i]) &&
      !NUMBER.test(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    if (para.length)
      blocks.push(
        <p key={blocks.length}>
          {para.map((l, k) => (
            <Fragment key={k}>
              {k > 0 && <br />}
              {inline(l)}
            </Fragment>
          ))}
        </p>,
      );
    else i++;
  }
  return <>{blocks}</>;
}
