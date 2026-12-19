import { CountItem } from "../api/types";
import { labelOf } from "../utils/format";

// very small horizontal bar chart, no chart library needed
export default function BarList({ items }: { items: CountItem[] }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-slate-600">{labelOf(item.label)}</span>
            <span className="font-medium text-slate-800">{item.count}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-brand-500" style={{ width: `${(item.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
