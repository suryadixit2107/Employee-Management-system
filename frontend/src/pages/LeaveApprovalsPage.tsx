import { FormEvent, useEffect, useState } from "react";
import { api } from "../api/client";
import { LeaveRequest } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import Alert from "../components/Alert";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import { formatDate, formatDateTime, labelOf } from "../utils/format";

const FILTERS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
  { value: "", label: "All" },
];

export default function LeaveApprovalsPage() {
  const { isHR } = useAuth();
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [note, setNote] = useState("");

  const load = () => {
    setLoading(true);
    api<LeaveRequest[]>(`/leaves${filter ? `?status=${filter}` : ""}`)
      .then(setLeaves)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [filter]);

  const decide = async (leave: LeaveRequest, action: "approve" | "reject", decisionNote?: string) => {
    setError("");
    setMessage("");
    try {
      await api(`/leaves/${leave.id}/${action}`, { method: "POST", body: { note: decisionNote || null } });
      setMessage(`Leave ${action === "approve" ? "approved" : "rejected"} for ${leave.full_name}. They have been emailed.`);
      setRejecting(null);
      setNote("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  const submitReject = (e: FormEvent) => {
    e.preventDefault();
    if (rejecting) decide(rejecting, "reject", note);
  };

  return (
    <div className="max-w-4xl">
      <h1 className="page-title mb-1">Leave requests</h1>
      <p className="mb-4 text-sm text-slate-500">
        {isHR ? "Leave requests from everyone." : "Leave requests from people who report to you."} Approved leave shows
        as "On leave" in attendance.
      </p>

      <div className="mb-4 flex flex-wrap gap-1" role="tablist" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            role="tab"
            aria-selected={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`rounded-full px-3 py-1 text-sm font-medium transition ${
              filter === f.value ? "bg-brand-600 text-white" : "bg-surface text-slate-600 ring-1 ring-slate-200 hover:bg-brand-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Alert message={error} />
      <Alert type="success" message={message} />

      {!loading && leaves.length === 0 && (
        <p className="card text-sm text-slate-500">
          {filter === "pending" ? "Nothing waiting for you. All caught up!" : "No leave requests here."}
        </p>
      )}

      <ul className="space-y-3">
        {leaves.map((leave) => (
          <li key={leave.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-slate-800">
                  {leave.full_name} <span className="text-xs font-normal text-slate-400">{leave.employee_code}</span>
                </p>
                <p className="text-sm text-slate-600">
                  {labelOf(leave.leave_type)} leave &middot; <b>{leave.days}</b> day{leave.days > 1 ? "s" : ""} &middot;{" "}
                  {formatDate(leave.start_date)}
                  {leave.end_date !== leave.start_date && ` – ${formatDate(leave.end_date)}`}
                  {leave.department_name && <span className="text-slate-400"> &middot; {leave.department_name}</span>}
                </p>
              </div>
              <StatusBadge status={leave.status} />
            </div>
            <p className="mt-2 text-sm text-slate-700">"{leave.reason}"</p>
            <p className="mt-1 text-xs text-slate-400">Applied {formatDateTime(leave.created_at)}</p>
            {leave.decided_by_name && (
              <p className="mt-1 text-xs text-slate-500">
                {labelOf(leave.status)} by {leave.decided_by_name}
                {leave.decision_note && `: "${leave.decision_note}"`}
              </p>
            )}
            {leave.can_decide && (
              <div className="mt-3 flex gap-2">
                <button className="btn-primary" onClick={() => decide(leave, "approve")}>Approve</button>
                <button className="btn-secondary" onClick={() => setRejecting(leave)}>Reject</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {rejecting && (
        <Modal title={`Reject leave for ${rejecting.full_name}`} onClose={() => setRejecting(null)}>
          <form onSubmit={submitReject} className="space-y-3">
            <div>
              <label htmlFor="note" className="label">Reason (sent to the employee)</label>
              <textarea id="note" className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)}
                required maxLength={500} autoFocus />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setRejecting(null)}>Back</button>
              <button type="submit" className="btn-danger">Reject leave</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
