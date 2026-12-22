import { useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const STEPS = ["ask", "clarify", "check"] as const;

/**
 * Первые шаги, пока у пользователя нет ни одного вопроса. Своей кнопки нет:
 * главное действие экрана одно, «Новый диалог» в заголовке.
 */
export function GettingStarted() {
  const t = useTranslations("start");
  return (
    <Card className="rounded-2xl ring-0">
      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex-1">
            <h2 className="text-xl font-semibold">{t("title")}</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              {t("text")}
            </p>
          </div>
        </div>
        <Separator />
        <ol className="grid gap-6 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="font-mono text-xs text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>
                <span className="block text-sm font-medium">
                  {t(`steps.${step}.title`)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t(`steps.${step}.text`)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
