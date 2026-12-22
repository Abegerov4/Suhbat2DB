import { cn } from "@/lib/utils";

import "./brand-loader.css";

const BODY =
  "M113 169 V338 C113 365 133 384 163 389 L147 428 Q141 444 155 436 L230 391 H332 C381 391 411 369 411 338 V169 Z";

/**
 * Логотип собирается по частям: корпус БД, крышка, разделители, орнамент
 * «қошқар мүйіз» и точки «печатает…». Цикл повторяется, пока идёт загрузка.
 */
export function BrandLoader({
  label = "Загружаем данные…",
  size = 120,
  clipId = "s2-clip",
  cycle = "4.4s",
  wordSize = 20,
  className,
}: {
  label?: string;
  size?: number;
  /** уникальный id, если на странице два лоадера сразу */
  clipId?: string;
  /** длительность одного цикла анимации */
  cycle?: string;
  /** размер надписи Suhbat2DB в px */
  wordSize?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("s2-loader", className)}
      style={
        {
          "--s2-cycle": cycle,
          "--s2-word-size": `${wordSize}px`,
        } as React.CSSProperties
      }
      role="status"
      aria-live="polite"
    >
      <svg
        className="s2-mark"
        width={size}
        height={size}
        viewBox="0 0 512 512"
        aria-hidden
      >
        <defs>
          <clipPath id={clipId}>
            <path d={BODY} />
            <ellipse cx="262" cy="169" rx="149" ry="68" />
          </clipPath>
        </defs>
        <g className="s2-all">
          <path className="s2-body" d={BODY} />
          <ellipse className="s2-lid" cx="262" cy="169" rx="149" ry="68" />
          <path
            className="s2-cut"
            clipPath={`url(#${clipId})`}
            pathLength={1}
            strokeWidth="11.5"
            style={{ strokeLinecap: "butt" }}
            d="M115 180 A149 68 0 0 0 409 180"
          />
          <path
            className="s2-cut second"
            clipPath={`url(#${clipId})`}
            pathLength={1}
            strokeWidth="11"
            d="M113 271 C157 321 365 321 411 271"
          />
          <g>
            <circle className="s2-dot" cx="215" cy="349" r="11" />
            <circle className="s2-dot" cx="262" cy="349" r="11" />
            <circle className="s2-dot" cx="309" cy="349" r="11" />
          </g>
          <path
            className="s2-crown"
            d="M262 109 C245 130 242 143 249 158 Q255 169 262 178 Q269 169 275 158 C282 143 279 130 262 109 Z"
          />
          <path
            className="s2-crown wings"
            d="M260 163 Q243 145 223 145 Q216 145 206 151 Q231 150 249 177 L262 192 L275 177 Q293 150 318 151 Q308 145 301 145 Q281 145 264 163 Z"
          />
          <path
            className="s2-horn"
            pathLength={1}
            d="M262 203 C245 180 222 160 199 160 C180 160 170 176 180 188 C193 204 216 188 203 178"
          />
          <path
            className="s2-horn"
            pathLength={1}
            d="M262 203 C279 180 302 160 325 160 C344 160 354 176 344 188 C331 204 308 188 321 178"
          />
        </g>
      </svg>
      <div className="s2-word">
        Suhbat<span>2DB</span>
      </div>
      {label && <p className="s2-label">{label}</p>}
    </div>
  );
}
