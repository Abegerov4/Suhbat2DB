"use client";

import { NextIntlClientProvider } from "next-intl";
import { useEffect } from "react";

import { setFormatLocale } from "@/lib/format";

import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

import { INTL_LOCALE, useLocale } from "./locale";

const MESSAGES = { ru, kk, en };

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const locale = useLocale();
  // форматтеры чисел и дат читают язык до отрисовки дочерних компонентов
  setFormatLocale(INTL_LOCALE[locale]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={MESSAGES[locale]}
      timeZone="Asia/Almaty"
    >
      {children}
    </NextIntlClientProvider>
  );
}
