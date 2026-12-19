import { FormEvent, useEffect, useState } from "react";
import { api } from "../api/client";
import { Employee } from "../api/types";
import Alert from "../components/Alert";
import StatusBadge from "../components/StatusBadge";
import { formatDate } from "../utils/format";

export default function MyProfilePage() {
  const [emp, setEmp] = useState<Employee | null>(null);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<Employee>("/employees/me").then((data) => {
      setEmp(data);
      setPhone(data.phone ?? "");
      setAddress(data.address ?? "");
    });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      const data = await api<Employee>("/employees/me", {
        method: "PATCH",
        body: { phone: phone || null, address: address || null },
      });
      setEmp(data);
      setMessage("Profile updated");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    }
  };

  if (!emp) return null;

  return (
    <div className="max-w-2xl">
      <h1 className="page-title">My profile</h1>
      <div className="card mb-4 grid gap-3 text-sm sm:grid-cols-2">
        <p><span className="text-slate-500">Employee ID:</span> {emp.employee_code}</p>
        <p><span className="text-slate-500">Name:</span> {emp.full_name}</p>
        <p><span className="text-slate-500">Email:</span> {emp.email}</p>
        <p><span className="text-slate-500">Department:</span> {emp.department_name}</p>
        <p><span className="text-slate-500">Designation:</span> {emp.designation}</p>
        <p><span className="text-slate-500">Manager:</span> {emp.manager_name ?? "-"}</p>
        <p><span className="text-slate-500">Joined:</span> {formatDate(emp.date_of_joining)}</p>
        <p><span className="text-slate-500">Status:</span> <StatusBadge status={emp.status} /></p>
      </div>

      <form onSubmit={handleSubmit} className="card space-y-3">
        <h2 className="font-semibold text-slate-700">Contact details</h2>
        <p className="text-xs text-slate-500">You can change your phone and address. For other changes contact HR.</p>
        <Alert message={error} />
        <Alert type="success" message={message} />
        <div>
          <label htmlFor="phone" className="label">Phone</label>
          <input id="phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label htmlFor="address" className="label">Address</label>
          <textarea id="address" className="input" rows={3} value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <button type="submit" className="btn-primary">Save</button>
      </form>
    </div>
  );
}
