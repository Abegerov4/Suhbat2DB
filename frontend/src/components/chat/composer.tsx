"use client";

import { useTranslations } from "next-intl";
import { ArrowUp, Sparkles, Square } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { loadDraft, noSubscribe, onExample, saveDraft } from "@/lib/draft";
import { DUR, EASE_OUT } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

const MAX = 2000;

/**
 * Ввод вопроса: Enter — отправить, Shift+Enter — новая строка. Черновик
 * сохраняется по `draftKey`, пример из панели инструментов подставляется в поле.
 */
export function Composer({
  onSend,
  onStop,
  busy,
  disabled,
  placeholder,
  draftKey,
  hero = false,
}: {
  onSend: (text: string) => void;
  onStop?: () => void | Promise<void>;
  busy: boolean;
  disabled?: boolean;
  placeholder?: string;
  draftKey?: string;
  /** крупное поле главного экрана */
  hero?: boolean;
}) {
  const t = useTranslations("composer");
  // сохранённый черновик читается только в браузере; до первой правки показывается он
  const stored = useSyncExternalStore(
    noSubscribe,
    () => (draftKey ? loadDraft(draftKey) : ""),
    () => "",
  );
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? stored;
  const restored = hero && edited === null && stored !== "";
  const field = useRef<HTMLTextAreaElement>(null);
  const canSend = text.trim().length > 0 && !busy && !disabled;

  useEffect(() => {
    // на компьютере курсор сразу в поле; на телефоне клавиатура не выезжает сама
    if (hero && matchMedia("(pointer: fine)").matches) field.current?.focus();
  }, [hero]);

  useEffect(
    () =>
      onExample((example) => {
        change(example);
        const el = field.current;
        el?.focus();
        el?.setSelectionRange(example.length, example.length);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- change зависит только от draftKey
    [draftKey],
  );

  function change(value: string) {
    const next = value.slice(0, MAX);
    setEdited(next);
    if (draftKey) saveDraft(draftKey, next);
  }

  function submit() {
    if (!canSend) return;
    onSend(text.trim());
    change("");
  }

  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) void onStop?.();
        else submit();
      }}
    >
      <div className="rounded-2xl bg-card p-3 pl-4 shadow-[0_8px_24px_rgb(0_0_0/5%)] ring-1 ring-border transition-shadow duration-150 focus-within:ring-2 focus-within:ring-foreground/25">
        <textarea
          ref={field}
          data-composer
          value={text}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder ?? t("placeholder")}
          aria-label={t("label")}
          disabled={disabled}
          rows={hero ? 2 : 1}
          className={cn(
            "field-sizing-content block max-h-48 w-full resize-none bg-transparent py-1 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60",
            hero && "min-h-12",
          )}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-[13px] font-medium">
            <Sparkles className="size-4" strokeWidth={1.5} aria-hidden />
            {t("assistant")}
          </span>
          <Button
            type="submit"
            size="icon"
            disabled={!busy && !canSend}
            className="relative size-9 rounded-full"
            aria-label={busy ? t("stop") : t("send")}
          >
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={busy ? "stop" : "send"}
                className="flex"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: DUR.micro, ease: EASE_OUT }}
              >
                {busy ? (
                  <Square className="size-3.5 fill-current" aria-hidden />
                ) : (
                  <ArrowUp className="size-4" aria-hidden />
                )}
              </motion.span>
            </AnimatePresence>
          </Button>
        </div>
      </div>
      {restored && (
        <p className="ml-4 text-xs text-muted-foreground">
          {t("draftRestored")}
        </p>
      )}
      {text.length > MAX * 0.8 && (
        <p className="px-1 text-right text-xs text-muted-foreground tabular-nums">
          {text.length}/{MAX}
        </p>
      )}
    </form>
  );
}
