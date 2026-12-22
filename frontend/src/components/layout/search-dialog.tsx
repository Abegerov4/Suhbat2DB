"use client";

import { useTranslations } from "next-intl";
import { Pin, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import type { Session } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { useSessionSearch, useSessions } from "@/lib/queries";
import { cn } from "@/lib/utils";

const SEARCH_DELAY_MS = 200;

type Found = { session: Session; snippet: string | null };

/** Текст с подсвеченным совпадением (без учёта регистра). */
function Highlight({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent text-brand-text">
        {text.slice(at, at + query.length)}
      </mark>
      {text.slice(at + query.length)}
    </>
  );
}

/** Значение, которое меняется не чаще, чем раз в delay мс (пока пользователь печатает). */
function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Поиск по диалогам: по названию и по тексту переписки (вопросы и ответы агента).
 * Стрелки выбирают строку, Enter открывает.
 */
export function SearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("search");
  const sessions = useSessions();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const q = query.trim();
  const remote = useSessionSearch(useDebounced(q, SEARCH_DELAY_MS));

  // одна буква — фильтр по названиям на месте; с двух букв — поиск и по переписке
  const byTitle: Found[] = (sessions.data ?? [])
    .filter((s) => s.title.toLowerCase().includes(q.toLowerCase()))
    .map((session) => ({ session, snippet: null }));
  const found: Found[] =
    q.length >= 2 && remote.data
      ? remote.data.map((h) => ({
          session: h.session,
          snippet: h.snippet ?? null,
        }))
      : byTitle;
  const current = Math.min(sel, Math.max(0, found.length - 1));
  const searching = q.length >= 2 && remote.isFetching;

  function go(s: Session) {
    onOpenChange(false);
    router.push(`/chat/${s.id}`);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        setQuery("");
        setSel(0);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="top-[14vh] translate-y-0 gap-0 rounded-2xl p-2 sm:max-w-140"
      >
        <DialogTitle className="sr-only">{t("title")}</DialogTitle>
        <DialogDescription className="sr-only">
          {t("description")}
        </DialogDescription>
        <div className="flex items-center gap-2 border-b px-2 pb-2">
          <Search
            className={cn(
              "size-4 text-muted-foreground",
              searching && "animate-pulse",
            )}
            aria-hidden
          />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (found.length)
                  setSel(
                    (current +
                      (e.key === "ArrowDown" ? 1 : -1) +
                      found.length) %
                      found.length,
                  );
              }
              if (e.key === "Enter" && found[current]) {
                e.preventDefault();
                go(found[current].session);
              }
            }}
            placeholder={t("placeholder")}
            aria-label={t("label")}
            className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-muted-foreground"
          />
          <Kbd>Esc</Kbd>
        </div>
        <ul className="max-h-96 overflow-y-auto" aria-label={t("results")}>
          {found.length ? (
            found.map(({ session: s, snippet }, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => go(s)}
                  onMouseEnter={() => setSel(i)}
                  className={cn(
                    "mt-1 flex w-full flex-col gap-0.5 rounded-lg px-3 py-2 text-left outline-none",
                    i === current && "bg-muted",
                  )}
                >
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                      {s.pinned && (
                        <Pin
                          className="size-3 shrink-0 text-muted-foreground"
                          aria-label={t("pinned")}
                        />
                      )}
                      <span className="truncate">
                        <Highlight text={s.title} query={q} />
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(s.created_at)}
                    </span>
                  </span>
                  {snippet && (
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      <Highlight text={snippet} query={q} />
                    </span>
                  )}
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-4 text-sm text-muted-foreground">
              {searching ? t("searching") : t("nothing")}
            </li>
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
