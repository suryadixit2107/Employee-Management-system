import OjiLogo from "./OjiLogo";

interface Props {
  /** "light" when shown on the orange brand panel: the logo sits on a white card */
  tone?: "dark" | "light";
  size?: "sm" | "lg";
  showName?: boolean;
}

// OJI logo + "Employee Management System", used in the header and on the sign-in pages.
export default function BrandLogo({ tone = "dark", size = "sm", showName = true }: Props) {
  if (size === "lg") {
    return (
      <div className="flex items-center gap-4">
        <span className={tone === "light" ? "rounded-2xl bg-surface px-4 py-3 shadow-lg shadow-black/10" : ""}>
          <OjiLogo variant="full" className="h-16 w-auto" title="OJI - Community Convenience" />
        </span>
        {showName && (
          <span className="leading-tight">
            <span className={`block font-display text-xl font-bold ${tone === "light" ? "text-white" : "text-slate-800"}`}>
              Employee Management System
            </span>
            <span className={`block text-sm font-medium ${tone === "light" ? "text-white/85" : "text-brand-600"}`}>
              People Portal
            </span>
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <OjiLogo variant="wordmark" className="h-9 w-auto" title="OJI" />
      {showName && (
        <>
          <span className="h-8 w-px bg-slate-200" aria-hidden="true" />
          <span className="leading-tight">
            <span className="block font-display text-[15px] font-bold text-slate-800">Employee Management System</span>
            <span className="block text-xs font-medium text-brand-600">People Portal</span>
          </span>
        </>
      )}
    </div>
  );
}
