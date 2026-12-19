import { useEffect, useState } from "react";
import { api } from "../api/client";
import { AuditLog, Page } from "../api/types";
import Pagination from "../components/Pagination";
import { formatDateTime, labelOf } from "../utils/format";

const PAGE_SIZE = 20;
const ACTIONS = [
  "attendance_corrected",
  "status_changed",
  "role_changed",
  "employee_created",
  "employee_updated",
  "account_deactivated",
  "account_reactivated",
  "account_locked",
  "password_changed",
  "resignation_submitted",
  "exit_rejected",
];

function Details({ text }: { text: string | null }) {
  if (!text) return <span className="text-slate-400">-</span>;
  try {
    const data = JSON.parse(text) as Record<string, unknown>;
    return (
      <span className="text-xs text-slate-600">
        {Object.entries(data).map(([key, value]) => (
          <span key={key} className="mr-2 inline-block">
            <b>{key}:</b> {typeof value === "object" ? JSON.stringify(value) : String(value)}
          </span>
        ))}
      </span>
    );
  } catch {
    return <span className="text-xs">{text}</span>;
  }
}

export default function AuditLogPage() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<AuditLog> | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
    if (action) params.set("action", action);
    api<Page<AuditLog>>(`/audit-logs?${params}`).then(setData);
  }, [action, page]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title mb-0">Audit log</h1>
        <select
          className="input w-auto"
          aria-label="Filter by action"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All actions</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>{labelOf(a)}</option>
          ))}
        </select>
      </div>
      <p className="mb-4 text-sm text-slate-500">Read-only history of who changed what and when.</p>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>Action</th>
              <th>Record</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data?.items.map((log) => (
              <tr key={log.id}>
                <td>{formatDateTime(log.created_at)}</td>
                <td>{log.actor_email}</td>
                <td>{labelOf(log.action)}</td>
                <td>
                  {log.entity} #{log.entity_id ?? "-"}
                </td>
                <td className="whitespace-normal">
                  <Details text={log.details} />
                </td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-500">Nothing logged yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />}
    </div>
  );
}
