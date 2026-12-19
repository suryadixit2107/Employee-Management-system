import { useState } from "react";
import { api } from "../api/client";
import { ChecklistItem } from "../api/types";
import { formatDateTime } from "../utils/format";

interface Props {
  items: ChecklistItem[];
  editable: boolean; // only HR can tick items
  onChange?: () => void;
}

export default function Checklist({ items, editable, onChange }: Props) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const toggle = async (item: ChecklistItem) => {
    setBusyId(item.id);
    setError("");
    try {
      await api(`/checklist-items/${item.id}`, { method: "PATCH", body: { is_done: !item.is_done } });
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update");
    } finally {
      setBusyId(null);
    }
  };

  const done = items.filter((i) => i.is_done).length;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-slate-600">
          {done} of {items.length} done
        </span>
        <div className="h-2 w-32 rounded-full bg-slate-100">
          <div
            className="h-2 rounded-full bg-green-500"
            style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }}
          />
        </div>
      </div>
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      <ul className="divide-y divide-slate-100">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 py-2">
            <input
              id={`item-${item.id}`}
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
              checked={item.is_done}
              disabled={!editable || busyId === item.id}
              onChange={() => toggle(item)}
            />
            <label htmlFor={`item-${item.id}`} className="flex-1 text-sm">
              <span className={item.is_done ? "text-slate-400 line-through" : "text-slate-700"}>{item.title}</span>
              {item.done_at && <span className="block text-xs text-slate-400">Done {formatDateTime(item.done_at)}</span>}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
