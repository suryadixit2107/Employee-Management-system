import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { Department, Employee, Page } from "../api/types";
import Alert from "../components/Alert";
import Pagination from "../components/Pagination";
import StatusBadge from "../components/StatusBadge";
import { formatDate } from "../utils/format";

const PAGE_SIZE = 10;

export default function EmployeesPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<Employee> | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Department[]>("/departments").then(setDepartments);
  }, []);

  useEffect(() => {
    // small delay so we don't call the API on every key press
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
      if (search) params.set("q", search);
      if (departmentId) params.set("department_id", departmentId);
      if (status) params.set("status", status);
      api<Page<Employee>>(`/employees?${params}`)
        .then(setData)
        .catch((err) => setError(err.message));
    }, 300);
    return () => clearTimeout(timer);
  }, [search, departmentId, status, page]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title mb-0">Employees</h1>
        <Link to="/employees/new" className="btn-primary">
          + Add employee
        </Link>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <input
          className="input"
          placeholder="Search by name or ID"
          aria-label="Search by name or ID"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          className="input"
          aria-label="Filter by department"
          value={departmentId}
          onChange={(e) => {
            setDepartmentId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          className="input"
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="onboarding">Onboarding</option>
          <option value="active">Active</option>
          <option value="notice_period">Notice period</option>
          <option value="exited">Exited</option>
        </select>
      </div>

      <Alert message={error} />

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Department</th>
              <th>Designation</th>
              <th>Joined</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data?.items.map((emp) => (
              <tr key={emp.id} className="hover:bg-slate-50">
                <td className="font-mono text-xs">{emp.employee_code}</td>
                <td>
                  <Link to={`/employees/${emp.id}`} className="font-medium text-brand-600 hover:underline">
                    {emp.full_name}
                  </Link>
                  {!emp.is_active && <span className="ml-2 text-xs text-red-600">(login disabled)</span>}
                </td>
                <td>{emp.department_name ?? "-"}</td>
                <td>{emp.designation}</td>
                <td>{formatDate(emp.date_of_joining)}</td>
                <td>
                  <StatusBadge status={emp.status} />
                </td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-500">
                  No employees found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />}
    </div>
  );
}
