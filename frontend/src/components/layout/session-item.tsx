"use client";

import { MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Session } from "@/lib/api/types";
import { useDeleteSession, useUpdateSession } from "@/lib/queries";
import { cn } from "@/lib/utils";

/**
 * Диалог в истории: ссылка и меню «⋯» — закрепить в избранном, переименовать
 * (поле прямо в строке: Enter сохраняет, Escape отменяет), удалить с подтверждением.
 */
export function SessionItem({
  session,
  active,
  onNavigate,
}: {
  session: Session;
  active: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const update = useUpdateSession();
  const remove = useDeleteSession();
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // после «Переименовать» меню не возвращает фокус на «⋯»: иначе поле сразу закроется
  const keepFocus = useRef(false);
  const href = `/chat/${session.id}`;

  function rename(title: string) {
    setRenaming(false);
    const next = title.trim();
    if (!next || next === session.title) return;
    update.mutate(
      { id: session.id, title: next },
      { onError: () => toast.error("Не удалось переименовать диалог") },
    );
  }

  function togglePin() {
    update.mutate(
      { id: session.id, pinned: !session.pinned },
      { onError: () => toast.error("Не удалось изменить избранное") },
    );
  }

  function confirmDelete() {
    remove.mutate(session.id, {
      onSuccess: () => {
        setConfirming(false);
        // открытый диалог исчез — остаётся новый чат
        if (active) router.push("/chat");
      },
      onError: (error) =>
        toast.error(
          error instanceof Error && error.message
            ? error.message
            : "Не удалось удалить диалог",
        ),
    });
  }

  if (renaming)
    return (
      <li>
        <input
          autoFocus
          aria-label="Название диалога"
          defaultValue={session.title}
          maxLength={200}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => rename(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setRenaming(false);
          }}
          className="h-9 w-full rounded-[10px] bg-card px-3 text-[13px] ring-2 ring-ring outline-none"
        />
      </li>
    );

  return (
    <li
      className={cn(
        "group/item relative flex items-center rounded-[10px] hover:bg-muted",
        (active || menuOpen) && "bg-muted",
      )}
    >
      <Link
        href={href}
        onClick={onNavigate}
        title={session.title}
        aria-current={active ? "page" : undefined}
        className={cn(
          "block min-w-0 flex-1 truncate rounded-[10px] py-2 pr-8 pl-3 text-[13px] text-foreground/85 outline-none focus-visible:ring-2 focus-visible:ring-ring",
          active && "text-foreground",
        )}
      >
        {session.title}
      </Link>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          aria-label={`Действия с диалогом «${session.title}»`}
          className={cn(
            "absolute right-1 flex size-7 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-background/60 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
            // на телефоне наведения нет — кнопка видна всегда
            "md:opacity-0 md:group-hover/item:opacity-100",
            (active || menuOpen) && "md:opacity-100",
          )}
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="right"
          className="w-48"
          onCloseAutoFocus={(e) => {
            if (keepFocus.current) e.preventDefault();
            keepFocus.current = false;
          }}
        >
          <DropdownMenuItem onSelect={togglePin}>
            {session.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
            {session.pinned ? "Убрать из избранного" : "В избранное"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              keepFocus.current = true;
              setRenaming(true);
            }}
          >
            <Pencil aria-hidden />
            Переименовать
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setConfirming(true)}
          >
            <Trash2 aria-hidden />
            Удалить
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Удалить диалог?</DialogTitle>
            <DialogDescription>
              «{session.title}» и все ответы в нём будут удалены. Это нельзя
              отменить.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Отмена
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              disabled={remove.isPending}
            >
              Удалить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
