interface Props {
  label: string;
  value: number | string;
  tone?: "default" | "green" | "red" | "amber";
}

const TONES = {
  default: "text-slate-800",
  green: "text-green-700",
  red: "text-red-600",
  amber: "text-amber-600",
};

export default function StatCard({ label, value, tone = "default" }: Props) {
  return (
    <div className="card">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${TONES[tone]}`}>{value}</p>
    </div>
  );
}
