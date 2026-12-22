import { useTranslations } from "next-intl";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { Datasource } from "@/lib/api/types";

const STATUS = {
  ready: { icon: CircleCheck, className: "text-status-good" },
  indexing: {
    icon: LoaderCircle,
    className: "animate-spin text-muted-foreground",
  },
  error: {
    icon: CircleAlert,
    className: "text-status-critical",
  },
} as const;

/** Статус всегда с иконкой и подписью: цвет не единственный носитель смысла. */
export function DatasourceStatusBadge({
  status,
}: {
  status: Datasource["status"];
}) {
  const t = useTranslations("datasources");
  const s = STATUS[status];
  return (
    <Badge variant="outline" className="shrink-0 gap-1">
      <s.icon className={`size-3 ${s.className}`} aria-hidden />
      {t(`badge.${status}`)}
    </Badge>
  );
}
