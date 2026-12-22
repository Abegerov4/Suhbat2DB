import type { Metadata } from "next";
import { JetBrains_Mono, Manrope } from "next/font/google";

import { SplashScreen } from "@/components/brand/splash-screen";
import { Providers } from "@/components/providers";

import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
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
      className={`${manrope.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <SplashScreen />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
