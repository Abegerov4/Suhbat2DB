"use client";

import { useEffect } from "react";

import { useLocale } from "@/i18n/locale";

import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

const TEXT = { ru: ru.statusPage, kk: kk.statusPage, en: en.statusPage };

/**
 * Сбой корневого layout. Страница заменяет его целиком, поэтому не использует
 * провайдеры, шрифты и стили приложения: они сами могли быть причиной.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const locale = useLocale();
  const t = TEXT[locale];
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang={locale} style={{ colorScheme: "light dark" }}>
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          display: "grid",
          placeContent: "center",
          justifyItems: "center",
          gap: 16,
          padding: 24,
          boxSizing: "border-box",
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <title>{`${t.crashTitle} · Suhbat2DB`}</title>
        <h1 style={{ margin: 0, fontSize: 24 }}>{t.crashTitle}</h1>
        <p style={{ margin: 0, maxWidth: 420, lineHeight: 1.5 }}>
          {t.crashText}
        </p>
        <button
          type="button"
          onClick={retry}
          style={{
            font: "inherit",
            fontWeight: 600,
            color: "inherit",
            background: "transparent",
            border: "1px solid currentColor",
            borderRadius: 8,
            padding: "10px 18px",
            cursor: "pointer",
          }}
        >
          {t.retry}
        </button>
        {/* обычная ссылка: полная перезагрузка заново собирает layout */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" style={{ color: "inherit", textDecoration: "underline" }}>
          {t.home}
        </a>
      </body>
    </html>
  );
}
