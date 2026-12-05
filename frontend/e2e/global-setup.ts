import { chromium, expect, type FullConfig } from "@playwright/test";

import { registerAndLogin } from "./helpers";

/**
 * Прогрев стека перед тестами. После перезапуска backend первые запросы
 * (регистрация, сводка продаж, пул целевой БД) отвечают по 5–10 секунд,
 * и параллельные тесты не укладываются в таймауты ожиданий.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL;
  const browser = await chromium.launch();
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 1440, height: 900 },
  });
  const slow = { timeout: 60_000 };
  try {
    await registerAndLogin(page, slow);
    await expect(
      page.getByRole("region", { name: "Сводка продаж" }),
    ).toBeVisible(slow);
    await page.goto("/chat");
    await expect(
      page.getByRole("textbox", { name: "Вопрос к данным" }),
    ).toBeEnabled(slow);
  } finally {
    await browser.close();
  }
}
