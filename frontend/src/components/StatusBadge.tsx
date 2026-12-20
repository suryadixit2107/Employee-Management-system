import { labelOf } from "../utils/format";

const COLORS: Record<string, string> = {
  // employee status
  onboarding: "bg-amber-100 text-amber-800",
  active: "bg-green-100 text-green-800",
  notice_period: "bg-orange-100 text-orange-800",
  exited: "bg-slate-200 text-slate-700",
  // attendance
  present: "bg-green-100 text-green-800",
  working: "bg-sky-100 text-sky-800",
  late: "bg-yellow-100 text-yellow-800",
  half_day: "bg-orange-100 text-orange-800",
  absent: "bg-red-100 text-red-700",
  weekend: "bg-slate-100 text-slate-500",
  on_leave: "bg-violet-100 text-violet-800",
  // exits
  requested: "bg-amber-100 text-amber-800",
  approved: "bg-sky-100 text-sky-800",
  rejected: "bg-red-100 text-red-700",
  completed: "bg-slate-200 text-slate-700",
  // leave (approved / rejected shared with exits)
  pending: "bg-amber-100 text-amber-800",
  cancelled: "bg-slate-200 text-slate-600",
};

export default function StatusBadge({ status }: { status: string }) {
  const color = COLORS[status] ?? "bg-slate-100 text-slate-700";
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>{labelOf(status)}</span>
  );
}
