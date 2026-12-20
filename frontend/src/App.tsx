import { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import OjiLogo from "./components/OjiLogo";
import AttendanceReportPage from "./pages/AttendanceReportPage";
import AuditLogPage from "./pages/AuditLogPage";
import ChangePasswordPage from "./pages/ChangePasswordPage";
import DashboardPage from "./pages/DashboardPage";
import EmployeeDetailPage from "./pages/EmployeeDetailPage";
import EmployeeFormPage from "./pages/EmployeeFormPage";
import EmployeesPage from "./pages/EmployeesPage";
import ExitsPage from "./pages/ExitsPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import LeaveApprovalsPage from "./pages/LeaveApprovalsPage";
import LoginPage from "./pages/LoginPage";
import MyAttendancePage from "./pages/MyAttendancePage";
import MyExitPage from "./pages/MyExitPage";
import MyLeavePage from "./pages/MyLeavePage";
import MyOnboardingPage from "./pages/MyOnboardingPage";
import MyProfilePage from "./pages/MyProfilePage";
import OnboardingPage from "./pages/OnboardingPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";

function Loading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-slate-500" role="status">
      <OjiLogo variant="mark" className="h-12 w-12 animate-pulse" />
      Loading...
    </div>
  );
}

// only logged-in users; new hires must change the temporary password first
function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  // remember where the user wanted to go, so login can send them back there
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.must_change_password && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }
  return <>{children}</>;
}

// HR and admin only (the API checks this again on the server)
function RequireHR({ children }: { children: ReactNode }) {
  const { isHR } = useAuth();
  if (!isHR) return <Navigate to="/" replace />;
  return <>{children}</>;
}

// HR, admin and managers with direct reports
function RequireApprover({ children }: { children: ReactNode }) {
  const { user, isHR } = useAuth();
  if (!isHR && !user?.is_manager) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="profile" element={<MyProfilePage />} />
        <Route path="my-attendance" element={<MyAttendancePage />} />
        <Route path="my-leave" element={<MyLeavePage />} />
        <Route path="leave" element={<RequireApprover><LeaveApprovalsPage /></RequireApprover>} />
        <Route path="my-onboarding" element={<MyOnboardingPage />} />
        <Route path="my-exit" element={<MyExitPage />} />
        <Route path="change-password" element={<ChangePasswordPage />} />

        <Route path="employees" element={<RequireHR><EmployeesPage /></RequireHR>} />
        <Route path="employees/new" element={<RequireHR><EmployeeFormPage /></RequireHR>} />
        <Route path="employees/:id" element={<RequireHR><EmployeeDetailPage /></RequireHR>} />
        <Route path="employees/:id/edit" element={<RequireHR><EmployeeFormPage /></RequireHR>} />
        <Route path="onboarding" element={<RequireHR><OnboardingPage /></RequireHR>} />
        <Route path="attendance" element={<RequireHR><AttendanceReportPage /></RequireHR>} />
        <Route path="exits" element={<RequireHR><ExitsPage /></RequireHR>} />
        <Route path="audit" element={<RequireHR><AuditLogPage /></RequireHR>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
