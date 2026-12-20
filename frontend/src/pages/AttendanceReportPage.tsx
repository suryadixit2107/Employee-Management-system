import { useEffect, useState } from "react";
import { api, downloadFile } from "../api/client";
import { AttendanceReportRow, Department } from "../api/types";
import Alert from "../components/Alert";
import CorrectionModal from "../components/CorrectionModal";
import StatusBadge from "../components/StatusBadge";
import { currentMonth, formatDate, formatTime, todayISO } from "../utils/format";

const STATUSES = ["present", "late", "half_day", "absent", "on_leave", "working", "weekend"];

export default function AttendanceReportPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [start, setStart] = useState(todayISO());
  const [end, setEnd] = useState(todayISO());
  const [departmentId, setDepartmentId] = useState("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<AttendanceReportRow[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<AttendanceReportRow | null>(null);
  const [exportMonth, setExportMonth] = useState(currentMonth());

  useEffect(() => {
    api<Department[]>("/departments").then(setDepartments);
  }, []);

  const load = () => {
    setError("");
    const params = new URLSearchParams({ start, end });
    if (departmentId) params.set("department_id", departmentId);
    if (status) params.set("status", status);
    api<AttendanceReportRow[]>(`/attendance/report?${params}`)
      .then(setRows)
      .catch((err) => setError(err.message));
  };

  useEffect(load, [start, end, departmentId, status]);

  const counts = STATUSES.map((s) => ({ s, n: rows.filter((r) => r.status === s).length })).filter((c) => c.n > 0);

  const exportCsv = () => {
    const params = new URLSearchParams({ month: exportMonth });
    if (departmentId) params.set("department_id", departmentId);
    downloadFile(`/attendance/export?${params}`, `attendance-${exportMonth}.csv`).catch((err) => setError(err.message));
  };

  return (
    <div>
      <h1 className="page-title">Attendance</h1>

      <div className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="start" className="label">From</label>
          <input id="start" type="date" className="input" value={start} max={todayISO()} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div>
          <label htmlFor="end" className="label">To</label>
          <input id="end" type="date" className="input" value={end} max={todayISO()} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <div>
          <label htmlFor="dept" className="label">Department</label>
          <select id="dept" className="input" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">All</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="status" className="label">Status</label>
          <select id="status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace("_", " ")}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {counts.map(({ s, n }) => (
            <span key={s} className="text-sm">
              <StatusBadge status={s} /> {n}
            </span>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <div>
            <label htmlFor="export_month" className="label">Export month</label>
            <input id="export_month" type="month" className="input" value={exportMonth} max={currentMonth()} onChange={(e) => setExportMonth(e.target.value)} />
          </div>
          <button className="btn-secondary" onClick={exportCsv}>Download CSV</button>
        </div>
      </div>

      <Alert message={error} />

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Employee</th>
              <th>Department</th>
              <th>In</th>
              <th>Out</th>
              <th>Hours</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={`${row.employee_id}-${row.work_date}`}>
                <td>{formatDate(row.work_date)}</td>
                <td>
                  {row.full_name} <span className="text-xs text-slate-400">{row.employee_code}</span>
                </td>
                <td>{row.department_name ?? "-"}</td>
                <td>{formatTime(row.check_in)}</td>
                <td>{formatTime(row.check_out)}</td>
                <td>{row.total_hours ?? "-"}</td>
                <td>
                  <StatusBadge status={row.status} />
                  {row.is_corrected && <span className="ml-1 text-xs text-slate-400">*</span>}
                </td>
                <td>
                  <button className="text-sm text-brand-600 hover:underline" onClick={() => setEditing(row)}>
                    Correct
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-6 text-center text-slate-500">No records</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">* corrected by HR</p>

      {editing && (
        <CorrectionModal
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}
