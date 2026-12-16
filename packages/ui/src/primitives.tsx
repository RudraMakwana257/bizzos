'use client';

import {
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { useLocale } from './i18n.js';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly loading?: boolean;
}

const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-slate-900 text-white hover:bg-slate-800 border border-transparent',
  secondary: 'bg-white text-slate-900 border border-slate-300 hover:border-slate-400 hover:bg-slate-50',
  ghost: 'bg-transparent text-slate-700 border border-transparent hover:bg-slate-100 hover:text-slate-950',
  danger: 'bg-red-700 text-white hover:bg-red-800 border border-transparent',
};

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3 py-2 text-sm',
  md: 'min-h-[44px] px-4 py-2.5 text-sm',
  lg: 'min-h-[48px] px-5 py-3 text-base',
};

/** Accessible button with 44px minimum touch target, focus ring, and loading state. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <button
      {...rest}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-md font-medium tracking-tight',
        'transition-colors motion-reduce:transition-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900',
        'disabled:cursor-not-allowed disabled:opacity-60',
        BUTTON_VARIANT_CLASSES[variant],
        BUTTON_SIZE_CLASSES[size],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </button>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
}

/** Accessible labeled input with hint and error announcement wiring. */
export function Input({
  label,
  hint,
  error,
  id,
  required = false,
  className = '',
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-slate-900">
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-1 text-red-700">
            *
          </span>
        ) : null}
      </label>
      <input
        {...rest}
        id={inputId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={[
          'min-h-[44px] rounded-md border bg-white px-3 py-2 text-sm text-slate-900',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900',
          error ? 'border-red-700' : 'border-slate-300',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      />
      {hint ? (
        <p id={hintId} className="text-xs text-slate-600">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  readonly label: string;
  readonly options: readonly SelectOption[];
  readonly placeholder?: string;
  readonly hint?: string;
  readonly error?: string;
}

/** Accessible labeled select control with options and validation feedback. */
export function Select({
  label,
  options,
  placeholder,
  hint,
  error,
  id,
  required = false,
  className = '',
  ...rest
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const hintId = `${selectId}-hint`;
  const errorId = `${selectId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="text-sm font-medium text-slate-900">
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-1 text-red-700">
            *
          </span>
        ) : null}
      </label>
      <select
        {...rest}
        id={selectId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={[
          'min-h-[44px] rounded-md border bg-white px-3 py-2 text-sm text-slate-900',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900',
          error ? 'border-red-700' : 'border-slate-300',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      {hint ? (
        <p id={hintId} className="text-xs text-slate-600">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface DialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description?: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** Accessible modal dialog with Escape-key dismissal and ARIA labeling. */
export function Dialog({ open, title, description, onClose, children }: DialogProps) {
  const { messages } = useLocale();
  const titleId = useId();
  const descId = useId();

  if (!open) {
    return null;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      onKeyDown={handleKeyDown}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className="w-full max-w-lg rounded-lg border border-slate-300 bg-white p-6 shadow-lg"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id={titleId} className="text-lg font-semibold text-slate-900">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="text-sm text-slate-600">
                {description}
              </p>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-label={messages.shell.closeDialog}
            onClick={onClose}
          >
            ✕
          </Button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export interface TableColumn<T> {
  readonly key: string;
  readonly header: string;
  readonly renderCell: (row: T) => ReactNode;
  readonly align?: 'left' | 'right';
}

export interface TableProps<T> {
  readonly caption: string;
  readonly columns: readonly TableColumn<T>[];
  readonly rows: readonly T[];
  readonly rowKey: (row: T, index: number) => string;
  readonly emptyMessage?: string;
}

/** Semantic data table with caption, column scopes, and empty-row handling. */
export function Table<T>({
  caption,
  columns,
  rows,
  rowKey,
  emptyMessage = 'No rows available.',
}: TableProps<T>) {
  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
      <table className="min-w-full border-collapse text-left text-sm text-slate-900">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={[
                  'border-b border-slate-200 px-4 py-3',
                  col.align === 'right' ? 'text-right' : 'text-left',
                ].join(' ')}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={Math.max(columns.length, 1)} className="px-4 py-6 text-center text-slate-600">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr key={rowKey(row, idx)} className="hover:bg-slate-50">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={[
                      'px-4 py-3',
                      col.align === 'right' ? 'text-right tabular-nums' : 'text-left',
                    ].join(' ')}
                  >
                    {col.renderCell(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export type BannerVariant = 'info' | 'success' | 'warning' | 'error';

export interface BannerProps {
  readonly variant?: BannerVariant;
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly onDismiss?: () => void;
}

const BANNER_CLASSES: Record<BannerVariant, string> = {
  info: 'border-slate-300 border-l-4 border-l-slate-700 bg-white text-slate-900',
  success: 'border-slate-200 border-l-4 border-l-emerald-700 bg-emerald-50/70 text-emerald-950',
  warning: 'border-slate-200 border-l-4 border-l-amber-700 bg-amber-50/70 text-amber-950',
  error: 'border-slate-200 border-l-4 border-l-red-700 bg-red-50/70 text-red-950',
};

/** Status/alert banner with semantic ARIA live-region roles. */
export function Banner({
  variant = 'info',
  title,
  description,
  action,
  onDismiss,
}: BannerProps) {
  const { messages } = useLocale();
  const role = variant === 'error' || variant === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={[
        'flex flex-wrap items-start justify-between gap-3 rounded-lg border px-4 py-3',
        BANNER_CLASSES[variant],
      ].join(' ')}
    >
      <div className="space-y-1">
        <p className="text-sm font-semibold">{title}</p>
        {description ? <p className="text-sm">{description}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        {action}
        {onDismiss ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={messages.shell.dismissBanner}
            onClick={onDismiss}
          >
            ✕
          </Button>
        ) : null}
      </div>
    </div>
  );
}
