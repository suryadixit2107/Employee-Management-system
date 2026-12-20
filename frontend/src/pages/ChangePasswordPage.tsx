import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { TokenResponse } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import Alert from "../components/Alert";
import PasswordInput from "../components/PasswordInput";
import PasswordRules, { passwordValid } from "../components/PasswordRules";

export default function ChangePasswordPage() {
  const { user, applyToken } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSaved(false);
    if (!passwordValid(next)) {
      setError("Your new password does not meet all the requirements.");
      return;
    }
    if (next !== confirm) {
      setError("New passwords do not match");
      return;
    }
    if (next === current) {
      setError("New password must be different from the current one");
      return;
    }
    const wasTemporary = user?.must_change_password;
    setSaving(true);
    try {
      const data = await api<TokenResponse>("/auth/change-password", {
        method: "POST",
        body: { current_password: current, new_password: next },
      });
      applyToken(data);
      setCurrent("");
      setNext("");
      setConfirm("");
      if (wasTemporary) navigate("/");
      else setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change password");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-md">
      <h1 className="page-title">Change password</h1>
      {user?.must_change_password && (
        <Alert type="info" message="You are using a temporary password. Please set your own password to continue." />
      )}
      <Alert message={error} />
      <Alert type="success" message={saved ? "Password changed. Other devices have been signed out." : ""} />
      <form onSubmit={handleSubmit} noValidate className="card space-y-4">
        {/* hidden username helps password managers update the right entry */}
        <input type="text" name="username" autoComplete="username" value={user?.email ?? ""} readOnly hidden />
        <PasswordInput
          id="current"
          label="Current password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
        <PasswordInput
          id="new"
          label="New password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
        />
        <PasswordInput
          id="confirm"
          label="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          invalid={confirm.length > 0 && confirm !== next}
          required
        />
        <PasswordRules password={next} confirm={confirm} />
        <button type="submit" className="btn-primary" disabled={saving} aria-busy={saving}>
          {saving ? "Saving..." : "Change password"}
        </button>
      </form>
    </div>
  );
}
