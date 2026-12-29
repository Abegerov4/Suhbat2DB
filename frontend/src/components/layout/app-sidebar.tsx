"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CircleHelp,
  Database,
  FlaskConical,
  House,
  Languages,
  LogOut,
  Menu,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Session } from "@/lib/api/types";
import { noSubscribe } from "@/lib/draft";
import { useMe, useSessions, useTeam } from "@/lib/queries";
import { initials } from "@/lib/roles";
import { DUR, EASE_OUT, STAGGER } from "@/lib/motion-tokens";
import { toggleThemeWithWipe } from "@/lib/theme-wipe";
import { cn } from "@/lib/utils";
import {
  LOCALE_NAMES,
  LOCALES,
  setLocale,
  useLocale,
  type Locale,
} from "@/i18n/locale";

import { HelpDialog } from "./help-dialog";
import { Logo } from "./logo";
import { SearchDialog } from "./search-dialog";
import { SessionItem } from "./session-item";

const SECTIONS: {
  href: string;
  label: "home" | "assistant" | "datasources" | "team" | "study";
  icon: LucideIcon;
  match: (p: string) => boolean;
  adminOnly?: boolean;
}[] = [
  { href: "/", label: "home", icon: House, match: (p) => p === "/" },
  {
    href: "/chat",
    label: "assistant",
    icon: Sparkles,
    match: (p) => p.startsWith("/chat"),
  },
  {
    href: "/datasources",
    label: "datasources",
    icon: Database,
    match: (p) => p.startsWith("/datasources"),
  },
  {
    href: "/team",
    label: "team",
    icon: Users,
    match: (p) => p.startsWith("/team"),
  },
  {
    href: "/study",
    label: "study",
    icon: FlaskConical,
    match: (p) => p.startsWith("/study"),
    adminOnly: true,
  },
];

/** На страницах ассистента панель показывает историю чатов вместо разделов. */
const isAssistant = (p: string | null) => Boolean(p?.startsWith("/chat"));

const THEMES: {
  value: "light" | "dark" | "system";
  icon: LucideIcon;
}[] = [
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
  { value: "system", icon: Monitor },
];

const COLLAPSED_KEY = "suhbat2db.sidebar-collapsed";
const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};

/** Плашка активного пункта: при смене раздела плавно переезжает к новому. */
function ActivePill() {
  return (
    <motion.span
      layoutId="nav-active"
      aria-hidden
      className="absolute inset-0 -z-10 rounded-[10px] bg-muted"
      transition={{ duration: DUR.enter, ease: EASE_OUT }}
    />
  );
}

const NAV_ITEM = {
  hidden: { opacity: 0, y: 4 },
  shown: {
    opacity: 1,
    y: 0,
    transition: { duration: DUR.enter, ease: EASE_OUT },
  },
};

const itemClass =
  "flex h-9 w-full items-center gap-3 rounded-[10px] px-3 text-[13px] font-medium text-foreground/85 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

/** Боковая панель на компьютере: разделы, история диалогов, команда и настройки. */
export function AppSidebar() {
  const t = useTranslations("nav");
  const stored = useSyncExternalStore(noSubscribe, readCollapsed, () => false);
  const [toggled, setToggled] = useState<boolean | null>(null);
  const collapsed = toggled ?? stored;
  const [search, setSearch] = useState(false);
  const [help, setHelp] = useState(false);

  useSearchShortcut(setSearch);

  function toggle() {
    const next = !collapsed;
    setToggled(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {}
  }

  return (
    <>
      <aside
        aria-label={t("navigation")}
        className={cn(
          "sticky top-7 hidden h-[calc(100svh-56px)] shrink-0 flex-col rounded-2xl bg-card p-3 md:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <SidebarBody
          collapsed={collapsed}
          onToggle={toggle}
          onSearch={() => setSearch(true)}
          onHelp={() => setHelp(true)}
        />
      </aside>
      <SearchDialog open={search} onOpenChange={setSearch} />
      <HelpDialog open={help} onOpenChange={setHelp} />
    </>
  );
}

/** Телефон: строка с логотипом, панель открывается слева. */
export function MobileBar() {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [help, setHelp] = useState(false);
  return (
    <div className="mb-4 flex items-center justify-between md:hidden">
      <BrandLink />
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("openMenu")}
        className="flex size-10 items-center justify-center rounded-[10px] bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Menu className="size-4.5" strokeWidth={1.5} aria-hidden />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 gap-0 p-3">
          <SheetHeader className="sr-only">
            <SheetTitle>{t("menu")}</SheetTitle>
            <SheetDescription>{t("menuDescription")}</SheetDescription>
          </SheetHeader>
          <SidebarBody
            onNavigate={() => setOpen(false)}
            onSearch={() => {
              setOpen(false);
              setSearch(true);
            }}
            onHelp={() => {
              setOpen(false);
              setHelp(true);
            }}
          />
        </SheetContent>
      </Sheet>
      <SearchDialog open={search} onOpenChange={setSearch} />
      <HelpDialog open={help} onOpenChange={setHelp} />
    </div>
  );
}

function useSearchShortcut(setSearch: (f: (open: boolean) => boolean) => void) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSearch]);
}

function BrandLink({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      href="/"
      className="flex min-w-0 items-center gap-2.5 rounded-lg px-1 text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-border">
        <Logo className="size-5" />
      </span>
      {!collapsed && "Suhbat2DB"}
    </Link>
  );
}

function SidebarBody({
  collapsed = false,
  onToggle,
  onNavigate,
  onSearch,
  onHelp,
}: {
  collapsed?: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
  onSearch: () => void;
  onHelp: () => void;
}) {
  const t = useTranslations("nav");
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          "mb-5 flex items-center gap-2 pt-1",
          collapsed ? "flex-col" : "justify-between",
        )}
      >
        <BrandLink collapsed={collapsed} />
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? t("expand") : t("collapse")}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" strokeWidth={1.5} aria-hidden />
            ) : (
              <PanelLeftClose
                className="size-4"
                strokeWidth={1.5}
                aria-hidden
              />
            )}
          </button>
        )}
      </div>

      <Suspense
        fallback={
          <Nav pathname={null} collapsed={collapsed} onSearch={onSearch} />
        }
      >
        <PathAware>
          {(pathname) => (
            <Nav
              pathname={pathname}
              collapsed={collapsed}
              onNavigate={onNavigate}
              onSearch={onSearch}
            />
          )}
        </PathAware>
      </Suspense>

      <div className="mt-3 flex flex-col gap-0.5">
        <button
          type="button"
          onClick={onHelp}
          className={itemClass}
          title={collapsed ? t("help") : undefined}
        >
          <CircleHelp
            className="size-4 shrink-0"
            strokeWidth={1.5}
            aria-hidden
          />
          {collapsed ? <span className="sr-only">{t("help")}</span> : t("help")}
        </button>
        <SettingsMenu collapsed={collapsed} />
      </div>
    </div>
  );
}

function PathAware({
  children,
}: {
  children: (pathname: string | null) => React.ReactNode;
}) {
  return children(usePathname());
}

function NavItem({
  icon: Icon,
  label,
  collapsed,
  href,
  onClick,
  active,
  extra,
}: {
  icon: LucideIcon;
  label: string;
  collapsed: boolean;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  extra?: React.ReactNode;
}) {
  const body = (
    <>
      <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
      {collapsed ? <span className="sr-only">{label}</span> : label}
      {!collapsed && extra}
      {active && <ActivePill />}
    </>
  );
  const className = cn(
    itemClass,
    "relative isolate",
    active && "text-foreground",
  );
  const title = collapsed ? label : undefined;
  return (
    <motion.div variants={NAV_ITEM}>
      {href ? (
        <Link
          href={href}
          onClick={onClick}
          aria-current={active ? "page" : undefined}
          className={className}
          title={title}
        >
          {body}
        </Link>
      ) : (
        <button
          type="button"
          onClick={onClick}
          className={className}
          title={title}
        >
          {body}
        </button>
      )}
    </motion.div>
  );
}

function Nav({
  pathname,
  collapsed,
  onNavigate,
  onSearch,
}: {
  pathname: string | null;
  collapsed: boolean;
  onNavigate?: () => void;
  onSearch: () => void;
}) {
  const t = useTranslations("nav");
  const assistant = isAssistant(pathname);
  const search = (
    <NavItem
      icon={Search}
      label={t("search")}
      collapsed={collapsed}
      onClick={onSearch}
      extra={<Kbd className="ml-auto">⌘K</Kbd>}
    />
  );
  return (
    <>
      <nav aria-label={t("sections")}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={assistant ? "assistant" : "sections"}
            className="flex flex-col gap-0.5"
            initial="hidden"
            animate="shown"
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            variants={{
              hidden: {},
              shown: { transition: { staggerChildren: STAGGER.nav } },
            }}
          >
            {assistant ? (
              <>
                <NavItem
                  icon={ArrowLeft}
                  label={t("back")}
                  href="/"
                  collapsed={collapsed}
                  onClick={onNavigate}
                />
                <NavItem
                  icon={SquarePen}
                  label={t("newChat")}
                  href="/chat"
                  collapsed={collapsed}
                  onClick={onNavigate}
                  active={pathname === "/chat"}
                />
                {search}
              </>
            ) : (
              <>
                {search}
                <motion.div
                  variants={NAV_ITEM}
                  aria-hidden
                  className="my-2 h-px bg-border"
                />
                <Sections
                  pathname={pathname}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                />
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </nav>
      <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
        {assistant && !collapsed && (
          <History pathname={pathname} onNavigate={onNavigate} />
        )}
      </div>
      {!assistant && !collapsed && <TeamCard onNavigate={onNavigate} />}
    </>
  );
}

function Sections({
  pathname,
  collapsed,
  onNavigate,
}: {
  pathname: string | null;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations("nav");
  const isAdmin = useMe().data?.role === "admin";
  return SECTIONS.filter((s) => !s.adminOnly || isAdmin).map((s) => {
    const active = pathname !== null && s.match(pathname);
    const label = t(s.label);
    return (
      <motion.div key={s.href} variants={NAV_ITEM}>
        <Link
          href={s.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          title={collapsed ? label : undefined}
          className={cn(
            itemClass,
            "relative isolate",
            active && "text-foreground",
          )}
        >
          <s.icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
          {collapsed ? <span className="sr-only">{label}</span> : label}
          {active && <ActivePill />}
        </Link>
      </motion.div>
    );
  });
}

type Group = "pinned" | "today" | "yesterday" | "week" | "earlier";

function dayGroup(iso: string): Group {
  const d = new Date(iso).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  if (d >= today.getTime()) return "today";
  if (d >= today.getTime() - day) return "yesterday";
  if (d >= today.getTime() - 7 * day) return "week";
  return "earlier";
}

/** История диалогов: сначала избранное, дальше по дням, как в ленте ассистента. */
function History({
  pathname,
  onNavigate,
}: {
  pathname: string | null;
  onNavigate?: () => void;
}) {
  const t = useTranslations("nav.history");
  const sessions = useSessions();
  const list = sessions.data?.slice(0, 30) ?? [];
  if (!list.length) return null;
  // избранное всегда наверху, даже если закреплённых больше 30 дней
  const groups = new Map<Group, Session[]>();
  const pinned = sessions.data?.filter((s) => s.pinned) ?? [];
  if (pinned.length) groups.set("pinned", pinned);
  for (const s of list) {
    if (s.pinned) continue;
    const g = dayGroup(s.created_at);
    groups.set(g, [...(groups.get(g) ?? []), s]);
  }
  return (
    <motion.section
      aria-label={t("label")}
      className="flex flex-col gap-3"
      initial="hidden"
      animate="shown"
      variants={{
        hidden: {},
        shown: { transition: { staggerChildren: STAGGER.cards } },
      }}
    >
      {[...groups].map(([title, items]) => (
        <motion.div key={title} variants={NAV_ITEM}>
          <p className="mb-1 px-3 text-xs text-muted-foreground">{t(title)}</p>
          <ul className="flex flex-col gap-0.5">
            {items.map((s) => (
              <SessionItem
                key={s.id}
                session={s}
                active={pathname === `/chat/${s.id}`}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </motion.div>
      ))}
    </motion.section>
  );
}

/** Команда видна всем; у администратора БД — меню управления составом. */
function TeamCard({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("nav");
  const tRole = useTranslations("roles");
  const team = useTeam();
  const me = useMe();
  const isAdmin = me.data?.role === "admin";
  const members = team.data ?? [];
  if (!members.length) return null;

  return (
    <section
      aria-labelledby="sidebar-team"
      className="mb-2 rounded-xl p-3 ring-1 ring-border"
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 id="sidebar-team" className="text-[13px] font-semibold">
          {t("team")}
        </h2>
        {isAdmin && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("teamSettings")}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground ring-1 ring-border transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MoreHorizontal className="size-3.5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="right" align="start" className="w-56">
              <DropdownMenuItem asChild>
                <Link href="/team?manage=1" onClick={onNavigate}>
                  <Users aria-hidden />
                  {t("manageTeam")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/team?manage=1&add=1" onClick={onNavigate}>
                  <SquarePen aria-hidden />
                  {t("addMember")}
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {members.slice(0, 4).map((m) => (
          <li key={m.id} className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold",
                m.role === "admin" && "bg-primary text-primary-foreground",
              )}
            >
              {initials(m)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium">
                {m.full_name ?? m.email}
              </span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {m.position ?? tRole(m.role)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <Link
        href="/team"
        onClick={onNavigate}
        className="mt-2 block rounded text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("wholeTeam", { count: members.length })}
      </Link>
    </section>
  );
}

function SettingsMenu({ collapsed }: { collapsed: boolean }) {
  const t = useTranslations("nav");
  const tRole = useTranslations("roles");
  const locale = useLocale();
  const me = useMe();
  const { theme, setTheme } = useTheme();
  const client = useQueryClient();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    client.clear();
    // полная загрузка, а не router.refresh(): сбрасывает кэш запросов и маршрутов,
    // сохранённых в <Activity>, — данные прошлого пользователя не остаются в памяти
    window.location.replace("/login");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={itemClass}
        title={collapsed ? t("settings") : undefined}
      >
        <Settings className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
        {collapsed ? (
          <span className="sr-only">{t("settings")}</span>
        ) : (
          t("settings")
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" className="w-64">
        {me.data && (
          <DropdownMenuLabel className="font-normal">
            <span className="block truncate text-sm font-semibold">
              {me.data.full_name ?? me.data.email}
            </span>
            {me.data.full_name && (
              <span className="block truncate text-xs text-muted-foreground">
                {me.data.email}
              </span>
            )}
            <span className="mt-1 block text-xs text-muted-foreground">
              {/* должность точнее роли; роль — если должность не указана */}
              {me.data.position ?? tRole(me.data.role)}
            </span>
          </DropdownMenuLabel>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {t("theme")}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(v) => toggleThemeWithWipe(v, setTheme)}
        >
          {THEMES.map((item) => (
            <DropdownMenuRadioItem key={item.value} value={item.value}>
              <item.icon aria-hidden />
              {t(`themes.${item.value}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {t("language")}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={(v) => setLocale(v as Locale)}
        >
          {LOCALES.map((l) => (
            <DropdownMenuRadioItem key={l} value={l}>
              <Languages aria-hidden />
              {LOCALE_NAMES[l]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logout()}>
          <LogOut aria-hidden />
          {t("logout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
