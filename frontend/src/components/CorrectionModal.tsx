import { FormEvent, useState } from "react";
import { api } from "../api/client";
import { AttendanceReportRow } from "../api/types";
import { formatDate } from "../utils/format";
import Modal from "./Modal";

function toHHMM(value: string | null): string {
  return value ? value.slice(11, 16) : "";
}

interface Props {
  row: AttendanceReportRow;
  onClose: () => void;
  onSaved: () => void;
}

export default function CorrectionModal({ row, onClose, onSaved }: Props) {
  const [checkIn, setCheckIn] = useState(toHHMM(row.check_in) || "09:00");
  const [checkOut, setCheckOut] = useState(toHHMM(row.check_out));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api("/attendance/correct", {
        method: "PUT",
        body: {
          employee_id: row.employee_id,
          work_date: row.work_date,
          check_in: checkIn,
          check_out: checkOut || null,
          reason,
        },
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Correct attendance" onClose={onClose}>
      <p className="mb-3 text-sm text-slate-600">
        {row.full_name} ({row.employee_code}) &middot; {formatDate(row.work_date)}
      </p>
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="c_in" className="label">Check in</label>
            <input id="c_in" type="time" className="input" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="c_out" className="label">Check out</label>
            <input id="c_out" type="time" className="input" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="c_reason" className="label">Reason (required, saved in audit log)</label>
          <textarea id="c_reason" className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
        </div>
        <button type="submit" className="btn-primary w-full" disabled={saving}>
          {saving ? "Saving..." : "Save correction"}
        </button>
      </form>
    </Modal>
  );
}
