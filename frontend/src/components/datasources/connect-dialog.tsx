"use client";

import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { GlowInput } from "@/components/ui/glow-input";
import { Spinner } from "@/components/ui/spinner";
import { ApiError } from "@/lib/api/client";
import { useCreateDatasource } from "@/lib/queries";

export function ConnectDialog() {
  const t = useTranslations("connect");
  const [open, setOpen] = useState(false);
  const create = useCreateDatasource();
  const error = create.error instanceof ApiError ? create.error : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) create.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button className="h-10 rounded-full px-4">
          <Plus aria-hidden />
          {t("connect")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            create.mutate(
              {
                name: String(form.get("name")).trim(),
                connection_url: String(form.get("connection_url")).trim(),
              },
              {
                onSuccess: (d) => {
                  setOpen(false);
                  toast.success(t("connected", { name: d.name }));
                },
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="py-4">
            {error && (
              <Alert variant="destructive">
                <AlertTitle>{t("failed")}</AlertTitle>
                <AlertDescription className="break-words">
                  {error.message}
                </AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="ds-name">{t("name")}</FieldLabel>
              <GlowInput
                id="ds-name"
                name="name"
                required
                maxLength={200}
                placeholder={t("namePlaceholder")}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ds-url">{t("url")}</FieldLabel>
              <GlowInput
                id="ds-url"
                name="connection_url"
                required
                maxLength={2000}
                autoComplete="off"
                spellCheck={false}
                placeholder="postgresql://reader:password@host:5432/db"
                className="font-mono text-xs"
              />
              <FieldDescription>{t("urlHint")}</FieldDescription>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Spinner />}
              {t("connect")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
