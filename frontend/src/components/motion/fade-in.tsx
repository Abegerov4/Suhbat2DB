"use client";

import { motion, type HTMLMotionProps } from "motion/react";

import { DUR, EASE_OUT, STAGGER } from "@/lib/motion-tokens";

/** Появление снизу: opacity 0 → 1 и сдвиг y → 0. */
export function FadeIn({
  delay = 0,
  y = 8,
  ...props
}: { delay?: number; y?: number } & HTMLMotionProps<"div">) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DUR.enter, ease: EASE_OUT, delay }}
      {...props}
    />
  );
}

/** Контейнер: дочерние StaggerItem появляются по очереди. */
export function Stagger({
  step = STAGGER.cards,
  delay = 0,
  ...props
}: { step?: number; delay?: number } & HTMLMotionProps<"div">) {
  return (
    <motion.div
      initial="hidden"
      animate="shown"
      variants={{
        hidden: {},
        shown: { transition: { staggerChildren: step, delayChildren: delay } },
      }}
      {...props}
    />
  );
}

export const staggerItem = (y = 8) => ({
  hidden: { opacity: 0, y },
  shown: {
    opacity: 1,
    y: 0,
    transition: { duration: DUR.enter, ease: EASE_OUT },
  },
});

export function StaggerItem({
  y = 8,
  ...props
}: { y?: number } & HTMLMotionProps<"div">) {
  return <motion.div variants={staggerItem(y)} {...props} />;
}
