import { FormEvent, useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import { LeaveType, MyLeaves } from "../api/types";
import Alert from "../components/Alert";
import StatusBadge from "../components/StatusBadge";
import { formatDate, labelOf, todayISO } from "../utils/format";

const TYPES: { value: LeaveType; label: string; hint: string }[] = [
  { value: "casual", label: "Casual", hint: "Personal work, plan ahead" },
  { value: "sick", label: "Sick", hint: "Can be applied up to 30 days after" },
  { value: "earned", label: "Earned", hint: "Longer, planned time off" },
];

// working days (Mon-Fri) between two ISO dates, same rule as the server
function workingDays(start: string, end: string): number {
  if (!start || !end || end < start) return 0;
  let count = 0;
  const day = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (day <= last) {
    const dow = day.getDay();
    if (dow !== 0 && dow !== 6) count++;
    day.setDate(day.getDate() + 1);
  }
  return count;
}

function daysAgoISO(days: number): string {
  const d = new Date(`${todayISO()}T00:00:00`);
  d.setDate(d.getDate() - days);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

export default function MyLeavePage() {
  const [data, setData] = useState<MyLeaves | null>(null);
  const [leaveType, setLeaveType] = useState<LeaveType>("casual");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = () => {
    api<MyLeaves>("/leaves/me")
      .then(setData)
      .catch((err) => setError(err.message));
  };
  useEffect(load, []);

  const days = useMemo(() => workingDays(start, end || start), [start, end]);
  const balance = data?.balances.find((b) => b.leave_type === leaveType);
  const minStart = leaveType === "sick" ? daysAgoISO(30) : todayISO();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    try {
      await api("/leaves", {
        method: "POST",
        body: { leave_type: leaveType, start_date: start, end_date: end || start, reason },
      });
      setMessage("Leave request sent. Your manager and HR have been notified by email.");
      setStart("");
      setEnd("");
      setReason("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply");
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (id: number) => {
    if (!window.confirm("Cancel this leave request?")) return;
    setError("");
    setMessage("");
    try {
      await api(`/leaves/${id}/cancel`, { method: "POST" });
      setMessage("Leave cancelled.");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel");
    }
  };

  const today = todayISO();

  return (
    <div className="max-w-4xl">
      <h1 className="page-title">My leave</h1>
      <Alert message={error} />
      <Alert type="success" message={message} />

      {/* balances */}
      {data && (
        <p className="mb-2 text-sm text-slate-500">
          Balance for {data.year} &middot; leave on later dates counts against that year's balance
        </p>
      )}
      <div className="mb-6 grid gap-3 sm:grid-cols-3" aria-label="Leave balance">
        {data?.balances.map((b) => (
          <div key={b.leave_type} className="card">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{labelOf(b.leave_type)} leave</p>
            <p className="mt-1 text-2xl font-semibold text-slate-800">
              {b.available}
              <span className="text-sm font-normal text-slate-500"> / {b.quota} days left</span>
            </p>
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <div className="bg-brand-600" style={{ width: `${(b.used / b.quota) * 100}%` }} />
              <div className="bg-amber-400" style={{ width: `${(b.pending / b.quota) * 100}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {b.used} used{b.pending > 0 && ` · ${b.pending} waiting for approval`}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* apply */}
        <form onSubmit={handleSubmit} className="card space-y-3 lg:col-span-2" aria-label="Apply for leave">
          <h2 className="font-semibold text-slate-700">Apply for leave</h2>
          <fieldset>
            <legend className="label">Type</legend>
            <div className="grid grid-cols-3 gap-2">
              {TYPES.map((t) => (
                <label
                  key={t.value}
                  className={`cursor-pointer rounded-lg border px-2 py-2 text-center text-sm font-medium transition ${
                    leaveType === t.value
                      ? "border-brand-600 bg-brand-50 text-brand-700"
                      : "border-slate-300 text-slate-600 hover:border-brand-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="leave_type"
                    value={t.value}
                    checked={leaveType === t.value}
                    onChange={() => setLeaveType(t.value)}
                    className="sr-only"
                  />
                  {t.label}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-500">{TYPES.find((t) => t.value === leaveType)?.hint}</p>
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="start" className="label">From</label>
              <input id="start" type="date" className="input" min={minStart} value={start}
                onChange={(e) => setStart(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="end" className="label">To</label>
              <input id="end" type="date" className="input" min={start || minStart} value={end}
                onChange={(e) => setEnd(e.target.value)} placeholder="Same day" />
            </div>
          </div>
          {start && (
            <p className={`text-sm ${balance && days > balance.available ? "text-red-600" : "text-slate-600"}`}>
              {days === 0
                ? "These dates are only weekend days."
                : `${days} working day${days > 1 ? "s" : ""} (weekends are not counted)`}
              {balance && days > balance.available && ` · only ${balance.available} left`}
            </p>
          )}
          <div>
            <label htmlFor="reason" className="label">Reason</label>
            <textarea id="reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
              required minLength={3} maxLength={500} />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={saving || days === 0}>
            {saving ? "Sending..." : "Apply"}
          </button>
        </form>

        {/* history */}
        <div className="lg:col-span-3">
          <h2 className="mb-2 font-semibold text-slate-700">My requests</h2>
          {data && data.requests.length === 0 && <p className="text-sm text-slate-500">No leave requests yet.</p>}
          <ul className="space-y-2">
            {data?.requests.map((r) => {
              const cancellable = r.status === "pending" || (r.status === "approved" && r.start_date > today);
              return (
                <li key={r.id} className="card">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-800">
                        {labelOf(r.leave_type)} leave &middot; {r.days} day{r.days > 1 ? "s" : ""}
                      </p>
                      <p className="text-sm text-slate-600">
                        {formatDate(r.start_date)}
                        {r.end_date !== r.start_date && ` – ${formatDate(r.end_date)}`}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-sm text-slate-600">"{r.reason}"</p>
                  {r.decided_by_name && (
                    <p className="mt-1 text-xs text-slate-500">
                      {labelOf(r.status)} by {r.decided_by_name}
                      {r.decision_note && `: "${r.decision_note}"`}
                    </p>
                  )}
                  {cancellable && (
                    <button className="btn-secondary mt-2 py-1 text-xs" onClick={() => cancel(r.id)}>
                      Cancel request
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
