"use client";

import { useSyncExternalStore } from "react";

export const LOCALES = ["ru", "kk", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ru";

/** Название языка на нём самом: так его узнает тот, кто им владеет. */
export const LOCALE_NAMES: Record<Locale, string> = {
  ru: "Русский",
  kk: "Қазақша",
  en: "English",
};

/** Код для Intl: числа и даты в формате выбранного языка. */
export const INTL_LOCALE: Record<Locale, string> = {
  ru: "ru-RU",
  kk: "kk-KZ",
  en: "en-US",
};

const KEY = "suhbat2db.locale";

const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);

function read(): Locale {
  try {
    const v = localStorage.getItem(KEY);
    return isLocale(v) ? v : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(KEY, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(KEY, notify);
  };
}

/**
 * Язык интерфейса хранится в браузере. На сервере страница рендерится на русском:
 * cookie в корневом layout сделал бы его динамическим и сломал бы кэш
 * (cacheComponents). Поэтому при казахском и английском первая отрисовка на миг
 * русская, выбранный язык появляется после гидрации.
 */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_LOCALE);
}

export function setLocale(locale: Locale) {
  try {
    localStorage.setItem(KEY, locale);
  } catch {}
  window.dispatchEvent(new Event(KEY));
}
