import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { labelOf } from "../utils/format";
import BrandLogo from "./BrandLogo";
import ThemeToggle from "./ThemeToggle";

interface NavItem {
  to: string;
  label: string;
}

const EMPLOYEE_LINKS: NavItem[] = [
  { to: "/", label: "Dashboard" },
  { to: "/my-attendance", label: "My attendance" },
  { to: "/my-leave", label: "My leave" },
  { to: "/my-onboarding", label: "My onboarding" },
  { to: "/profile", label: "My profile" },
  { to: "/my-exit", label: "Resignation" },
];

const HR_LINKS: NavItem[] = [
  { to: "/employees", label: "Employees" },
  { to: "/onboarding", label: "Onboarding" },
  { to: "/attendance", label: "Attendance" },
  { to: "/exits", label: "Exits" },
  { to: "/audit", label: "Audit log" },
];

export default function Layout() {
  const { user, isHR, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { state: { notice: "You have been signed out." } });
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `block rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-brand-50 hover:text-brand-700"
    }`;

  const nav = (
    <nav className="space-y-1" onClick={() => setMenuOpen(false)}>
      {EMPLOYEE_LINKS.map((l) => (
        <NavLink key={l.to} to={l.to} end={l.to === "/"} className={linkClass}>
          {l.label}
        </NavLink>
      ))}
      {(isHR || user?.is_manager) && (
        <>
          <p className="px-3 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {isHR ? "HR" : "Team"}
          </p>
          <NavLink to="/leave" className={linkClass}>
            Leave requests
          </NavLink>
        </>
      )}
      {isHR && (
        <>
          {HR_LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </>
      )}
      <p className="px-3 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Account</p>
      <NavLink to="/change-password" className={linkClass}>
        Change password
      </NavLink>
    </nav>
  );

  return (
    <div className="min-h-screen">
      {/* top bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-surface/95 px-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <button
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d="M2 4h16v2H2zM2 9h16v2H2zM2 14h16v2H2z" />
            </svg>
          </button>
          <span className="sm:hidden">
            <BrandLogo showName={false} />
          </span>
          <span className="hidden sm:block">
            <BrandLogo />
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium text-slate-700">{user?.employee?.full_name ?? user?.email}</p>
            <p className="text-xs text-slate-500">{user?.role === "hr" ? "HR" : labelOf(user?.role ?? "")}</p>
          </div>
          <span
            className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800"
            aria-hidden="true"
          >
            {(user?.employee?.full_name ?? user?.email ?? "?")
              .split(" ")
              .map((w) => w[0])
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </span>
          <ThemeToggle />
          <button className="btn-secondary" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <div className="flex">
        {/* sidebar on desktop */}
        <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-surface p-3 md:block md:min-h-[calc(100vh-4rem)]">
          {nav}
        </aside>

        {/* slide-in menu on mobile */}
        {menuOpen && (
          <div className="fixed inset-0 top-16 z-20 bg-black/30 md:hidden" onClick={() => setMenuOpen(false)}>
            <aside className="h-full w-64 bg-surface p-3 shadow-lg" onClick={(e) => e.stopPropagation()}>
              {nav}
            </aside>
          </div>
        )}

        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
