import { ReactNode } from "react";
import BrandLogo from "./BrandLogo";
import ThemeToggle from "./ThemeToggle";

const HIGHLIGHTS = [
  { title: "Onboarding", text: "Checklists and documents for every new hire" },
  { title: "Attendance", text: "One-tap check-in, monthly reports and CSV export" },
  { title: "Exits", text: "Resignations, notice period and exit checklists" },
];

// Split layout for the sign-in pages: OJI brand panel on the left, the form on the right.
export default function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-oji-cream">
      <aside className="relative hidden w-[46%] max-w-2xl overflow-hidden bg-gradient-to-br from-[#EA6020] via-[#C94001] to-oji-red p-10 text-white lg:flex lg:flex-col">
        {/* soft decorative circles */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-oji-amber/30 blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-black/10 blur-2xl" aria-hidden="true" />

        <BrandLogo tone="light" size="lg" />

        <div className="relative my-auto max-w-md py-10">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-white/80">Pranam 🙏</p>
          <h2 className="font-display text-4xl font-extrabold leading-tight">
            Welcome to the OJI family workspace.
          </h2>
          <p className="mt-4 text-base text-white/90">
            Everything our people need, in one place. Let convenience begin.
          </p>
          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20" aria-hidden="true">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor">
                    <path d="M7.7 13.3 4.4 10l-1.2 1.2 4.5 4.5 9.1-9.1-1.2-1.2z" />
                  </svg>
                </span>
                <span>
                  <span className="block font-semibold">{h.title}</span>
                  <span className="block text-sm text-white/85">{h.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/75">OJI Parivaar &middot; OJI Vyapaar &middot; One digital ecosystem</p>
      </aside>

      <main className="relative flex flex-1 flex-col">
        <ThemeToggle className="absolute right-4 top-4" />
        <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-md">
            <div className="mb-8 lg:hidden">
              <BrandLogo size="lg" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>}
            <div className="mt-7">{children}</div>
          </div>
        </div>
        <footer className="px-4 pb-6 text-center text-xs text-slate-500">
          &copy; {new Date().getFullYear()} OJI &middot; Employee Management System &middot;{" "}
          <a href="https://www.ojionline.in/" target="_blank" rel="noreferrer" className="link">
            ojionline.in
          </a>
        </footer>
      </main>
    </div>
  );
}
