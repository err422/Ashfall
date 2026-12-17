import React from 'react';

export function renderAsciiBar(ratio: number, width = 14, fillChar = '█', emptyChar = '░'): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  const filled = Math.round(clamped * width);
  return fillChar.repeat(filled) + emptyChar.repeat(Math.max(0, width - filled));
}

interface AsciiBoxProps {
  title?: string;
  subtitle?: string;
  accent?: 'crimson' | 'cyan' | 'amber' | 'bone' | 'violet';
  className?: string;
  children: React.ReactNode;
}

const ACCENT_BORDER: Record<NonNullable<AsciiBoxProps['accent']>, string> = {
  crimson: 'border-[#E5394F]',
  cyan: 'border-[#38D9E8]',
  amber: 'border-[#F5A623]',
  violet: 'border-[#A778FF]',
  bone: 'border-[#4A516B]',
};

const ACCENT_TEXT: Record<NonNullable<AsciiBoxProps['accent']>, string> = {
  crimson: 'text-[#FF5C72] phosphor-crimson',
  cyan: 'text-[#38D9E8] phosphor-cyan',
  amber: 'text-[#F5A623] phosphor-amber',
  violet: 'text-[#A778FF]',
  bone: 'text-[#E6E2D6] phosphor-bone',
};

export function AsciiBox({
  title,
  subtitle,
  accent = 'bone',
  className = '',
  children,
}: AsciiBoxProps) {
  return (
    <div
      className={`relative bg-[#0D0E15]/95 border ${ACCENT_BORDER[accent]} text-[#E6E2D6] ${className}`}
    >
      {/* Crisp ASCII corner ticks */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-[10px] -left-[5px] text-xs leading-none text-[#8C92A4] bg-[#07070A] px-0.5"
      >
        ╔
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-[10px] -right-[5px] text-xs leading-none text-[#8C92A4] bg-[#07070A] px-0.5"
      >
        ╗
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-[9px] -left-[5px] text-xs leading-none text-[#8C92A4] bg-[#07070A] px-0.5"
      >
        ╚
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-[9px] -right-[5px] text-xs leading-none text-[#8C92A4] bg-[#07070A] px-0.5"
      >
        ╝
      </span>

      {title && (
        <div className="flex items-center justify-between gap-4 border-b border-[#2B3044] px-4 py-2.5 bg-[#12141E]">
          <div className="flex items-center gap-2 min-w-0">
            <span aria-hidden="true" className="text-[#555B70]">
              ╠═
            </span>
            <h2 className={`text-sm font-bold tracking-wider truncate ${ACCENT_TEXT[accent]}`}>
              {title}
            </h2>
            <span aria-hidden="true" className="text-[#555B70]">
              ═╣
            </span>
          </div>
          {subtitle && (
            <span className="text-xs text-[#8C92A4] whitespace-nowrap shrink-0">{subtitle}</span>
          )}
        </div>
      )}

      <div className="p-4">{children}</div>
    </div>
  );
}

interface AsciiButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  shortcut?: string;
}

export function AsciiButton({
  variant = 'secondary',
  size = 'md',
  shortcut,
  className = '',
  disabled,
  children,
  ...rest
}: AsciiButtonProps) {
  const variantClasses = {
    primary:
      'bg-[#E5394F] text-[#07070A] border-[#FF5C72] font-bold hover:bg-[#FF5C72] active:translate-y-[1px]',
    secondary:
      'bg-[#131520] text-[#E6E2D6] border-[#4A516B] hover:border-[#38D9E8] hover:text-[#38D9E8] hover:bg-[#191D2C]',
    danger:
      'bg-[#1D0F14] text-[#FF5C72] border-[#E5394F] hover:bg-[#E5394F] hover:text-[#07070A]',
    ghost:
      'bg-transparent text-[#8C92A4] border-transparent hover:text-[#E6E2D6] hover:border-[#383E54]',
  }[variant];

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  }[size];

  return (
    <button
      type="button"
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 border font-mono tracking-wider whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${variantClasses} ${sizeClasses} ${className}`}
      {...rest}
    >
      <span aria-hidden="true" className="opacity-70">
        [
      </span>
      {shortcut && <span className="opacity-75 text-[0.85em]">{shortcut}</span>}
      <span>{children}</span>
      <span aria-hidden="true" className="opacity-70">
        ]
      </span>
    </button>
  );
}
