import type { User } from "./api/types";

/** Подписи ролей: администратор отвечает за подключённые базы данных. */
export const ROLE_LABEL: Record<User["role"], string> = {
  admin: "Администратор БД",
  analyst: "Аналитик",
};

export const initials = (user: Pick<User, "email" | "full_name">) =>
  (user.full_name
    ? user.full_name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
    : user.email.slice(0, 2)
  ).toUpperCase();
