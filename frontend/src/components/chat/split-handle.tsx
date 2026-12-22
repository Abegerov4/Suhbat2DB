"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

/**
 * Доля чата по умолчанию и пределы. Панели нужно больше места, чем чату:
 * уже 460 px в её шапке обрезается заголовок, а вкладки не помещаются.
 */
export const DEFAULT_SPLIT = 0.5;
const MIN_CHAT_PX = 360;
const MIN_PANEL_PX = 460;
const STEP = 0.05;

export function clampSplit(ratio: number, width: number) {
  if (width < MIN_CHAT_PX + MIN_PANEL_PX) return DEFAULT_SPLIT;
  const min = MIN_CHAT_PX / width;
  const max = 1 - MIN_PANEL_PX / width;
  return Math.min(max, Math.max(min, ratio));
}

/**
 * Разделитель между чатом и панелью анализа. Тянется мышью или пальцем,
 * стрелками меняет ширину на 5%, двойной клик или Home возвращает поровну.
 */
export function SplitHandle({
  ratio,
  container,
  onChange,
  onCommit,
  onDragChange,
}: {
  ratio: number;
  container: React.RefObject<HTMLDivElement | null>;
  onChange: (ratio: number) => void;
  onCommit: (ratio: number) => void;
  onDragChange: (dragging: boolean) => void;
}) {
  const t = useTranslations("split");
  const last = useRef(ratio);

  const width = () => container.current?.getBoundingClientRect().width ?? 0;

  function fromPointer(clientX: number) {
    const rect = container.current?.getBoundingClientRect();
    if (!rect) return ratio;
    return clampSplit((clientX - rect.left) / rect.width, rect.width);
  }

  function set(next: number, commit: boolean) {
    last.current = clampSplit(next, width());
    onChange(last.current);
    if (commit) onCommit(last.current);
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t("label")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      tabIndex={0}
      title={t("hint")}
      className="group flex h-full cursor-col-resize touch-none items-center justify-center outline-none"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        onDragChange(true);
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        set(fromPointer(e.clientX), false);
      }}
      onPointerUp={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        e.currentTarget.releasePointerCapture(e.pointerId);
        onDragChange(false);
        onCommit(last.current);
      }}
      onPointerCancel={() => onDragChange(false)}
      onDoubleClick={() => set(DEFAULT_SPLIT, true)}
      onKeyDown={(e) => {
        const keys: Record<string, number> = {
          ArrowLeft: ratio - STEP,
          ArrowRight: ratio + STEP,
          Home: DEFAULT_SPLIT,
        };
        if (!(e.key in keys)) return;
        e.preventDefault();
        set(keys[e.key], true);
      }}
    >
      <span
        aria-hidden
        className="h-10 w-1 rounded-full bg-border transition-colors group-hover:bg-muted-foreground/60 group-focus-visible:bg-ring group-active:bg-ring"
      />
    </div>
  );
}
