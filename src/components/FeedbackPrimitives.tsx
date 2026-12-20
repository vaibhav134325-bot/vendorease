import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export interface ToastNotice {
  id: string;
  tone: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export function ToastBanner({
  notice,
  onDismiss,
}: {
  notice: ToastNotice | null;
  onDismiss: () => void;
}) {
  if (!notice) return null;

  const styleMap: Record<ToastNotice['tone'], string> = {
    success: 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#101B2D]',
    error: 'border-red-200 bg-red-50 text-red-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-950',
    info: 'border-slate-200 bg-white text-[#182435]',
  };

  const Icon =
    notice.tone === 'success'
      ? CheckCircle2
      : notice.tone === 'error'
      ? XCircle
      : notice.tone === 'warning'
      ? AlertTriangle
      : Info;

  const iconColor =
    notice.tone === 'success'
      ? 'text-[#0E9F8A]'
      : notice.tone === 'error'
      ? 'text-red-600'
      : notice.tone === 'warning'
      ? 'text-amber-600'
      : 'text-[#17263D]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-xs transition-all duration-150 ${styleMap[notice.tone]}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
        <span className="leading-snug">{notice.message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#738094] hover:bg-black/5 hover:text-[#182435]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E3E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                tone === 'danger'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-[#0E9F8A]/30 bg-[#DDF5EF] text-[#0E9F8A]'
              }`}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="confirm-dialog-title"
                className="font-display text-base font-bold text-[#182435]"
              >
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#738094]">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#738094] hover:bg-[#F5F7FA] hover:text-[#182435]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-[#F0F3F7] pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[42px] rounded-lg border border-[#E3E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA] disabled:opacity-50 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[42px] rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors ${
              tone === 'danger'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#0E9F8A] hover:bg-[#0A8270]'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DashboardLoadingSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-3.5 w-36 rounded bg-slate-200" />
          <div className="h-7 w-72 rounded bg-slate-200" />
        </div>
        <div className="h-10 w-44 rounded-lg bg-slate-200" />
      </div>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[1, 2, 3, 4].map((k) => (
          <div
            key={k}
            className="h-28 rounded-xl border border-[#E3E8F0] bg-white p-5 space-y-3"
          >
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="h-7 w-28 rounded bg-slate-200" />
            <div className="h-3 w-36 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="h-64 rounded-xl border border-[#E3E8F0] bg-white" />
        <div className="h-64 rounded-xl border border-[#E3E8F0] bg-white" />
      </div>
    </div>
  );
}
