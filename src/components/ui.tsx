import type { ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/** Product logo mark: a waveform on an amber tile. Mirrors public/favicon.svg. */
export function BrandMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} role="img" aria-label="Reel & AudioStory Studio logo">
      <defs>
        <linearGradient id="brand-mark-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6BE6E" />
          <stop offset="1" stopColor="#D9822B" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#brand-mark-gradient)" />
      <g fill="#17110A">
        <rect x="6.5" y="13" width="3" height="6" rx="1.5" />
        <rect x="11.5" y="9" width="3" height="14" rx="1.5" />
        <rect x="16.5" y="6" width="3" height="20" rx="1.5" />
        <rect x="21.5" y="10" width="3" height="12" rx="1.5" />
      </g>
    </svg>
  );
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A3C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141418]';

/** A numbered step of the studio form. Renders as a <fieldset> so `disabled` cascades to every control. */
export function StepCard({
  step,
  title,
  description,
  disabled,
  children,
}: {
  step: number;
  title: string;
  description?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset
      disabled={disabled}
      className="rounded-xl border border-white/[0.08] bg-[#141418] p-5 sm:p-7 min-w-0 disabled:opacity-80"
    >
      <legend className="sr-only">{title}</legend>
      <div className="flex items-start gap-3.5 mb-5" aria-hidden="true">
        <span className="shrink-0 w-7 h-7 rounded-full bg-[#E59A3C]/15 border border-[#E59A3C]/40 text-[#E59A3C] text-xs font-semibold font-mono inline-flex items-center justify-center">
          {step}
        </span>
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[#F4F4F6] leading-7">{title}</h2>
          {description && <p className="text-sm text-[#8E8E9B] mt-0.5 leading-relaxed">{description}</p>}
        </div>
      </div>
      <div className="space-y-5">{children}</div>
    </fieldset>
  );
}

export function SelectField({
  id,
  label,
  value,
  onChange,
  hint,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <label htmlFor={id} className="text-sm font-medium text-[#D4D4DC]">
          {label}
        </label>
        {hint && <span className="text-xs font-mono text-[#7F7F8D]">{hint}</span>}
      </div>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#18181F] border border-white/[0.1] hover:border-white/[0.18] text-sm text-[#F4F4F6] appearance-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${FOCUS}`}
        >
          {children}
        </select>
        <ChevronDown
          className="w-4 h-4 text-[#8E8E9B] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

/** Large selectable card used for output format and reel tone (radio semantics). */
export function ChoiceCard({
  selected,
  onSelect,
  icon,
  title,
  description,
  traits,
  className = '',
}: {
  selected: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
  description: string;
  traits?: readonly string[];
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`relative text-left rounded-xl border p-4 transition-all disabled:cursor-not-allowed ${FOCUS} ${
        selected
          ? 'border-[#E59A3C]/70 bg-[#E59A3C]/[0.08] shadow-[0_0_0_1px_rgba(229,154,60,0.25)]'
          : 'border-white/[0.09] bg-[#101014] hover:border-white/[0.2] hover:bg-[#15151B]'
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`shrink-0 w-9 h-9 rounded-lg inline-flex items-center justify-center ${
            selected ? 'bg-[#E59A3C]/20 text-[#E59A3C]' : 'bg-white/[0.05] text-[#9A9AA8]'
          }`}
          aria-hidden="true"
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1 pr-6">
          <span className="block text-sm font-semibold text-[#F4F4F6]">{title}</span>
          <span className="block text-[13px] text-[#9A9AA8] mt-0.5 leading-snug">{description}</span>
          {traits && (
            <span className="flex flex-wrap gap-1.5 mt-2.5">
              {traits.map((t) => (
                <span
                  key={t}
                  className={`text-[11px] leading-none px-2 py-1 rounded-full border ${
                    selected
                      ? 'border-[#E59A3C]/30 text-[#F0C58A] bg-[#E59A3C]/10'
                      : 'border-white/[0.08] text-[#8E8E9B]'
                  }`}
                >
                  {t}
                </span>
              ))}
            </span>
          )}
        </div>
      </div>
      {selected && (
        <span
          className="absolute top-3.5 right-3.5 w-5 h-5 rounded-full bg-[#E59A3C] text-[#0C0C0E] inline-flex items-center justify-center"
          aria-hidden="true"
        >
          <Check className="w-3 h-3" strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

export function Toggle({
  id,
  checked,
  onChange,
  label,
  description,
  icon,
  disabled,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description: string;
  icon?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3.5 rounded-lg border border-white/[0.08] bg-[#101014] px-4 py-3 ${
        disabled ? 'opacity-55' : ''
      }`}
    >
      {icon && (
        <span className="shrink-0 text-[#E59A3C]" aria-hidden="true">
          {icon}
        </span>
      )}
      <label htmlFor={id} className={`min-w-0 flex-1 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
        <span className="block text-sm font-medium text-[#F4F4F6]">{label}</span>
        <span className="block text-xs text-[#8E8E9B] mt-0.5 leading-snug">{description}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`shrink-0 relative w-11 h-6 rounded-full transition-colors disabled:cursor-not-allowed ${FOCUS} ${
          checked ? 'bg-[#E59A3C]' : 'bg-[#2C2C36]'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : ''
          }`}
        />
      </button>
    </div>
  );
}
