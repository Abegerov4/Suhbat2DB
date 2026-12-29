import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { registerAndLogin, violations } from "./helpers";

// как в a11y.spec.ts: без анимаций axe не замеряет контраст посреди перехода
test.use({ contextOptions: { reducedMotion: "reduce" } });

const QUESTION = "Покажи продажи за прошлый квартал";
// коды уникальны в базе, поэтому повторный запуск берёт другого участника
const participant = `P${String(Math.floor(Math.random() * 90) + 10)}`;

async function loginAsAdmin(page: Page) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, "нет ADMIN_EMAIL/ADMIN_PASSWORD");
  await page.goto("/login");
  await page.getByLabel("Email").fill(ADMIN_EMAIL!);
  await page.getByLabel("Пароль").fill(ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL("/");
  return ADMIN_EMAIL!;
}

async function addTask(page: Page, task: string, condition: RegExp) {
  await page.getByRole("button", { name: "Новое задание" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Код участника").fill(participant);
  await dialog.getByLabel("Номер задания").fill(task);
  await dialog.getByLabel("Условие").click();
  await page.getByRole("option", { name: condition }).click();
  await dialog
    .getByLabel("Текст задания для участника")
    .fill("Узнайте продажи");
  await dialog.getByRole("button", { name: "Создать" }).click();
  await expect(dialog).toBeHidden();
}

test("AT-15: tasks in conditions A and B, blind participant screen, CSV without personal data", async ({
  page,
}) => {
  const email = await loginAsAdmin(page);
  await page.goto("/study");
  await addTask(page, "T1", /^A/);
  await addTask(page, "T2", /^B/);

  const row = (task: string) =>
    page
      .getByRole("row")
      .filter({ hasText: participant })
      .filter({ hasText: task });
  await row("T1")
    .getByRole("button", { name: /Действия/ })
    .click();
  const popup = page.waitForEvent("popup");
  await page.getByRole("menuitem", { name: "Открыть экран участника" }).click();
  const screen = await popup;
  const field = screen.getByRole("textbox", { name: "Вопрос к данным" });

  // A: агент уточняет
  await expect(
    screen.getByRole("heading", { name: "Задание T1" }),
  ).toBeVisible();
  expect(await violations(screen)).toEqual([]);
  await screen.getByRole("button", { name: "Начать" }).click();
  await field.fill(QUESTION);
  await field.press("Enter");
  await expect(screen.getByRole("group", { name: /продажи/ })).toBeVisible();
  expect(await violations(screen)).toEqual([]);
  await expect(screen.getByText(/с уточнениями|без уточнений/i)).toHaveCount(0);
  await screen.getByRole("button", { name: "Готово" }).click();
  await screen.getByRole("link", { name: "Следующее задание" }).click();

  // B: сразу ответ, и условие на экране не названо
  await expect(
    screen.getByRole("heading", { name: "Задание T2" }),
  ).toBeVisible();
  await screen.getByRole("button", { name: "Начать" }).click();
  await field.fill(QUESTION);
  await field.press("Enter");
  await expect(
    screen.getByRole("region", { name: "Панель анализа" }),
  ).toBeVisible();
  await expect(screen.getByRole("group", { name: /продажи/ })).toHaveCount(0);
  await expect(screen.getByText(/с уточнениями|без уточнений/i)).toHaveCount(0);
  await screen.getByRole("button", { name: "Готово" }).click();
  await expect(screen.getByText("Это было последнее задание")).toBeVisible();
  await expect(field).toHaveCount(0);

  await page.reload();
  await row("T2").getByRole("combobox").click();
  await page.getByRole("option", { name: "Да" }).click();
  await expect(row("T2").getByRole("combobox")).toHaveText("Да");
  expect(await violations(page)).toEqual([]);

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Скачать CSV" }).click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toMatch(new RegExp(`^${participant},T1,A,,1,1,\\d+$`, "m"));
  expect(csv).toMatch(new RegExp(`^${participant},T2,B,1,1,0,\\d+$`, "m"));
  expect(csv).not.toContain("@");
  expect(csv).not.toContain(email);
});

test("the study section is hidden from analysts", async ({ page }) => {
  await registerAndLogin(page);
  await expect(
    page.getByRole("link", { name: "Команда", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Исследование" })).toHaveCount(0);
  await page.goto("/study");
  await expect(
    page.getByText("Раздел доступен администратору БД"),
  ).toBeVisible();
});
