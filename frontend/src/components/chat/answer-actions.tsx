"use client";

import { Check, Copy, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { motion } from "motion/react";

import { Button } from "@/components/ui/button";
import { DUR, EASE_OUT } from "@/lib/motion-tokens";

import { ACTION, FeedbackButtons } from "./feedback-buttons";

/** Под ответом: копировать, оценить, задать тот же вопрос заново. */
export function AnswerActions({
  text,
  messageId,
  onRegenerate,
}: {
  text: string;
  messageId?: string;
  onRegenerate?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Не удалось скопировать");
    }
  }
  return (
    <motion.div
      className="flex flex-wrap items-start gap-1 *:animate-in *:fade-in *:fill-mode-both *:duration-300 [&>*:nth-child(2)]:delay-[40ms] [&>*:nth-child(3)]:delay-[80ms] [&>*:nth-child(4)]:delay-[120ms]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: DUR.enter, ease: EASE_OUT }}
    >
      {text && (
        <Button
          variant="ghost"
          size="icon-sm"
          className={ACTION}
          aria-label="Копировать ответ"
          onClick={() => void copy()}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </Button>
      )}
      {messageId && <FeedbackButtons messageId={messageId} />}
      {onRegenerate && (
        <Button
          variant="ghost"
          size="icon-sm"
          className={ACTION}
          aria-label="Ответить заново"
          onClick={onRegenerate}
        >
          <RefreshCw aria-hidden />
        </Button>
      )}
    </motion.div>
  );
}
