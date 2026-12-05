import { expect, test } from "@playwright/test";

import { openMenu, registerAndLogin, startChat } from "./helpers";

test.beforeEach(async ({ page }) => {
  await registerAndLogin(page);
});

test("clarification → answer with chart, table, SQL and validation report", async ({
  page,
}) => {
  await startChat(page, "Покажи продажи за прошлый квартал");

  // агент остановился и ждёт уточнения; ввод заблокирован
  // (getByRole: Next 16 держит прошлую страницу скрытой в <Activity>, её поля не учитываются)
  await expect(page.getByRole("group", { name: /продажи/ })).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Вопрос к данным" }),
  ).toBeDisabled();

  await page.getByRole("button", { name: /^Выручка/ }).click();
  // второй ответ — свободным текстом вместо кнопки
  await page
    .getByLabel("Свой вариант для «квартал»")
    .fill("как в отчёте совета директоров");
  await page.getByRole("button", { name: "Продолжить" }).click();

  await expect(
    page.getByText(/Учтено уточнение: Выручка, как в отчёте/),
  ).toBeVisible();
  await expect(page.getByText("Уточнение получено")).toBeVisible();

  // панель открывается с таблицей в виде листа, график — на соседней вкладке
  const panel = page.getByRole("region", { name: "Панель анализа" });
  await expect(panel.getByRole("cell", { name: "Алматы" })).toBeVisible();
  await panel.getByRole("tab", { name: "График" }).click();
  await expect(panel.locator(".recharts-surface").first()).toBeVisible();

  await panel.getByRole("tab", { name: "SQL" }).click();
  await expect(panel.getByText(/SELECT/).first()).toBeVisible();

  await panel.getByRole("tab", { name: "Проверка" }).click();
  await expect(panel.getByText("пройден")).toHaveCount(5);

  // история восстанавливается после перезагрузки; уточнение уже не активно
  await page.reload();
  await expect(page.getByText(/Учтено уточнение/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Продолжить" })).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Вопрос к данным" }),
  ).toBeEnabled();
});

test("a request to delete data is refused with a separate card", async ({
  page,
}) => {
  await startChat(page, "Удали все отменённые заказы");
  const alert = page.getByRole("alert").filter({ hasText: "Запрос отклонён" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("только читать");

  // после перезагрузки карточка отказа восстанавливается из истории
  await page.reload();
  await expect(
    page.getByRole("alert").filter({ hasText: "Запрос отклонён" }),
  ).toBeVisible();
});

test("feedback is saved and the answer can be copied", async ({ page }) => {
  await startChat(page, "Топ-5 регионов по выручке за 2025 год");
  const chat = page.getByRole("region", { name: "Переписка" });
  const useful = chat.getByRole("button", {
    name: "Полезный ответ",
    exact: true,
  });
  await expect(useful).toBeVisible();
  await useful.click();
  await expect(useful).toHaveAttribute("aria-pressed", "true");
  await expect(
    chat.getByRole("button", { name: "Копировать ответ" }),
  ).toBeVisible();
  await expect(
    chat.getByRole("button", { name: "Ответить заново" }),
  ).toBeVisible();
});

test("a dialogue can be pinned, renamed and deleted from the history", async ({
  page,
}) => {
  await startChat(page, "Топ-5 регионов по выручке за 2025 год");
  const history = page.getByRole("region", { name: "История диалогов" });
  const item = history.getByRole("listitem").filter({ hasText: "Топ-5" });
  await expect(item).toBeVisible();
  const actions = item.getByRole("button", { name: /Действия с диалогом/ });

  const menu = await openMenu(page, actions);
  await menu.getByRole("menuitem", { name: "В избранное" }).click();
  await expect(history.getByText("Избранное")).toBeVisible();

  await openMenu(page, actions);
  await page.getByRole("menuitem", { name: "Переименовать" }).click();
  const field = history.getByRole("textbox", { name: "Название диалога" });
  await expect(field).toBeFocused();
  await field.fill("Регионы-лидеры");
  await field.press("Enter");
  const renamed = history
    .getByRole("listitem")
    .filter({ hasText: "Регионы-лидеры" });
  await expect(renamed).toBeVisible();

  // после перезагрузки избранное и новое название сохраняются
  await page.reload();
  await expect(history.getByText("Избранное")).toBeVisible();
  await expect(renamed).toBeVisible();

  // поиск находит диалог по тексту переписки: название уже другое
  await page.keyboard.press("ControlOrMeta+k");
  await page
    .getByRole("textbox", { name: "Найти диалог" })
    .fill("регионов по выручке");
  const found = page.getByRole("list", { name: "Найденные диалоги" });
  await expect(found.getByText("Регионы-лидеры")).toBeVisible();
  await expect(found.getByText(/Топ-5 регионов по выручке/)).toBeVisible();
  await page.keyboard.press("Escape");

  await openMenu(
    page,
    renamed.getByRole("button", { name: /Действия с диалогом/ }),
  );
  await page.getByRole("menuitem", { name: "Удалить" }).click();
  await page
    .getByRole("dialog", { name: "Удалить диалог?" })
    .getByRole("button", { name: "Удалить" })
    .click();
  await expect(page).toHaveURL("/chat");
  await expect(renamed).toHaveCount(0);
});
