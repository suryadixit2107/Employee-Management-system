import { useEffect, useState } from "react";
import { api } from "../api/client";
import { ChecklistItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import Checklist from "../components/Checklist";
import Documents from "../components/Documents";

export default function MyOnboardingPage() {
  const { user } = useAuth();
  const employeeId = user?.employee?.id;
  const [items, setItems] = useState<ChecklistItem[]>([]);

  useEffect(() => {
    if (employeeId) api<ChecklistItem[]>(`/employees/${employeeId}/checklist`).then(setItems);
  }, [employeeId]);

  if (!employeeId) return <p>No employee profile.</p>;

  return (
    <div>
      <h1 className="page-title">My onboarding</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-1 font-semibold text-slate-700">Checklist</h2>
          <p className="mb-3 text-xs text-slate-500">HR ticks these items off as they are completed.</p>
          <Checklist items={items} editable={false} />
        </div>
        <div className="card">
          <h2 className="mb-1 font-semibold text-slate-700">My documents</h2>
          <p className="mb-3 text-xs text-slate-500">Upload your ID proof and signed offer letter.</p>
          <Documents employeeId={employeeId} />
        </div>
      </div>
    </div>
  );
}
