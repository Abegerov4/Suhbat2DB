"use client";

import { useTranslations } from "next-intl";
import { Check, CircleX, Copy, Wrench } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Attempt } from "@/lib/turn";
import { formatSql } from "@/lib/format-sql";
import { HANG_CH, highlightSql } from "@/lib/highlight";

export function SqlCode({ sql }: { sql: string }) {
  const t = useTranslations("sql");
  const [html, setHtml] = useState<{ sql: string; html: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // показывается отформатированный запрос, копируется исходный
  const shown = useMemo(() => formatSql(sql), [sql]);

  useEffect(() => {
    let alive = true;
    highlightSql(shown)
      .then((h) => alive && setHtml({ sql, html: h }))
      .catch(() => alive && setHtml(null));
    return () => {
      alive = false;
    };
  }, [sql, shown]);

  async function copy() {
    await navigator.clipboard.writeText(sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="group relative min-w-0 rounded-lg border bg-muted/40">
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={copy}
        className="absolute top-1.5 right-1.5"
        aria-label={copied ? t("copied") : t("copy")}
      >
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      </Button>
      {html?.sql === sql ? (
        <div
          className="overflow-x-auto p-3 pr-10 font-mono text-xs leading-relaxed [font-variant-ligatures:none] [&_pre]:bg-transparent! [&_pre]:whitespace-pre-wrap"
          // HTML формирует shiki из текста SQL: все символы экранированы
          dangerouslySetInnerHTML={{ __html: html.html }}
        />
      ) : (
        <pre className="p-3 pr-10 font-mono text-xs leading-relaxed [font-variant-ligatures:none] whitespace-pre-wrap">
          {shown.split("\n").map((line, i) => {
            const hang = line.length - line.trimStart().length + HANG_CH;
            return (
              <span
                key={i}
                className="block"
                style={{ paddingLeft: `${hang}ch`, textIndent: `-${hang}ch` }}
              >
                {line}
              </span>
            );
          })}
        </pre>
      )}
    </div>
  );
}

/** SQL последней попытки и, если была самокоррекция, предыдущие попытки с причиной отказа. */
export function SqlPanel({ attempts }: { attempts: Attempt[] }) {
  const t = useTranslations("sql");
  const tv = useTranslations("validation");
  const current = attempts.at(-1);
  if (!current) {
    return <p className="text-sm text-muted-foreground">{t("none")}</p>;
  }
  const previous = attempts.slice(0, -1);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">{t("final")}</p>
          {attempts.length > 1 && (
            <Badge variant="secondary" className="gap-1">
              <Wrench className="size-3" aria-hidden />
              {t("attempt", { n: current.attempt })}
            </Badge>
          )}
        </div>
        <SqlCode sql={current.sql} />
      </div>
      {previous.length > 0 && (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium">{t("selfCorrection")}</p>
          {previous.map((a) => {
            const failed = a.levels.find((l) => !l.passed);
            return (
              <div
                key={a.attempt}
                className="flex flex-col gap-2 rounded-lg border border-dashed p-3"
              >
                <p className="flex items-start gap-1.5 text-xs">
                  <CircleX
                    className="mt-px size-3.5 shrink-0 text-status-critical"
                    aria-hidden
                  />
                  <span>
                    {failed
                      ? t("stoppedAt", {
                          n: a.attempt,
                          level: tv(`levels.${failed.name}`),
                        })
                      : t("stopped", { n: a.attempt })}
                    {failed && (
                      <>
                        {" "}
                        {failed.message}
                        {failed.hint && (
                          <span className="text-muted-foreground">
                            {" "}
                            {t("hint", { hint: failed.hint })}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </p>
                <SqlCode sql={a.sql} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
