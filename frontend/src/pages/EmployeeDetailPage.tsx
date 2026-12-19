import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import { ChecklistItem, Employee } from "../api/types";
import Alert from "../components/Alert";
import Checklist from "../components/Checklist";
import Documents from "../components/Documents";
import StartExitModal from "../components/StartExitModal";
import StatusBadge from "../components/StatusBadge";
import { formatDate, labelOf } from "../utils/format";

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-800">{value || "-"}</dd>
    </div>
  );
}

export default function EmployeeDetailPage() {
  const { id } = useParams();
  const [emp, setEmp] = useState<Employee | null>(null);
  const [onboarding, setOnboarding] = useState<ChecklistItem[]>([]);
  const [exitItems, setExitItems] = useState<ChecklistItem[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showExit, setShowExit] = useState(false);

  const load = () => {
    api<Employee>(`/employees/${id}`).then(setEmp).catch((err) => setError(err.message));
    api<ChecklistItem[]>(`/employees/${id}/checklist?kind=onboarding`).then(setOnboarding);
    api<ChecklistItem[]>(`/employees/${id}/checklist?kind=exit`).then(setExitItems);
  };

  useEffect(load, [id]);

  const action = async (path: string, successText: string) => {
    setError("");
    setMessage("");
    try {
      await api(path, { method: "POST" });
      setMessage(successText);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  if (!emp) return <Alert message={error || ""} />;

  const onboardingDone = onboarding.length > 0 && onboarding.every((i) => i.is_done);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800">{emp.full_name}</h1>
          <p className="text-sm text-slate-500">
            {emp.employee_code} &middot; {emp.designation} &middot; <StatusBadge status={emp.status} />
            {!emp.is_active && <span className="ml-2 text-red-600">Login disabled</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/employees/${emp.id}/edit`} className="btn-secondary">Edit</Link>
          {emp.status !== "exited" &&
            (emp.is_active ? (
              <button className="btn-secondary" onClick={() => action(`/employees/${emp.id}/deactivate`, "Login disabled")}>
                Deactivate
              </button>
            ) : (
              <button className="btn-secondary" onClick={() => action(`/employees/${emp.id}/reactivate`, "Login enabled")}>
                Reactivate
              </button>
            ))}
          {(emp.status === "active" || emp.status === "onboarding") && (
            <button className="btn-danger" onClick={() => setShowExit(true)}>Start exit</button>
          )}
        </div>
      </div>

      <Alert message={error} />
      <Alert type="success" message={message} />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 font-semibold text-slate-700">Details</h2>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Email" value={emp.email} />
            <Field label="Phone" value={emp.phone} />
            <Field label="Department" value={emp.department_name} />
            <Field label="Manager" value={emp.manager_name} />
            <Field label="Date of joining" value={formatDate(emp.date_of_joining)} />
            <Field label="Role" value={labelOf(emp.role)} />
            <div className="sm:col-span-2">
              <Field label="Address" value={emp.address} />
            </div>
          </dl>
        </div>

        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-slate-700">Onboarding checklist</h2>
            {emp.status === "onboarding" && (
              <button
                className="btn-primary"
                disabled={!onboardingDone}
                title={onboardingDone ? "" : "Finish all items first"}
                onClick={() => action(`/employees/${emp.id}/activate`, "Employee is now Active")}
              >
                Mark active
              </button>
            )}
          </div>
          <Checklist items={onboarding} editable={emp.status === "onboarding"} onChange={load} />
        </div>

        {exitItems.length > 0 && (
          <div className="card">
            <h2 className="mb-3 font-semibold text-slate-700">Exit checklist</h2>
            <Checklist items={exitItems} editable={emp.status === "notice_period"} onChange={load} />
            <Link to="/exits" className="mt-3 inline-block text-sm text-brand-600 hover:underline">
              Go to exits &rarr;
            </Link>
          </div>
        )}

        <div className="card">
          <h2 className="mb-3 font-semibold text-slate-700">Documents</h2>
          <Documents employeeId={emp.id} />
        </div>
      </div>

      {showExit && (
        <StartExitModal
          employee={emp}
          onClose={() => setShowExit(false)}
          onDone={() => {
            setShowExit(false);
            setMessage("Exit started. Employee is now in notice period.");
            load();
          }}
        />
      )}
    </div>
  );
}
