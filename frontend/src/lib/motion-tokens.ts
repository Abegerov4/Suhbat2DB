/**
 * Единые кривые и длительности анимаций интерфейса. Анимируются только
 * transform, opacity, filter и clip-path; при «уменьшить движение» остаётся fade.
 * Исключение — колонки чата и панели анализа (grid-template-columns): у
 * колонки с текстом размер нельзя менять через scale, текст бы растягивался.
 */

/** easeOutQuint — основная кривая: быстрый старт, мягкая остановка. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
/** easeInOutCubic — для смены темы «шторкой». */
export const EASE_THEME = [0.65, 0, 0.35, 1] as const;

export const cssEase = (e: readonly number[]) =>
  `cubic-bezier(${e.join(", ")})`;

/** Длительности в секундах (Motion) — в мс удобно умножить на 1000. */
export const DUR = {
  micro: 0.18,
  enter: 0.35,
  page: 0.45,
  theme: 0.8,
  count: 1.0,
} as const;

/** Шаг между элементами при появлении по очереди, в секундах. */
export const STAGGER = {
  bars: 0.018,
  nav: 0.03,
  rows: 0.04,
  cards: 0.06,
  segments: 0.08,
} as const;

/** Пауза перед бейджами: появляются после того, как число добежало. */
export const BADGE_DELAY = 0.6;

/** easeOutExpo для счётчиков. */
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
