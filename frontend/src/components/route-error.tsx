"use client";

import { useEffect } from "react";

import { StatusPage } from "@/components/status-page";

/** Содержимое error.tsx: ошибка уходит в консоль, пользователь видит понятный экран. */
export function RouteError({
  error,
  retry,
  className,
}: {
  error: unknown;
  retry: () => void;
  className?: string;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // digest есть только у ошибок с сервера: по нему ищут запись в логах
  const digest =
    error instanceof Error && "digest" in error
      ? String(error.digest)
      : undefined;
  return (
    <StatusPage
      kind="crash"
      digest={digest}
      onRetry={retry}
      className={className}
    />
  );
}
