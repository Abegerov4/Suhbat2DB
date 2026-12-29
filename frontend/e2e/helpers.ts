import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";

/** Новый аналитик на каждый тест: тесты не зависят друг от друга и от пароля admin. */
export async function registerAndLogin(
  page: Page,
  options?: { timeout?: number },
) {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@suhbat2db.kz`;
  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль").fill("e2e-password-123");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page).toHaveURL("/", options);
  return email;
}

/**
 * Открывает выпадающее меню. Под нагрузкой кнопка видна раньше, чем React
 * подключит обработчики, и первый клик теряется, поэтому клик повторяется,
 * пока меню не откроется. Открытое меню повторно не нажимается: это его закрыло бы.
 */
export async function openMenu(page: Page, trigger: Locator) {
  const menu = page.getByRole("menu");
  await expect(async () => {
    if (!(await menu.isVisible())) await trigger.click();
    await expect(menu).toBeVisible({ timeout: 1_000 });
  }).toPass();
  return menu;
}

/** Новый чат с демо-источником: вопрос задаётся на экране «AI-ассистента». */
export async function startChat(page: Page, question: string) {
  await page.goto("/chat");
  const field = page.getByRole("textbox", { name: "Вопрос к данным" });
  await expect(field).toBeEnabled(); // источник проиндексирован
  await field.fill(question);
  await field.press("Enter");
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
}

/** Нарушения WCAG 2.1 AA уровня serious/critical (тот же движок axe, что у Lighthouse). */
export async function violations(page: Page) {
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
