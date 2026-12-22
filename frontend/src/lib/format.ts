/**
 * Форматтеры зависят от языка интерфейса. Язык выставляет I18nProvider до
 * отрисовки страницы; по умолчанию — русский (так же рендерит сервер).
 */
let intlLocale = "ru-RU";
let cache: ReturnType<typeof makeFormatters> | null = null;

function makeFormatters(locale: string) {
  return {
    number: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    compact: new Intl.NumberFormat(locale, {
      notation: "compact",
      maximumFractionDigits: 1,
    }),
    dateTime: new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }),
    day: new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }),
    date: new Intl.DateTimeFormat(locale),
    month: new Intl.DateTimeFormat(locale, { month: "short" }),
  };
}

const fmt = () => (cache ??= makeFormatters(intlLocale));

/** Текущий код Intl: для форматтеров с особыми опциями. */
export const currentIntlLocale = () => intlLocale;

/** Число с одним знаком после запятой: «21,0» / «21.0». */
export const formatOneDecimal = (n: number) =>
  n.toLocaleString(intlLocale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

export function setFormatLocale(locale: string) {
  if (locale === intlLocale) return;
  intlLocale = locale;
  cache = null;
}

/** Короткие слова, которые нужны форматтерам без доступа к переводам. */
const WORDS: Record<
  string,
  { yes: string; no: string; ms: string; s: string }
> = {
  "ru-RU": { yes: "да", no: "нет", ms: "мс", s: "с" },
  "kk-KZ": { yes: "иә", no: "жоқ", ms: "мс", s: "с" },
  "en-US": { yes: "yes", no: "no", ms: "ms", s: "s" },
};
const words = () => WORDS[intlLocale] ?? WORDS["ru-RU"];

const NUMERIC_TYPES =
  /^(int|smallint|bigint|integer|numeric|decimal|real|double|float|money)/i;
const TEMPORAL_TYPES = /^(date|timestamp|time)/i;

export const isNumericType = (type: string) => NUMERIC_TYPES.test(type);
export const isTemporalType = (type: string) => TEMPORAL_TYPES.test(type);

/** Значение ячейки результата: numeric приходит строкой (Decimal), дата — ISO. */
export function formatCell(value: unknown, type: string): string {
  if (value === null || value === undefined) return "—";
  if (isNumericType(type)) {
    const n = Number(value);
    return Number.isFinite(n) ? fmt().number.format(n) : String(value);
  }
  if (typeof value === "boolean") return value ? words().yes : words().no;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export type ColumnUnit =
  "money" | "percent" | "count" | "number" | "text" | "date";
type Column = {
  name: string;
  type: string;
  label?: string | null;
  unit?: ColumnUnit | null;
};

const NUMERIC_UNITS = new Set(["money", "percent", "count", "number"]);
const UNIT_SUFFIX = /,\s*(₸|%|тг\.?|тенге)\s*$/i;

/**
 * Заголовок столбца: подпись от агента («Средний чек») или имя столбца из SQL.
 * Знак ₸ или % стоит у каждого значения, поэтому из подписи он убирается.
 */
export function columnTitle(column: Column): string {
  const label = column.label?.trim();
  if (!label) return column.name;
  return column.unit === "money" || column.unit === "percent"
    ? label.replace(UNIT_SUFFIX, "") || label
    : label;
}

export const isNumericColumn = (column: Column) =>
  isNumericType(column.type) || NUMERIC_UNITS.has(column.unit ?? "");

/** Число со знаком единицы: «1 234,5 ₸», «38,5 %». */
export function withUnit(text: string, unit?: ColumnUnit | null): string {
  if (unit === "money") return `${text}\u00a0₸`;
  if (unit === "percent") return `${text}\u00a0%`;
  return text;
}

/** Значение ячейки с учётом смысла столбца (деньги, проценты), иначе — как formatCell. */
export function formatValue(value: unknown, column: Column): string {
  if (value === null || value === undefined) return "—";
  if (isNumericColumn(column)) {
    const n = Number(value);
    if (Number.isFinite(n))
      return withUnit(fmt().number.format(n), column.unit);
  }
  return formatCell(value, column.type);
}

export const formatNumber = (n: number) => fmt().number.format(n);
export const formatCompact = (n: number) =>
  Math.abs(n) >= 10_000 ? fmt().compact.format(n) : fmt().number.format(n);

export const formatDateTime = (iso: string) =>
  fmt().dateTime.format(new Date(iso));
export const formatDay = (iso: string) => fmt().day.format(new Date(iso));
export const formatDate = (iso: string) => fmt().date.format(new Date(iso));

/** Месяц из «2026-03»: «мар 26», «Mar 26». */
export function formatMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const name = fmt()
    .month.format(new Date(y, m - 1, 1))
    .replace(/\.$/, "");
  return `${name} ${String(y).slice(2)}`;
}

export function formatDuration(ms: number): string {
  const w = words();
  return ms < 1000
    ? `${ms} ${w.ms}`
    : `${(ms / 1000).toLocaleString(intlLocale, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} ${w.s}`;
}

export const percent = (part: number, total: number) =>
  total ? Math.round((part / total) * 100) : 0;

/** Склонение: plural(5, ["запрос", "запроса", "запросов"]) → «запросов». */
export function plural(n: number, forms: [string, string, string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

export const ROWS: [string, string, string] = ["строка", "строки", "строк"];
export const COLUMNS: [string, string, string] = [
  "столбец",
  "столбца",
  "столбцов",
];

/** «1 строка», «5 строк» с разделителями разрядов. */
export const countOf = (n: number, forms: [string, string, string]) =>
  `${formatNumber(n)} ${plural(n, forms)}`;
