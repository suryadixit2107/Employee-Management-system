// These types match the response models in backend/app/schemas.py

export type Role = "admin" | "hr" | "employee";
export type EmployeeStatus = "onboarding" | "active" | "notice_period" | "exited";

export interface EmployeeBrief {
  id: number;
  employee_code: string;
  full_name: string;
  status: EmployeeStatus;
  designation: string;
}

export interface Me {
  id: number;
  email: string;
  role: Role;
  must_change_password: boolean;
  is_manager: boolean;
  employee: EmployeeBrief | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: Me;
}

export interface Department {
  id: number;
  name: string;
}

export interface Employee {
  id: number;
  employee_code: string;
  full_name: string;
  email: string;
  phone: string | null;
  address: string | null;
  department_id: number | null;
  department_name: string | null;
  designation: string;
  manager_id: number | null;
  manager_name: string | null;
  date_of_joining: string;
  status: EmployeeStatus;
  role: Role;
  is_active: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface EmployeeOption {
  id: number;
  employee_code: string;
  full_name: string;
}

export interface ChecklistItem {
  id: number;
  kind: "onboarding" | "exit";
  title: string;
  is_done: boolean;
  done_at: string | null;
}

export interface OnboardingRow {
  employee: Employee;
  done: number;
  total: number;
}

export interface DocumentInfo {
  id: number;
  doc_type: string;
  original_name: string;
  content_type: string;
  size_bytes: number;
  uploaded_at: string;
}

export interface AttendanceDay {
  work_date: string;
  check_in: string | null;
  check_out: string | null;
  total_hours: number | null;
  status: string;
  is_corrected: boolean;
}

export interface MonthAttendance {
  month: string;
  days: AttendanceDay[];
  summary: Record<string, number>;
}

export interface AttendanceReportRow extends AttendanceDay {
  employee_id: number;
  employee_code: string;
  full_name: string;
  department_name: string | null;
}

export interface ExitRequest {
  id: number;
  employee_id: number;
  employee_code: string;
  full_name: string;
  initiated_by: "employee" | "hr";
  reason: string;
  last_working_day: string;
  status: "requested" | "approved" | "rejected" | "completed";
  hr_note: string | null;
  created_at: string;
  approved_at: string | null;
  closed_at: string | null;
  checklist_done: number;
  checklist_total: number;
}

export interface CountItem {
  label: string;
  count: number;
}

export interface HRDashboardData {
  total_employees: number;
  headcount_by_status: CountItem[];
  headcount_by_department: CountItem[];
  today_present: number;
  today_late: number;
  today_absent: number;
  open_onboardings: number;
  open_exits: number;
  today_on_leave: number;
  pending_leaves: number;
  attendance_trend: TrendDay[];
}

export interface TrendDay {
  work_date: string;
  present: number;
  late: number;
  half_day: number;
  on_leave: number;
  absent: number;
}

export interface EmployeeDashboardData {
  employee: Employee;
  today: AttendanceDay;
  month_summary: Record<string, number>;
  pending_onboarding_items: string[];
  open_exit: ExitRequest | null;
}

export interface AuditLog {
  id: number;
  actor_email: string | null;
  action: string;
  entity: string;
  entity_id: number | null;
  details: string | null;
  created_at: string;
}

export type LeaveType = "casual" | "sick" | "earned";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface LeaveRequest {
  id: number;
  employee_id: number;
  employee_code: string;
  full_name: string;
  department_name: string | null;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
  can_decide: boolean;
}

export interface LeaveBalance {
  leave_type: LeaveType;
  quota: number;
  used: number;
  pending: number;
  available: number;
}

export interface MyLeaves {
  year: number;
  balances: LeaveBalance[];
  requests: LeaveRequest[];
}
