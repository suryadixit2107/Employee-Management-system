// Live checklist of the password rules (the API checks the same rules).
export const passwordRules = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "At least one letter", test: (p: string) => /[A-Za-z]/.test(p) },
  { label: "At least one number", test: (p: string) => /\d/.test(p) },
];

export const passwordValid = (p: string) => passwordRules.every((r) => r.test(p));

export default function PasswordRules({ password, confirm }: { password: string; confirm?: string }) {
  const rules = [...passwordRules.map((r) => ({ label: r.label, ok: r.test(password) }))];
  if (confirm !== undefined) rules.push({ label: "Both passwords match", ok: password.length > 0 && password === confirm });
  return (
    <ul className="grid gap-1 text-xs sm:grid-cols-2" aria-label="Password requirements">
      {rules.map((r) => (
        <li key={r.label} className={`flex items-center gap-1.5 ${r.ok ? "text-green-700" : "text-slate-500"}`}>
          <span
            className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
              r.ok ? "bg-green-100" : "bg-slate-100"
            }`}
            aria-hidden="true"
          >
            {r.ok ? "✓" : "•"}
          </span>
          {r.label}
          <span className="sr-only">{r.ok ? "(done)" : "(not yet)"}</span>
        </li>
      ))}
    </ul>
  );
}
