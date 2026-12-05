import type { Metadata } from "next";

import { AppSidebar, MobileBar } from "@/components/layout/app-sidebar";

// шаблон повторяется: строковый title в layout сбрасывает шаблон корня для вложенных страниц
export const metadata: Metadata = {
  title: { default: "Главная", template: "%s · Suhbat2DB" },
};

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    // серый фон страницы и светлое «окно» приложения с боковой панелью
    <div className="min-h-svh bg-page md:p-4">
      <div className="flex min-h-svh gap-3 bg-background md:min-h-[calc(100svh-2rem)] md:rounded-[28px] md:p-3">
        <AppSidebar />
        {/* min-w-0: иначе таблицы внутри растягивают страницу */}
        <main className="min-w-0 flex-1 px-4 pt-3 pb-6 md:px-4 md:pt-4 md:pb-4">
          <MobileBar />
          {children}
        </main>
      </div>
    </div>
  );
}
