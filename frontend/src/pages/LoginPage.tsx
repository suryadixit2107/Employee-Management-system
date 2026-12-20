import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthShell from "../components/AuthShell";
import PasswordInput from "../components/PasswordInput";

const REMEMBERED_EMAIL = "oji_ems_email"; // only the email is remembered, never the password
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@employee.stpl" },
  { role: "HR", email: "hr@employee.stpl" },
  { role: "Employee", email: "rahul.verma@employee.stpl" },
  { role: "New hire", email: "neha.gupta@employee.stpl" },
];
const DEMO_PASSWORD = "Password@123";

interface LocationState {
  from?: string;
  notice?: string;
}

export default function LoginPage() {
  const { user, login, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LocationState;

  const [email, setEmail] = useState(() => localStorage.getItem(REMEMBERED_EMAIL) ?? "");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(() => !!localStorage.getItem(REMEMBERED_EMAIL));
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // focus the first empty field
  useEffect(() => {
    (email ? passwordRef : emailRef).current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (user) return <Navigate to={user.must_change_password ? "/change-password" : state.from ?? "/"} replace />;

  const validate = () => {
    const next: typeof errors = {};
    if (!email.trim()) next.email = "Please enter your email address";
    else if (!EMAIL_RE.test(email.trim())) next.email = "Please enter a valid email address, e.g. name@employee.stpl";
    if (!password) next.password = "Please enter your password";
    setErrors(next);
    if (next.email) emailRef.current?.focus();
    else if (next.password) passwordRef.current?.focus();
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    setSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const me = await login(cleanEmail, password, remember);
      if (remember) localStorage.setItem(REMEMBERED_EMAIL, cleanEmail);
      else localStorage.removeItem(REMEMBERED_EMAIL);
      navigate(me.must_change_password ? "/change-password" : state.from ?? "/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed. Please try again.");
      setPassword("");
      passwordRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setErrors({});
    setError("");
  };

  const notice = state.notice ?? (sessionExpired ? "Your session has expired. Please sign in again." : "");

  return (
    <AuthShell title="Sign in to your account" subtitle="Use your OJI work email and password.">
      {notice && (
        <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="mb-4 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true">
            <path d="M10 2a8 8 0 100 16 8 8 0 000-16zm-1 4h2v6H9V6zm0 7h2v2H9v-2z" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="email" className="label">Work email</label>
          <input
            ref={emailRef}
            id="email"
            type="email"
            inputMode="email"
            className={`input ${errors.email ? "input-error" : ""}`}
            placeholder="name@employee.stpl"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors({ ...errors, email: undefined });
            }}
            aria-invalid={!!errors.email || undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
            required
          />
          {errors.email && (
            <p id="email-error" className="mt-1 text-xs text-red-600">{errors.email}</p>
          )}
        </div>

        <div>
          <div className="relative">
            <PasswordInput
              id="password"
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              invalid={!!errors.password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors({ ...errors, password: undefined });
              }}
              inputRef={passwordRef}
              required
            />
            <Link to="/forgot-password" state={{ email: email.trim() }} className="link absolute right-0 top-0 text-sm">
              Forgot password?
            </Link>
          </div>
          {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
        </div>

        <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 accent-brand-600"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          Keep me signed in on this device
        </label>

        <button type="submit" className="btn-primary w-full py-2.5 text-base" disabled={submitting} aria-busy={submitting}>
          {submitting && (
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
              <path d="M22 12a10 10 0 00-10-10" stroke="currentColor" strokeWidth="3" />
            </svg>
          )}
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        New joiner or locked out? Contact HR at{" "}
        <a href="mailto:hr@employee.stpl" className="link">hr@employee.stpl</a>
      </p>

      <div className="mt-6 rounded-xl border border-dashed border-brand-200 bg-brand-50/60">
        <button
          type="button"
          onClick={() => setShowDemo((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-brand-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-xl"
          aria-expanded={showDemo}
          aria-controls="demo-accounts"
        >
          Demo accounts (for reviewers)
          <span aria-hidden="true">{showDemo ? "−" : "+"}</span>
        </button>
        {showDemo && (
          <div id="demo-accounts" className="space-y-2 px-4 pb-4">
            <p className="text-xs text-slate-600">
              Click one to fill the form. Password for all: <code className="font-mono">{DEMO_PASSWORD}</code>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((a) => (
                <button
                  key={a.email}
                  type="button"
                  onClick={() => fillDemo(a.email)}
                  className="rounded-lg border border-brand-200 bg-surface px-3 py-2 text-left text-xs hover:border-brand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <span className="block font-semibold text-slate-800">{a.role}</span>
                  <span className="block truncate text-slate-500">{a.email}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
