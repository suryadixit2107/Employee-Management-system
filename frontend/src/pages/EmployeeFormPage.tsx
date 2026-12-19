import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { Department, Employee, EmployeeOption } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import Alert from "../components/Alert";
import Modal from "../components/Modal";
import { todayISO } from "../utils/format";

interface FormState {
  full_name: string;
  email: string;
  phone: string;
  address: string;
  department_id: string;
  designation: string;
  manager_id: string;
  date_of_joining: string;
  role: string;
}

const EMPTY: FormState = {
  full_name: "",
  email: "",
  phone: "",
  address: "",
  department_id: "",
  designation: "",
  manager_id: "",
  date_of_joining: todayISO(),
  role: "employee",
};

export default function EmployeeFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();

  const [form, setForm] = useState<FormState>(EMPTY);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [managers, setManagers] = useState<EmployeeOption[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ id: number; email: string; password: string } | null>(null);

  useEffect(() => {
    api<Department[]>("/departments").then(setDepartments);
    api<EmployeeOption[]>("/employees/options").then(setManagers);
    if (id) {
      api<Employee>(`/employees/${id}`)
        .then((emp) =>
          setForm({
            full_name: emp.full_name,
            email: emp.email,
            phone: emp.phone ?? "",
            address: emp.address ?? "",
            department_id: String(emp.department_id ?? ""),
            designation: emp.designation,
            manager_id: emp.manager_id ? String(emp.manager_id) : "",
            date_of_joining: emp.date_of_joining,
            role: emp.role,
          }),
        )
        .catch((err) => setError(err.message));
    }
  }, [id]);

  const update = (field: keyof FormState, value: string) => setForm({ ...form, [field]: value });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    const body = {
      full_name: form.full_name,
      email: form.email,
      phone: form.phone || null,
      address: form.address || null,
      department_id: Number(form.department_id),
      designation: form.designation,
      manager_id: form.manager_id ? Number(form.manager_id) : null,
      date_of_joining: form.date_of_joining,
      role: form.role,
    };
    try {
      if (isEdit) {
        await api<Employee>(`/employees/${id}`, { method: "PATCH", body });
        navigate(`/employees/${id}`);
      } else {
        const res = await api<{ employee: Employee; temp_password: string }>("/employees", { method: "POST", body });
        setCreated({ id: res.employee.id, email: res.employee.email, password: res.temp_password });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="page-title">{isEdit ? "Edit employee" : "Add new employee"}</h1>
      <Alert message={error} />

      <form onSubmit={handleSubmit} className="card grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="full_name" className="label">Full name *</label>
          <input id="full_name" className="input" value={form.full_name} onChange={(e) => update("full_name", e.target.value)} required />
        </div>
        <div>
          <label htmlFor="email" className="label">Email *</label>
          <input id="email" type="email" className="input" value={form.email} onChange={(e) => update("email", e.target.value)} required />
        </div>
        <div>
          <label htmlFor="phone" className="label">Phone</label>
          <input id="phone" className="input" value={form.phone} onChange={(e) => update("phone", e.target.value)} placeholder="98765 43210" />
        </div>
        <div>
          <label htmlFor="doj" className="label">Date of joining *</label>
          <input id="doj" type="date" className="input" value={form.date_of_joining} onChange={(e) => update("date_of_joining", e.target.value)} required />
        </div>
        <div>
          <label htmlFor="department" className="label">Department *</label>
          <select id="department" className="input" value={form.department_id} onChange={(e) => update("department_id", e.target.value)} required>
            <option value="">Select...</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="designation" className="label">Designation *</label>
          <input id="designation" className="input" value={form.designation} onChange={(e) => update("designation", e.target.value)} required />
        </div>
        <div>
          <label htmlFor="manager" className="label">Manager</label>
          <select id="manager" className="input" value={form.manager_id} onChange={(e) => update("manager_id", e.target.value)}>
            <option value="">No manager</option>
            {managers
              .filter((m) => String(m.id) !== id)
              .map((m) => (
                <option key={m.id} value={m.id}>{m.full_name} ({m.employee_code})</option>
              ))}
          </select>
        </div>
        <div>
          <label htmlFor="role" className="label">Role</label>
          <select
            id="role"
            className="input"
            value={form.role}
            onChange={(e) => update("role", e.target.value)}
            disabled={user?.role !== "admin"}
          >
            <option value="employee">Employee</option>
            <option value="hr">HR</option>
            <option value="admin">Admin</option>
          </select>
          {user?.role !== "admin" && <p className="mt-1 text-xs text-slate-500">Only an admin can change roles.</p>}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="address" className="label">Address</label>
          <textarea id="address" className="input" rows={2} value={form.address} onChange={(e) => update("address", e.target.value)} />
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create employee"}
          </button>
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)}>
            Cancel
          </button>
        </div>
      </form>

      {created && (
        <Modal title="Employee created" onClose={() => navigate(`/employees/${created.id}`)}>
          <p className="mb-3 text-sm text-slate-600">
            The new hire is in <b>Onboarding</b>. Share these login details with them. The temporary password is shown
            only once and must be changed at first login.
          </p>
          <div className="rounded-md bg-slate-50 p-3 font-mono text-sm">
            <p>Email: {created.email}</p>
            <p>Password: {created.password}</p>
          </div>
          <button className="btn-primary mt-4 w-full" onClick={() => navigate(`/employees/${created.id}`)}>
            Go to employee
          </button>
        </Modal>
      )}
    </div>
  );
}
