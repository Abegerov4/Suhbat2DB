import { expect, test } from "@playwright/test";

import { openMenu, registerAndLogin } from "./helpers";

test("unauthenticated user is redirected to login with return path", async ({
  page,
}) => {
  await page.goto("/datasources");
  await expect(page).toHaveURL("/login?next=%2Fdatasources");
  await expect(
    page.getByRole("heading", { name: "С возвращением", level: 1 }),
  ).toBeVisible();
});

test("registration opens the home overview; the token is not readable from JS", async ({
  page,
}) => {
  const email = await registerAndLogin(page);
  await expect(
    page.getByRole("heading", { name: "Главная", level: 1 }),
  ).toBeVisible();
  const menu = await openMenu(
    page,
    page.getByRole("button", { name: "Настройки" }),
  );
  await expect(menu.getByText(email)).toBeVisible();
  await page.keyboard.press("Escape");

  // команду видят все, настраивает её только администратор БД
  await page.getByRole("link", { name: "Команда", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: new RegExp(email) }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Настроить команду" }),
  ).toHaveCount(0);
  // аналитик видит продажи; устройство базы и работа агента — только у администратора
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Сводка продаж" }),
  ).toBeVisible();
  await expect(page.getByRole("tab", { name: "База данных" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Работа агента" })).toHaveCount(0);
  expect(await page.evaluate(() => document.cookie)).not.toContain("s2d_token");
});

test("wrong password shows an error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody@suhbat2db.kz");
  await page.getByLabel("Пароль").fill("wrong-password");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
