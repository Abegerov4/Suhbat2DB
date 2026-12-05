import { flushSync } from "react-dom";

import { cssEase, DUR, EASE_THEME } from "./motion-tokens";

/**
 * Смена темы «шторкой»: новая тема открывается слева направо поверх старой.
 * Снимок старого экрана и новый экран даёт View Transitions API, а шторка —
 * clip-path на ::view-transition-new(root). Без API или при «уменьшить
 * движение» тема меняется сразу.
 */
export function toggleThemeWithWipe(
  next: string,
  setTheme: (theme: string) => void,
) {
  const root = document.documentElement;
  const resolved =
    next === "system"
      ? matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : next;
  const apply = () => {
    // класс ставится сразу: снимок «после» должен уже быть в новой теме
    root.classList.toggle("dark", resolved === "dark");
    flushSync(() => setTheme(next));
  };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduced) return apply();

  const transition = document.startViewTransition(apply);
  void transition.ready.then(() => {
    root.animate(
      { clipPath: ["inset(0 100% 0 0)", "inset(0 0 0 0)"] },
      {
        duration: DUR.theme * 1000,
        easing: cssEase(EASE_THEME),
        pseudoElement: "::view-transition-new(root)",
      },
    );
  });
}
