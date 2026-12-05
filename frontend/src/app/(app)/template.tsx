"use client";

import { motion } from "motion/react";

import { DUR, EASE_OUT } from "@/lib/motion-tokens";

/**
 * Смена страницы: новый контент проявляется из лёгкого размытия. Боковая панель
 * в layout и не перемонтируется, поэтому остаётся на месте.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, filter: "blur(4px)" }}
      animate={{
        opacity: 1,
        filter: "blur(0px)",
        transitionEnd: { filter: "none" },
      }}
      transition={{ duration: DUR.enter, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}
