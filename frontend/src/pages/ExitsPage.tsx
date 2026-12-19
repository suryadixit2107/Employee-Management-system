import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { ExitRequest } from "../api/types";
import Alert from "../components/Alert";
import StatusBadge from "../components/StatusBadge";
import { formatDate, labelOf } from "../utils/format";

export default function ExitsPage() {
  const [exits, setExits] = useState<ExitRequest[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = () => {
    api<ExitRequest[]>(`/exits${filter ? `?status=${filter}` : ""}`)
      .then(setExits)
      .catch((err) => setError(err.message));
  };

  useEffect(load, [filter]);

  const act = async (exit: ExitRequest, action: "approve" | "reject" | "close") => {
    setError("");
    setMessage("");
    let body: { hr_note?: string } = {};
    if (action === "reject") {
      const note = window.prompt("Reason for rejecting (optional)") ?? "";
      body = { hr_note: note };
    }
    if (action === "close" && !window.confirm(`Close the exit for ${exit.full_name}? Their login will be disabled.`)) {
      return;
    }
    try {
      await api(`/exits/${exit.id}/${action}`, { method: "POST", body: action === "close" ? undefined : body });
      setMessage(`Exit ${action === "close" ? "closed" : action + "d"} for ${exit.full_name}`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title mb-0">Exits</h1>
        <select className="input w-auto" aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All</option>
          <option value="requested">Requested</option>
          <option value="approved">Approved (notice period)</option>
          <option value="completed">Completed</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      <p className="mb-4 text-sm text-slate-500">
        To start an exit for someone, open their profile from the Employees page and click "Start exit".
      </p>

      <Alert message={error} />
      <Alert type="success" message={message} />

      <div className="space-y-3">
        {exits.length === 0 && <p className="text-slate-500">No exit requests.</p>}
        {exits.map((exit) => (
          <div key={exit.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Link to={`/employees/${exit.employee_id}`} className="font-medium text-brand-600 hover:underline">
                  {exit.full_name}
                </Link>{" "}
                <span className="text-xs text-slate-400">{exit.employee_code}</span>
                <p className="text-sm text-slate-600">
                  Last working day: <b>{formatDate(exit.last_working_day)}</b> &middot; started by {labelOf(exit.initiated_by)}
                </p>
              </div>
              <StatusBadge status={exit.status} />
            </div>
            <p className="mt-2 text-sm text-slate-700">"{exit.reason}"</p>
            {exit.hr_note && <p className="mt-1 text-sm text-slate-500">HR note: {exit.hr_note}</p>}
            {exit.checklist_total > 0 && (
              <p className="mt-1 text-sm text-slate-500">
                Exit checklist: {exit.checklist_done}/{exit.checklist_total} done
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {exit.status === "requested" && (
                <>
                  <button className="btn-primary" onClick={() => act(exit, "approve")}>Approve</button>
                  <button className="btn-secondary" onClick={() => act(exit, "reject")}>Reject</button>
                </>
              )}
              {exit.status === "approved" && (
                <>
                  <Link to={`/employees/${exit.employee_id}`} className="btn-secondary">Open checklist</Link>
                  <button
                    className="btn-danger"
                    disabled={exit.checklist_done < exit.checklist_total}
                    title={exit.checklist_done < exit.checklist_total ? "Finish the exit checklist first" : ""}
                    onClick={() => act(exit, "close")}
                  >
                    Close exit
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
