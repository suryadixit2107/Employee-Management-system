import { useState } from "react";
import { TrendDay } from "../api/types";
import { formatDate } from "../utils/format";

// Stacked column per working day. Colours are the --viz-* variables in index.css
// (a validated categorical order, with its own steps for dark mode).
const SERIES = [
  { key: "present", label: "Present", color: "var(--viz-1)" },
  { key: "late", label: "Late", color: "var(--viz-2)" },
  { key: "half_day", label: "Half day", color: "var(--viz-3)" },
  { key: "on_leave", label: "On leave", color: "var(--viz-4)" },
  { key: "absent", label: "Absent", color: "var(--viz-5)" },
] as const;

type Key = (typeof SERIES)[number]["key"];

function total(day: TrendDay) {
  return SERIES.reduce((sum, s) => sum + day[s.key as Key], 0);
}

function shortDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function niceMax(value: number) {
  if (value <= 4) return 4;
  const step = value <= 10 ? 2 : value <= 50 ? 10 : 50;
  return Math.ceil(value / step) * step;
}

export default function AttendanceTrend({ days }: { days: TrendDay[] }) {
  const [active, setActive] = useState<number | null>(null);
  if (days.length === 0) return <p className="text-sm text-slate-500">No attendance in the last 30 days yet.</p>;

  const max = niceMax(Math.max(...days.map(total)));
  const ticks = [0, max / 2, max];
  const hovered = active !== null ? days[active] : null;
  const rate = (d: TrendDay) => {
    const t = total(d);
    return t ? Math.round(((d.present + d.late + d.half_day) / t) * 100) : 0;
  };
  const avgRate = Math.round(days.reduce((s, d) => s + rate(d), 0) / days.length);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-slate-600">
          Average attendance <b className="text-slate-800">{avgRate}%</b> over {days.length} working days
        </p>
        {/* legend */}
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600" aria-label="Legend">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative flex gap-2">
        {/* y axis */}
        <div className="relative h-44 w-5 shrink-0 text-right text-[10px] text-slate-400" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - (t / max) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {/* grid */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-44" aria-hidden="true">
            {ticks.map((t) => (
              <div
                key={t}
                className={`absolute inset-x-0 border-t ${t === 0 ? "border-slate-300" : "border-dashed border-slate-200"}`}
                style={{ top: `${100 - (t / max) * 100}%` }}
              />
            ))}
          </div>

          {/* columns */}
          <div className="relative flex h-44 items-end gap-[2px]" role="list" aria-label="Daily attendance">
            {days.map((d, i) => {
              const t = total(d);
              return (
                <div
                  key={d.work_date}
                  role="listitem"
                  tabIndex={0}
                  aria-label={`${formatDate(d.work_date)}: ${SERIES.map((s) => `${d[s.key as Key]} ${s.label.toLowerCase()}`).join(", ")}`}
                  className="group flex h-full min-w-0 flex-1 cursor-default items-end justify-center rounded-sm px-[1px] outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                >
                  <div
                    className={`flex w-full max-w-[22px] flex-col-reverse gap-[2px] overflow-hidden rounded-t transition-opacity ${
                      active !== null && active !== i ? "opacity-40" : ""
                    }`}
                    style={{ height: `${(t / max) * 100}%` }}
                  >
                    {SERIES.map((s) =>
                      d[s.key as Key] > 0 ? (
                        <div key={s.key} style={{ flexGrow: d[s.key as Key], flexBasis: 0, background: s.color, minHeight: 2 }} />
                      ) : null,
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* x axis: Mondays only, so labels never collide */}
          <div className="relative mt-1 flex h-4 gap-[2px] text-[10px] text-slate-400" aria-hidden="true">
            {days.map((d) => (
              <div key={d.work_date} className="relative min-w-0 flex-1">
                {new Date(`${d.work_date}T00:00:00`).getDay() === 1 && (
                  <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{shortDate(d.work_date)}</span>
                )}
              </div>
            ))}
          </div>

          {/* tooltip */}
          {hovered && active !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 w-40 rounded-lg border border-slate-200 bg-surface p-2.5 text-xs shadow-lg"
              style={
                active < days.length / 2
                  ? { left: `calc(${((active + 1) / days.length) * 100}% + 6px)` }
                  : { right: `calc(${((days.length - active) / days.length) * 100}% + 6px)` }
              }
              role="status"
            >
              <p className="mb-1.5 font-semibold text-slate-800">{formatDate(hovered.work_date)}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="flex items-center justify-between gap-2 text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                    {s.label}
                  </span>
                  <b className="text-slate-800">{hovered[s.key as Key]}</b>
                </p>
              ))}
              <p className="mt-1.5 border-t border-slate-200 pt-1.5 text-slate-500">Attendance {rate(hovered)}%</p>
            </div>
          )}
        </div>
      </div>

      {/* table view: the same numbers without colour */}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs font-medium text-brand-600">Show as table</summary>
        <div className="table-wrap mt-2 max-h-64 overflow-y-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                {SERIES.map((s) => (
                  <th key={s.key} className="text-right">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {days.map((d) => (
                <tr key={d.work_date}>
                  <td>{formatDate(d.work_date)}</td>
                  {SERIES.map((s) => (
                    <td key={s.key} className="text-right tabular-nums">{d[s.key as Key]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
