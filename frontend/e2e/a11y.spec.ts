import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { registerAndLogin, startChat } from "./helpers";

// Без анимаций появления: иначе axe может замерить контраст полупрозрачного текста
// посреди перехода. Заодно проверяется режим prefers-reduced-motion.
test.use({ contextOptions: { reducedMotion: "reduce" } });

/** Нарушения WCAG 2.1 AA уровня serious/critical (тот же движок axe, что у Lighthouse). */
async function violations(page: Page) {
  // контраст замеряется после появления: полупрозрачный текст посреди fade — ложная тревога
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== "running" ||
          a.effect?.getTiming().iterations === Infinity,
      ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );
}

test("login page has no serious accessibility violations", async ({ page }) => {
  await page.goto("/login");
  expect(await violations(page)).toEqual([]);
});

test("assistant, home overview and chat with an answer have no serious accessibility violations", async ({
  page,
}) => {
  await registerAndLogin(page);
  await page.goto("/chat");
  await expect(
    page.getByRole("textbox", { name: "Вопрос к данным" }),
  ).toBeEnabled();
  expect(await violations(page)).toEqual([]);

  await page.goto("/");
  await expect(page.getByText("Топ-5 товаров")).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await startChat(page, "Топ-5 регионов по выручке за 2025 год");
  await expect(
    page
      .getByRole("region", { name: "Переписка" })
      .getByRole("button", { name: "Полезный ответ", exact: true }),
  ).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await startChat(page, "Покажи продажи за прошлый квартал");
  await expect(page.getByRole("button", { name: "Продолжить" })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});
