import { ServiceStatus } from "./service-status";

/** Заголовок страницы: название, подпись и действия справа. */
export function SiteHeader({
  title,
  description,
  children,
  status = false,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** показать «Сервис подключён» рядом с действиями */
  status?: boolean;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-[1_1_280px]">
        <h1 className="text-[28px] leading-tight font-medium tracking-[-0.02em] md:text-[34px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-[13px] text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-3">
        {status && <ServiceStatus className="inline-flex" />}
        {children}
      </div>
    </div>
  );
}
