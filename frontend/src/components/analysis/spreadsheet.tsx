import type { QueryResult } from "@/lib/api/types";
import { columnTitle, formatValue, isNumericColumn } from "@/lib/format";
import { cn } from "@/lib/utils";

const MIN_ROWS = 14;

/** A, B, …, Z, AA, AB… — как в Excel. */
function letter(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  }
  return s;
}

/**
 * Результат в виде листа таблицы: буквы колонок, номера строк, первая строка —
 * названия столбцов. Значения проявляются по очереди, как при заполнении листа.
 */
export function Spreadsheet({ result }: { result: QueryResult }) {
  const rows = result.rows;
  const empty = Math.max(0, MIN_ROWS - rows.length - 1);
  const cols = result.columns;
  const cellClass =
    "max-w-48 truncate border-r border-b px-3 py-2.5 text-left last:border-r-0";
  return (
    <div className="overflow-auto">
      <table className="w-full border-collapse text-[13px] tabular-nums">
        <thead>
          <tr className="text-muted-foreground">
            <th className="w-12 border-r border-b bg-muted/40" aria-hidden />
            {cols.map((c, i) => (
              <th
                key={c.name + i}
                aria-hidden
                className={cn(cellClass, "bg-muted/40 font-medium")}
              >
                {letter(i)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border-r border-b px-3 py-2.5 text-muted-foreground">
              1
            </td>
            {cols.map((c, i) => (
              <th
                key={c.name + i}
                scope="col"
                className={cn(cellClass, "font-medium")}
              >
                {columnTitle(c)}
              </th>
            ))}
          </tr>
          {rows.map((row, r) => (
            <tr key={r}>
              <td className="border-r border-b px-3 py-2.5 text-muted-foreground">
                {r + 2}
              </td>
              {row.map((v, i) => (
                <td
                  key={i}
                  title={formatValue(v, cols[i])}
                  className={cn(
                    cellClass,
                    "animate-[cell-in_300ms_cubic-bezier(0.22,1,0.36,1)_both]",
                    isNumericColumn(cols[i]) && "text-right",
                  )}
                  // колонки заполняются слева направо, внутри колонки — сверху вниз
                  style={{
                    animationDelay: `${150 + i * 160 + Math.min(r, 20) * 15}ms`,
                  }}
                >
                  {formatValue(v, cols[i])}
                </td>
              ))}
            </tr>
          ))}
          {Array.from({ length: empty }, (_, k) => (
            <tr key={`e${k}`} aria-hidden>
              <td className="border-r border-b px-3 py-2.5 text-muted-foreground">
                {rows.length + k + 2}
              </td>
              {cols.map((c, i) => (
                <td key={i} className={cn(cellClass, "h-10")} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
