import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { OnboardingRow } from "../api/types";
import { formatDate } from "../utils/format";

export default function OnboardingPage() {
  const [rows, setRows] = useState<OnboardingRow[] | null>(null);

  useEffect(() => {
    api<OnboardingRow[]>("/onboarding").then(setRows);
  }, []);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title mb-0">Open onboardings</h1>
        <Link to="/employees/new" className="btn-primary">+ New hire</Link>
      </div>
      {rows && rows.length === 0 && <p className="text-slate-500">Nobody is onboarding right now.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows?.map(({ employee, done, total }) => (
          <Link key={employee.id} to={`/employees/${employee.id}`} className="card block hover:border-brand-500">
            <p className="font-medium text-slate-800">{employee.full_name}</p>
            <p className="text-sm text-slate-500">
              {employee.designation} &middot; {employee.department_name}
            </p>
            <p className="mt-1 text-xs text-slate-500">Joining {formatDate(employee.date_of_joining)}</p>
            <div className="mt-3 h-2 rounded-full bg-slate-100">
              <div className="h-2 rounded-full bg-green-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {done}/{total} checklist items done
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
