import { FormEvent, useState } from "react";
import { api } from "../api/client";
import { Employee } from "../api/types";
import Modal from "./Modal";
import { todayISO } from "../utils/format";

interface Props {
  employee: Employee;
  onClose: () => void;
  onDone: () => void;
}

export default function StartExitModal({ employee, onClose, onDone }: Props) {
  const [reason, setReason] = useState("");
  const [lastDay, setLastDay] = useState(todayISO());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/exits", {
        method: "POST",
        body: { employee_id: employee.id, reason, last_working_day: lastDay },
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start exit");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Start exit for ${employee.full_name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div>
          <label htmlFor="exit_reason" className="label">Reason</label>
          <textarea id="exit_reason" className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
        </div>
        <div>
          <label htmlFor="exit_lwd" className="label">Last working day</label>
          <input id="exit_lwd" type="date" className="input" min={todayISO()} value={lastDay} onChange={(e) => setLastDay(e.target.value)} required />
        </div>
        <p className="text-xs text-slate-500">The exit is approved straight away and the employee moves to Notice period.</p>
        <button type="submit" className="btn-danger w-full" disabled={saving}>
          {saving ? "Saving..." : "Start exit"}
        </button>
      </form>
    </Modal>
  );
}
