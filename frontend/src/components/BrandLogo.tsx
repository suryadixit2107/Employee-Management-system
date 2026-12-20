interface Props {
  /** "light" for dark/orange backgrounds */
  tone?: "dark" | "light";
  size?: "sm" | "lg";
  showName?: boolean;
}

// OJI mark + "Employee Management System" name, used in the header and on the sign-in pages.
export default function BrandLogo({ tone = "dark", size = "sm", showName = true }: Props) {
  const mark = size === "lg" ? "h-12 w-12 text-base rounded-2xl" : "h-9 w-9 text-xs rounded-xl";
  return (
    <div className="flex items-center gap-3">
      <span
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-brand-500 to-oji-red font-display font-extrabold tracking-wide text-white shadow-sm ${mark} ${
          tone === "light" ? "ring-2 ring-white/40" : ""
        }`}
        aria-hidden="true"
      >
        OJI
      </span>
      {showName && (
        <span className="leading-tight">
          <span
            className={`block font-display font-bold ${size === "lg" ? "text-xl" : "text-[15px]"} ${
              tone === "light" ? "text-white" : "text-slate-800"
            }`}
          >
            Employee Management System
          </span>
          <span className={`block text-xs font-medium ${tone === "light" ? "text-white/80" : "text-brand-600"}`}>
            OJI People Portal
          </span>
        </span>
      )}
      <span className="sr-only">OJI Employee Management System</span>
    </div>
  );
}
