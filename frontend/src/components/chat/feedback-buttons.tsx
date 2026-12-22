"use client";

import { useTranslations } from "next-intl";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EASE_OUT } from "@/lib/motion-tokens";
import { useFeedback } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** Кнопка-иконка под ответом: серая, темнеет при наведении. */
export const ACTION =
  "size-8 rounded-lg text-muted-foreground ring-1 ring-border hover:text-foreground";

/** 👍/👎 уходит в БД и в Langfuse (score user_feedback по trace_id ответа). */
export function FeedbackButtons({ messageId }: { messageId: string }) {
  const t = useTranslations("feedback");
  const feedback = useFeedback();
  const [score, setScore] = useState<1 | -1 | null>(null);
  const [commenting, setCommenting] = useState(false);
  const [comment, setComment] = useState("");

  function send(value: 1 | -1, text?: string) {
    setScore(value);
    feedback.mutate(
      { messageId, score: value, comment: text || undefined },
      {
        onSuccess: () => {
          if (text) toast.success(t("thanks"));
        },
        onError: (e) => {
          setScore(null);
          toast.error(e.message);
        },
      },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          className={ACTION}
          aria-label={t("useful")}
          aria-pressed={score === 1}
          onClick={() => {
            setCommenting(false);
            send(1);
          }}
        >
          <motion.span
            key={score === 1 ? "on" : "off"}
            className="flex"
            animate={score === 1 ? { scale: [1, 1.2, 1] } : { scale: 1 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
          >
            <ThumbsUp
              className={cn(score === 1 && "fill-current text-status-good")}
              aria-hidden
            />
          </motion.span>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={ACTION}
          aria-label={t("notUseful")}
          aria-pressed={score === -1}
          onClick={() => {
            send(-1);
            setCommenting(true);
          }}
        >
          <motion.span
            key={score === -1 ? "on" : "off"}
            className="flex"
            animate={score === -1 ? { scale: [1, 1.2, 1] } : { scale: 1 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
          >
            <ThumbsDown
              className={cn(
                score === -1 && "fill-current text-status-critical",
              )}
              aria-hidden
            />
          </motion.span>
        </Button>
      </div>
      {commenting && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(-1, comment.trim());
            setCommenting(false);
          }}
        >
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("placeholder")}
            maxLength={2000}
            rows={2}
            aria-label={t("commentLabel")}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!comment.trim()}>
              {t("send")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setCommenting(false)}
            >
              {t("skip")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
