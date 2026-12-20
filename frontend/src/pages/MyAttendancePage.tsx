import { useEffect, useState } from "react";
import { api } from "../api/client";
import { MonthAttendance } from "../api/types";
import Alert from "../components/Alert";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";
import { currentMonth, formatDate, formatTime } from "../utils/format";

export default function MyAttendancePage() {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<MonthAttendance | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    api<MonthAttendance>(`/attendance/me?month=${month}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [month]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title mb-0">My attendance</h1>
        <div>
          <label htmlFor="month" className="sr-only">Month</label>
          <input id="month" type="month" className="input" value={month} max={currentMonth()} onChange={(e) => setMonth(e.target.value)} />
        </div>
      </div>
      <Alert message={error} />

      {data && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <StatCard label="Present" value={data.summary.present} tone="green" />
            <StatCard label="Late" value={data.summary.late} tone="amber" />
            <StatCard label="Half day" value={data.summary.half_day} tone="amber" />
            <StatCard label="Absent" value={data.summary.absent} tone="red" />
            <StatCard label="On leave" value={data.summary.on_leave ?? 0} />
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Check in</th>
                  <th>Check out</th>
                  <th>Hours</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...data.days].reverse().map((day) => (
                  <tr key={day.work_date}>
                    <td>{formatDate(day.work_date)}</td>
                    <td>{formatTime(day.check_in)}</td>
                    <td>{formatTime(day.check_out)}</td>
                    <td>{day.total_hours ?? "-"}</td>
                    <td>
                      <StatusBadge status={day.status} />
                      {day.is_corrected && <span className="ml-1 text-xs text-slate-400">(corrected by HR)</span>}
                    </td>
                  </tr>
                ))}
                {data.days.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">No records for this month</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
