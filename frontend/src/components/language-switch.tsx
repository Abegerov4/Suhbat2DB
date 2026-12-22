"use client";

import { Languages } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  LOCALE_NAMES,
  LOCALES,
  setLocale,
  useLocale,
  type Locale,
} from "@/i18n/locale";

/** Выбор языка до входа: на страницах входа и регистрации. */
export function LanguageSwitch() {
  const t = useTranslations("nav");
  const locale = useLocale();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-9 items-center gap-2 rounded-full px-3 text-[13px] font-medium text-muted-foreground ring-1 ring-border transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <Languages className="size-4" strokeWidth={1.5} aria-hidden />
        {/* видимый текст входит в доступное имя (WCAG 2.5.3) */}
        <span className="sr-only">{t("language")}: </span>
        {LOCALE_NAMES[locale]}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={(v) => setLocale(v as Locale)}
        >
          {LOCALES.map((l) => (
            <DropdownMenuRadioItem key={l} value={l}>
              {LOCALE_NAMES[l]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
