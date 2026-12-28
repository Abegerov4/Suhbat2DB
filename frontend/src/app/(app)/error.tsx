"use client";

import { RouteError } from "@/components/route-error";

/** Ошибка внутри приложения: боковая панель остаётся, можно уйти на другую страницу. */
export default function AppError(props: { error: unknown; retry: () => void }) {
  return <RouteError {...props} className="min-h-[70svh]" />;
}
