import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { TokenResponse } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import Alert from "../components/Alert";

export default function ChangePasswordPage() {
  const { user, applyToken } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (next !== confirm) {
      setError("New passwords do not match");
      return;
    }
    setSaving(true);
    try {
      const data = await api<TokenResponse>("/auth/change-password", {
        method: "POST",
        body: { current_password: current, new_password: next },
      });
      applyToken(data);
      navigate("/");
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
      <form onSubmit={handleSubmit} className="card space-y-3">
        <div>
          <label htmlFor="current" className="label">Current password</label>
          <input id="current" type="password" className="input" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="new" className="label">New password</label>
          <input id="new" type="password" className="input" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
          <p className="mt-1 text-xs text-slate-500">At least 8 characters, with a letter and a number.</p>
        </div>
        <div>
          <label htmlFor="confirm" className="label">Confirm new password</label>
          <input id="confirm" type="password" className="input" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </div>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving..." : "Change password"}
        </button>
      </form>
    </div>
  );
}
