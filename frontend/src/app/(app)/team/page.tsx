"use client";

import { useTranslations } from "next-intl";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";

import { SiteHeader } from "@/components/layout/site-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { TeamMember, User } from "@/lib/api/types";
import { formatDateTime, formatNumber } from "@/lib/format";
import {
  useCreateMember,
  useDeleteMember,
  useMe,
  useTeam,
  useTeamActivity,
  useUpdateMember,
} from "@/lib/queries";
import { initials } from "@/lib/roles";
import { cn } from "@/lib/utils";

const WEEK = 7 * 86_400_000;

/**
 * Статус по последнему диалогу: отдельного поля «онлайн» в системе нет.
 * Пола сотрудника система не знает, поэтому подписи без родовых окончаний
 * («не начинал/не начинала»).
 */
function status(member: TeamMember) {
  if (!member.last_active_at)
    return { label: "none", className: "ring-1 ring-border" } as const;
  if (Date.now() - new Date(member.last_active_at).getTime() < WEEK)
    return {
      label: "active",
      className: "bg-status-good/12 text-status-good",
    } as const;
  return {
    label: "idle",
    className: "bg-status-warning/14 text-status-warning",
  } as const;
}

const badge =
  "inline-flex rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap";

export default function TeamPage() {
  // ?manage=1 открывает режим управления из меню «⋯» в боковой панели
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
      <Team />
    </Suspense>
  );
}

function Team() {
  const t = useTranslations("team");
  const tRole = useTranslations("roles");
  const params = useSearchParams();
  const router = useRouter();
  const me = useMe();
  const isAdmin = me.data?.role === "admin";
  const team = useTeam();
  const activity = useTeamActivity(isAdmin);
  const manage = isAdmin && params.get("manage") === "1";
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [removing, setRemoving] = useState<User | null>(null);
  const adding = manage && params.get("add") === "1";

  const members = team.data ?? [];
  const stats = new Map(activity.data?.map((m) => [m.id, m]));
  const admins = members.filter((m) => m.role === "admin").length;

  function setManage(on: boolean) {
    router.replace(on ? "/team?manage=1" : "/team");
  }

  return (
    <>
      <SiteHeader
        title={t("title")}
        description={manage ? t("manageDescription") : t("description")}
      >
        {isAdmin && manage && (
          <Button
            className="h-10 rounded-full px-4"
            onClick={() => setEditing("new")}
          >
            <Plus aria-hidden />
            {t("add")}
          </Button>
        )}
        {isAdmin && (
          <Button
            variant="secondary"
            className="h-10 rounded-full bg-card px-4"
            aria-pressed={manage}
            onClick={() => setManage(!manage)}
          >
            {manage ? t("done") : t("configure")}
          </Button>
        )}
      </SiteHeader>

      {team.isError ? (
        <Alert variant="destructive">
          <AlertTitle>{t("loadFailed")}</AlertTitle>
          <AlertDescription>{team.error.message}</AlertDescription>
        </Alert>
      ) : (
        <div className="grid gap-3 2xl:grid-cols-[1fr_320px]">
          <section
            aria-label={t("members")}
            className="overflow-hidden rounded-2xl bg-card"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="w-full px-5 py-3 font-medium max-sm:px-4">
                      {t("columns.member")}
                    </th>
                    <th className="px-3 py-3 font-medium whitespace-nowrap max-sm:pr-4">
                      {t("columns.role")}
                    </th>
                    {isAdmin && (
                      <>
                        <th className="px-3 py-3 font-medium max-sm:hidden">
                          {t("columns.status")}
                        </th>
                        <th className="px-3 py-3 text-right font-medium max-sm:hidden">
                          {t("columns.questions")}
                        </th>
                        <th className="px-5 py-3 text-right font-medium whitespace-nowrap max-md:hidden">
                          {t("columns.last")}
                        </th>
                      </>
                    )}
                    {manage && (
                      <th className="px-4 py-3">
                        <span className="sr-only">{t("columns.actions")}</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {team.isPending
                    ? Array.from({ length: 5 }, (_, i) => (
                        <tr key={i} className="border-t">
                          <td colSpan={6} className="px-5 py-3">
                            <Skeleton className="h-10" />
                          </td>
                        </tr>
                      ))
                    : members.map((m) => {
                        const self = m.id === me.data?.id;
                        const st = stats.get(m.id);
                        const s = st && status(st);
                        return (
                          <tr key={m.id} className="border-t">
                            <td className="max-w-0 min-w-56 px-5 py-3 max-sm:min-w-40 max-sm:px-4">
                              <div className="flex items-center gap-3">
                                <span
                                  aria-hidden
                                  className={cn(
                                    "flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold",
                                    m.role === "admin" &&
                                      "bg-primary text-primary-foreground",
                                  )}
                                >
                                  {initials(m)}
                                </span>
                                <span className="min-w-0">
                                  <span className="block font-semibold break-words">
                                    {m.full_name ?? m.email}
                                    {self && (
                                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                                        {t("you")}
                                      </span>
                                    )}
                                  </span>
                                  <span className="block truncate text-xs text-muted-foreground">
                                    {m.position ? `${m.position} · ` : ""}
                                    {m.email}
                                  </span>
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-3 max-sm:pr-4">
                              <span
                                className={cn(
                                  badge,
                                  m.role === "admin"
                                    ? "bg-primary text-primary-foreground"
                                    : "ring-1 ring-border",
                                )}
                              >
                                {tRole(m.role)}
                              </span>
                            </td>
                            {isAdmin && (
                              <>
                                <td className="px-3 py-3 max-sm:hidden">
                                  {s && (
                                    <span className={cn(badge, s.className)}>
                                      {t(`status.${s.label}`)}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-right tabular-nums max-sm:hidden">
                                  {st ? formatNumber(st.questions) : "—"}
                                </td>
                                <td className="px-5 py-3 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums max-md:hidden">
                                  {st?.last_active_at
                                    ? formatDateTime(st.last_active_at)
                                    : "—"}
                                </td>
                              </>
                            )}
                            {manage && (
                              <td className="px-4 py-3">
                                <DropdownMenu>
                                  <DropdownMenuTrigger
                                    aria-label={t("actionsFor", {
                                      name: m.full_name ?? m.email,
                                    })}
                                    className="flex size-8 items-center justify-center rounded-lg text-muted-foreground ring-1 ring-border outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                                  >
                                    <MoreHorizontal
                                      className="size-4"
                                      aria-hidden
                                    />
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      onSelect={() => setEditing(m)}
                                    >
                                      <Pencil aria-hidden />
                                      {t("edit")}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      variant="destructive"
                                      disabled={self}
                                      onSelect={() => setRemoving(m)}
                                    >
                                      <Trash2 aria-hidden />
                                      {t("remove")}
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            </div>
            {team.isSuccess && (
              <p className="border-t px-5 py-4 text-[13px] text-muted-foreground">
                {t.rich("summary", {
                  members: members.length,
                  admins,
                  b: (chunks) => (
                    <span className="font-semibold text-foreground tabular-nums">
                      {chunks}
                    </span>
                  ),
                })}
              </p>
            )}
          </section>

          <section
            aria-labelledby="roles-title"
            className="h-fit rounded-2xl bg-card p-5"
          >
            <h2 id="roles-title" className="font-semibold">
              {t("rights")}
            </h2>
            <dl className="mt-3 flex flex-col gap-4 text-[13px]">
              <div>
                <dt className="font-medium">{tRole("admin")}</dt>
                <dd className="mt-1 text-muted-foreground">
                  {t("adminRights")}
                </dd>
              </div>
              <div>
                <dt className="font-medium">{tRole("analyst")}</dt>
                <dd className="mt-1 text-muted-foreground">
                  {t("analystRights")}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {isAdmin && (editing || adding) && (
        <MemberDialog
          member={editing && editing !== "new" ? editing : null}
          self={editing !== "new" && editing?.id === me.data?.id}
          onClose={() => {
            setEditing(null);
            if (adding) router.replace("/team?manage=1");
          }}
        />
      )}
      {removing && (
        <RemoveDialog member={removing} onClose={() => setRemoving(null)} />
      )}
    </>
  );
}

/** Добавление нового сотрудника или изменение профиля и роли. */
function MemberDialog({
  member,
  self,
  onClose,
}: {
  member: User | null;
  self: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("team");
  const tRole = useTranslations("roles");
  const create = useCreateMember();
  const update = useUpdateMember();
  const [form, setForm] = useState({
    full_name: member?.full_name ?? "",
    email: member?.email ?? "",
    position: member?.position ?? "",
    role: member?.role ?? ("analyst" as User["role"]),
    password: "",
  });
  const busy = create.isPending || update.isPending;
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const done = {
      onSuccess: () => {
        toast.success(member ? t("saved") : t("added"));
        onClose();
      },
      onError: (err: Error) => toast.error(err.message),
    };
    const profile = {
      full_name: form.full_name.trim(),
      position: form.position.trim() || null,
      role: form.role,
    };
    if (member) update.mutate({ id: member.id, ...profile }, done);
    else
      create.mutate(
        { ...profile, email: form.email.trim(), password: form.password },
        done,
      );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{member ? t("editTitle") : t("add")}</DialogTitle>
          <DialogDescription>
            {member ? member.email : t("addDescription")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label={t("fields.name")} id="m-name">
            <Input
              id="m-name"
              required
              minLength={2}
              maxLength={120}
              value={form.full_name}
              onChange={(e) => set("full_name")(e.target.value)}
            />
          </Field>
          {!member && (
            <Field label="Email" id="m-email">
              <Input
                id="m-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => set("email")(e.target.value)}
              />
            </Field>
          )}
          <Field label={t("fields.position")} id="m-position">
            <Input
              id="m-position"
              maxLength={120}
              placeholder={t("fields.positionPlaceholder")}
              value={form.position}
              onChange={(e) => set("position")(e.target.value)}
            />
          </Field>
          <Field label={t("fields.role")} id="m-role">
            <Select
              value={form.role}
              onValueChange={set("role")}
              disabled={self}
            >
              <SelectTrigger id="m-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="analyst">{tRole("analyst")}</SelectItem>
                <SelectItem value="admin">{tRole("admin")}</SelectItem>
              </SelectContent>
            </Select>
            {self && (
              <p className="text-xs text-muted-foreground">{t("ownRole")}</p>
            )}
          </Field>
          {!member && (
            <Field label={t("fields.password")} id="m-password">
              <Input
                id="m-password"
                type="text"
                required
                minLength={8}
                maxLength={128}
                autoComplete="off"
                value={form.password}
                onChange={(e) => set("password")(e.target.value)}
              />
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {member ? t("save") : t("addShort")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  id,
  children,
}: {
  label: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function RemoveDialog({
  member,
  onClose,
}: {
  member: User;
  onClose: () => void;
}) {
  const t = useTranslations("team");
  const remove = useDeleteMember();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("removeTitle", { name: member.full_name ?? member.email })}
          </DialogTitle>
          <DialogDescription>{t("removeText")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(member.id, {
                onSuccess: () => {
                  toast.success(t("removed"));
                  onClose();
                },
                onError: (err) => toast.error(err.message),
              })
            }
          >
            {t("delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
