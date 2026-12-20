import { InputHTMLAttributes, KeyboardEvent, Ref, useState } from "react";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  label: string;
  hint?: string;
  invalid?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}

// Password field with a show / hide button and a Caps Lock warning.
export default function PasswordInput({ id, label, hint, invalid, inputRef, className = "", onKeyUp, onBlur, ...rest }: Props) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const checkCaps = (e: KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState?.("CapsLock") ?? false);
    onKeyUp?.(e);
  };

  const describedBy = [hint && `${id}-hint`, capsLock && `${id}-caps`].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type={visible ? "text" : "password"}
          className={`input pr-16 ${invalid ? "input-error" : ""} ${className}`}
          onKeyUp={checkCaps}
          onKeyDown={checkCaps}
          onBlur={(e) => {
            setCapsLock(false);
            onBlur?.(e);
          }}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          spellCheck={false}
          autoCapitalize="none"
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex items-center gap-1 rounded-r-lg px-3 text-xs font-semibold text-slate-500 hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={id}
        >
          {visible ? (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 8.5 4.2 9.5 7-.4 1.1-1.2 2.5-2.4 3.7M6.1 6.1C4.3 7.4 3.1 9.3 2.5 12c1 2.8 4.5 7 9.5 7 1.6 0 3-.4 4.3-1.1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M2.5 12C3.5 9.2 7 5 12 5s8.5 4.2 9.5 7c-1 2.8-4.5 7-9.5 7s-8.5-4.2-9.5-7z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
          <span>{visible ? "Hide" : "Show"}</span>
        </button>
      </div>
      {capsLock && (
        <p id={`${id}-caps`} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-amber-700" role="status">
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
            <path d="M10 2 2 10h4v4h8v-4h4L10 2zm-4 14h8v2H6v-2z" />
          </svg>
          Caps Lock is on
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}
