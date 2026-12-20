import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { AttendanceDay, EmployeeDashboardData, HRDashboardData } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import Alert from "../components/Alert";
import AttendanceTrend from "../components/AttendanceTrend";
import BarList from "../components/BarList";
import StatCard from "../components/StatCard";
import StatusBadge from "../components/StatusBadge";
import { formatDate, formatTime } from "../utils/format";

function CheckInCard({ today, onChange }: { today: AttendanceDay; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const act = async (action: "check-in" | "check-out") => {
    setBusy(true);
    setError("");
    try {
      await api(`/attendance/${action}`, { method: "POST" });
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-slate-700">Today - {formatDate(today.work_date)}</h2>
        <StatusBadge status={today.check_in || today.status === "on_leave" ? today.status : "not checked in"} />
      </div>
      <Alert message={error} />
      <div className="mb-4 grid grid-cols-3 gap-2 text-center text-sm">
        <div>
          <p className="text-slate-500">Check in</p>
          <p className="font-medium">{formatTime(today.check_in)}</p>
        </div>
        <div>
          <p className="text-slate-500">Check out</p>
          <p className="font-medium">{formatTime(today.check_out)}</p>
        </div>
        <div>
          <p className="text-slate-500">Hours</p>
          <p className="font-medium">{today.total_hours ?? "-"}</p>
        </div>
      </div>
      {!today.check_in && today.status === "on_leave" && (
        <p className="mb-2 text-center text-sm text-violet-700">You are on approved leave today. Rest well!</p>
      )}
      {!today.check_in && (
        <button className="btn-primary w-full" disabled={busy} onClick={() => act("check-in")}>
          Check in
        </button>
      )}
      {today.check_in && !today.check_out && (
        <button className="btn-secondary w-full" disabled={busy} onClick={() => act("check-out")}>
          Check out
        </button>
      )}
      {today.check_out && <p className="text-center text-sm text-green-700">Done for today. See you tomorrow!</p>}
    </div>
  );
}

function HRSection() {
  const [data, setData] = useState<HRDashboardData | null>(null);

  useEffect(() => {
    api<HRDashboardData>("/dashboard/hr").then(setData).catch(() => setData(null));
  }, []);

  if (!data) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-semibold text-slate-800">Company overview</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Present today" value={data.today_present} tone="green" />
        <StatCard label="Absent today" value={data.today_absent} tone="red" />
        <StatCard label="On leave today" value={data.today_on_leave} />
        <StatCard label="Pending leave requests" value={data.pending_leaves} tone="amber" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Late today" value={data.today_late} tone="amber" />
        <StatCard label="Open onboardings" value={data.open_onboardings} tone="amber" />
        <StatCard label="Open exits" value={data.open_exits} tone="amber" />
        <StatCard label="Total employees" value={data.total_employees} />
      </div>
      <div className="card mt-4">
        <h3 className="mb-1 font-semibold text-slate-700">Attendance trend &middot; last 30 days</h3>
        <AttendanceTrend days={data.attendance_trend} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h3 className="mb-3 font-semibold text-slate-700">Headcount by status</h3>
          <BarList items={data.headcount_by_status} />
        </div>
        <div className="card">
          <h3 className="mb-3 font-semibold text-slate-700">Headcount by department</h3>
          <BarList items={data.headcount_by_department} />
        </div>
      </div>
    </section>
  );
}

export default function DashboardPage() {
  const { user, isHR } = useAuth();
  const [data, setData] = useState<EmployeeDashboardData | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    api<EmployeeDashboardData>("/dashboard/me")
      .then(setData)
      .catch((err) => setError(err.message));
  };

  useEffect(load, []);

  return (
    <div>
      <h1 className="page-title">Pranam, {user?.employee?.full_name.split(" ")[0] ?? "there"} 🙏</h1>
      <Alert message={error} />

      {data && (
        <div className="grid gap-4 lg:grid-cols-3">
          <CheckInCard today={data.today} onChange={load} />

          <div className="card">
            <h2 className="mb-3 font-semibold text-slate-700">This month</h2>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <p>Present: <b>{data.month_summary.present}</b></p>
              <p>Late: <b>{data.month_summary.late}</b></p>
              <p>Half day: <b>{data.month_summary.half_day}</b></p>
              <p>Absent: <b>{data.month_summary.absent}</b></p>
              <p>On leave: <b>{data.month_summary.on_leave ?? 0}</b></p>
            </div>
            <div className="mt-4 flex gap-4 text-sm">
              <Link to="/my-attendance" className="text-brand-600 hover:underline">View attendance &rarr;</Link>
              <Link to="/my-leave" className="text-brand-600 hover:underline">Apply for leave &rarr;</Link>
            </div>
          </div>

          <div className="card">
            <h2 className="mb-3 font-semibold text-slate-700">My status</h2>
            <p className="mb-2">
              <StatusBadge status={data.employee.status} />
            </p>
            {data.pending_onboarding_items.length > 0 ? (
              <>
                <p className="text-sm text-slate-600">Pending onboarding items:</p>
                <ul className="mt-1 list-inside list-disc text-sm text-slate-600">
                  {data.pending_onboarding_items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <Link to="/my-onboarding" className="mt-2 inline-block text-sm text-brand-600 hover:underline">
                  Open checklist &rarr;
                </Link>
              </>
            ) : (
              <p className="text-sm text-slate-500">No pending onboarding items.</p>
            )}
            {data.open_exit && (
              <p className="mt-3 text-sm text-orange-700">
                Exit {data.open_exit.status}, last working day {formatDate(data.open_exit.last_working_day)}
              </p>
            )}
          </div>
        </div>
      )}

      {isHR && <HRSection />}
    </div>
  );
}
