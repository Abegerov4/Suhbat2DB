import { useTranslations } from "next-intl";
import {
  Ban,
  CircleStop,
  RotateCw,
  ShieldAlert,
  TriangleAlert,
  WifiOff,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { AgentError } from "@/lib/api/types";

const KIND: Record<string, typeof Ban> = {
  refused: Ban,
  unsafe_input: ShieldAlert,
  unsafe_sql: ShieldAlert,
  out_of_scope: Ban,
  max_attempts: TriangleAlert,
  cannot_answer: TriangleAlert,
  no_connection: WifiOff,
  connection_lost: WifiOff,
  cancelled: CircleStop,
};

/** Отказ или ошибка — отдельная карточка с понятным текстом, а не всплывающее уведомление. */
export function ErrorCard({
  error,
  onRetry,
}: {
  error: AgentError;
  onRetry?: () => void;
}) {
  const t = useTranslations("errors");
  const kind = {
    icon: KIND[error.code] ?? TriangleAlert,
    title: t.has(`kinds.${error.code}`) ? t(`kinds.${error.code}`) : t("agent"),
  };
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-status-critical/40 bg-status-critical/5 p-4"
    >
      <kind.icon
        className="mt-0.5 size-4 shrink-0 text-status-critical"
        aria-hidden
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm font-medium">{kind.title}</p>
        <p className="text-sm text-muted-foreground">
          {/* обрыв связи определяет сам браузер: текст на языке интерфейса */}
          {error.code === "connection_lost"
            ? t("connectionLost")
            : error.message}
        </p>
        {onRetry && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="mt-2 self-start"
          >
            <RotateCw aria-hidden />
            {t("retry")}
          </Button>
        )}
      </div>
    </div>
  );
}
