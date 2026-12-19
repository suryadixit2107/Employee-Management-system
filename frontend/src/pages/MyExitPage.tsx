import { FormEvent, useEffect, useState } from "react";
import { api } from "../api/client";
import { ExitRequest } from "../api/types";
import Alert from "../components/Alert";
import StatusBadge from "../components/StatusBadge";
import { formatDate, todayISO } from "../utils/format";

export default function MyExitPage() {
  const [exits, setExits] = useState<ExitRequest[]>([]);
  const [reason, setReason] = useState("");
  const [lastDay, setLastDay] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = () => {
    api<ExitRequest[]>("/exits").then(setExits);
  };

  useEffect(load, []);

  const open = exits.find((e) => e.status === "requested" || e.status === "approved");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm("Submit your resignation to HR?")) return;
    setError("");
    try {
      await api("/exits/resign", { method: "POST", body: { reason, last_working_day: lastDay } });
      setMessage("Resignation submitted. HR will review it.");
      setReason("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit");
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="page-title">Resignation</h1>
      <Alert message={error} />
      <Alert type="success" message={message} />

      {open ? (
        <div className="card">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-700">Your exit request</h2>
            <StatusBadge status={open.status} />
          </div>
          <p className="mt-2 text-sm">Last working day: <b>{formatDate(open.last_working_day)}</b></p>
          <p className="mt-1 text-sm text-slate-600">Reason: {open.reason}</p>
          {open.status === "approved" && (
            <p className="mt-2 text-sm text-slate-600">
              You are in your notice period. Exit checklist: {open.checklist_done}/{open.checklist_total} done.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card space-y-3">
          <p className="text-sm text-slate-600">
            Submit your resignation. HR will approve it and you will move to your notice period.
          </p>
          <div>
            <label htmlFor="reason" className="label">Reason</label>
            <textarea id="reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
          </div>
          <div>
            <label htmlFor="lwd" className="label">Proposed last working day</label>
            <input id="lwd" type="date" className="input" min={todayISO()} value={lastDay} onChange={(e) => setLastDay(e.target.value)} required />
          </div>
          <button type="submit" className="btn-danger">Submit resignation</button>
        </form>
      )}

      {exits.filter((e) => e !== open).length > 0 && (
        <div className="mt-6">
          <h2 className="mb-2 font-semibold text-slate-700">History</h2>
          <ul className="space-y-2 text-sm">
            {exits
              .filter((e) => e !== open)
              .map((e) => (
                <li key={e.id} className="card flex items-center justify-between">
                  <span>{formatDate(e.created_at.slice(0, 10))} - {e.reason}</span>
                  <StatusBadge status={e.status} />
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
