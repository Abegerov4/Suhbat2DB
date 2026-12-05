import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Markdown } from "../markdown";

const html = (text: string) => renderToStaticMarkup(<Markdown text={text} />);

describe("Markdown", () => {
  it("renders bold, lists and line breaks", () => {
    expect(html("Выручка **3 120 млн ₸**\nза квартал")).toBe(
      '<p>Выручка <strong class="font-semibold">3 120 млн ₸</strong><br/>за квартал</p>',
    );
    expect(html("Регионы:\n- Алматы\n- Астана")).toContain(
      '<ul class="list-disc pl-5"><li>Алматы</li><li>Астана</li></ul>',
    );
    expect(html("1. Первый\n2. Второй")).toContain("<ol");
  });

  it("keeps HTML, links and images as plain text", () => {
    const out = html(
      '<img src=x onerror="alert(1)"> [ссылка](http://evil) ![](http://x.png)',
    );
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<a");
    expect(out).toContain("&lt;img");
    expect(out).toContain("[ссылка](http://evil)");
  });
});
