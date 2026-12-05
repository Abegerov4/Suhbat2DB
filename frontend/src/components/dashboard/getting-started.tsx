import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const STEPS = [
  {
    title: "Задайте вопрос",
    text: "Обычным языком: «выручка по регионам за 2025 год».",
  },
  {
    title: "Ответьте на уточнение",
    text: "Если вопрос можно понять по-разному, агент спросит.",
  },
  {
    title: "Проверьте результат",
    text: "График, таблица, SQL и отчёт пяти уровней проверки.",
  },
];

/**
 * Первые шаги, пока у пользователя нет ни одного вопроса. Своей кнопки нет:
 * главное действие экрана одно, «Новый диалог» в заголовке.
 */
export function GettingStarted() {
  return (
    <Card className="rounded-2xl ring-0">
      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex-1">
            <h2 className="text-xl font-semibold">Начните первый диалог</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Демо-база с продажами в Казахстане уже подключена. Откройте
              «Диалоги» и спросите о данных своими словами.
            </p>
          </div>
        </div>
        <Separator />
        <ol className="grid gap-6 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <span className="font-mono text-xs text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>
                <span className="block text-sm font-medium">{step.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {step.text}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
