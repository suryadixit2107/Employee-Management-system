import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import AuthShell from "../components/AuthShell";
import PasswordInput from "../components/PasswordInput";
import PasswordRules, { passwordValid } from "../components/PasswordRules";

type LinkState = "checking" | "valid" | "invalid";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();

  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // check the link before asking for a new password
  useEffect(() => {
    if (!token) {
      setLinkError("This reset link is incomplete. Please use the full link, or request a new one.");
      setLinkState("invalid");
      return;
    }
    api<{ email: string }>(`/auth/reset-password/validate?token=${encodeURIComponent(token)}`)
      .then((r) => {
        setMaskedEmail(r.email);
        setLinkState("valid");
      })
      .catch((err) => {
        setLinkError(err instanceof Error ? err.message : "This reset link is invalid or has expired.");
        setLinkState("invalid");
      });
  }, [token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!passwordValid(password)) return setError("Your new password does not meet all the requirements below.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setSaving(true);
    try {
      const r = await api<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: { token, new_password: password },
      });
      navigate("/login", { replace: true, state: { notice: r.message } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset the password. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (linkState === "checking") {
    return (
      <AuthShell title="Reset your password">
        <p className="text-sm text-slate-500" role="status">Checking your reset link...</p>
      </AuthShell>
    );
  }

  if (linkState === "invalid") {
    return (
      <AuthShell title="Link expired or invalid">
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {linkError}
        </div>
        <Link to="/forgot-password" className="btn-primary mt-5 w-full py-2.5">
          Request a new link
        </Link>
        <p className="mt-6 text-center text-sm">
          <Link to="/login" className="link">&larr; Back to sign in</Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Set a new password" subtitle={`For your account ${maskedEmail}`}>
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* hidden username helps password managers save the new password for the right account */}
        <input type="text" name="username" autoComplete="username" value={maskedEmail} readOnly hidden />
        <PasswordInput
          id="new-password"
          label="New password"
          autoComplete="new-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <PasswordInput
          id="confirm-password"
          label="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          invalid={confirm.length > 0 && confirm !== password}
          required
        />
        <PasswordRules password={password} confirm={confirm} />
        <button type="submit" className="btn-primary w-full py-2.5 text-base" disabled={saving} aria-busy={saving}>
          {saving ? "Saving..." : "Reset password"}
        </button>
        <p className="text-xs text-slate-500">After the reset you will be signed out on every device.</p>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="link">&larr; Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
