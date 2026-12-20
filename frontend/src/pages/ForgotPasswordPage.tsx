import { FormEvent, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api/client";
import AuthShell from "../components/AuthShell";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ForgotResponse {
  message: string;
  reset_link: string | null;
}

export default function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState(((location.state ?? {}) as { email?: string }).email ?? "");
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<ForgotResponse | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const clean = email.trim().toLowerCase();
    if (!clean) return setFieldError("Please enter your email address");
    if (!EMAIL_RE.test(clean)) return setFieldError("Please enter a valid email address, e.g. name@employee.stpl");
    setFieldError("");
    setSending(true);
    try {
      setResult(await api<ForgotResponse>("/auth/forgot-password", { method: "POST", body: { email: clean } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (result) {
    // the reset link is a full URL; open it inside the app
    const resetPath = result.reset_link ? new URL(result.reset_link).pathname + new URL(result.reset_link).search : null;
    return (
      <AuthShell title="Check your email" subtitle={`We received a reset request for ${email.trim().toLowerCase()}.`}>
        <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          {result.message} The link is valid for 30 minutes and can be used only once.
        </div>

        {resetPath && (
          <div className="mt-4 rounded-xl border border-dashed border-brand-300 bg-brand-50 p-4 text-sm">
            <p className="font-semibold text-brand-800">Demo shortcut</p>
            <p className="mt-1 text-slate-600">
              The email was delivered to the local mail inbox (Mailpit at{" "}
              <a href="/mail/" target="_blank" rel="noreferrer" className="link">/mail/</a>, on the computer running
              the app). To make the demo easier, you can also open the link right here.
            </p>
            <Link to={resetPath} className="btn-primary mt-3 w-full">
              Open reset link
            </Link>
          </div>
        )}

        <p className="mt-5 text-sm text-slate-600">
          Didn't get anything? Check spam, make sure the email is right, or{" "}
          <button type="button" className="link" onClick={() => setResult(null)}>
            try again
          </button>
          . Still stuck? Ask HR to reset your password.
        </p>
        <p className="mt-6 text-center text-sm">
          <Link to="/login" className="link">&larr; Back to sign in</Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your work email and we'll send you a link to set a new one.">
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="email" className="label">Work email</label>
          <input
            id="email"
            type="email"
            inputMode="email"
            className={`input ${fieldError ? "input-error" : ""}`}
            placeholder="name@employee.stpl"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldError("");
            }}
            aria-invalid={!!fieldError || undefined}
            aria-describedby={fieldError ? "email-error" : undefined}
            required
          />
          {fieldError && <p id="email-error" className="mt-1 text-xs text-red-600">{fieldError}</p>}
        </div>
        <button type="submit" className="btn-primary w-full py-2.5 text-base" disabled={sending} aria-busy={sending}>
          {sending ? "Sending..." : "Send reset link"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="link">&larr; Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
