import type { Metadata } from "next";
import { JetBrains_Mono, Manrope, Onest } from "next/font/google";

import { Providers } from "@/components/providers";

import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
});

// В Manrope нет ә, ғ, қ, ң, ұ: браузер подставлял Arial посреди слова.
// Для казахского интерфейса — похожий Onest (globals.css), остальным он не загружается.
const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: { default: "Suhbat2DB", template: "%s · Suhbat2DB" },
  description: "Диалоговый анализ реляционных данных с ИИ-агентом",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      suppressHydrationWarning // next-themes ставит класс темы до гидрации
      className={`${manrope.variable} ${onest.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
