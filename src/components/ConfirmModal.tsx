import React from 'react';
import { AlertTriangle, Cloud, X } from 'lucide-react';

export interface ConfirmRequest {
  title: string;
  description: string;
  detailLine?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface ConfirmModalProps {
  request: ConfirmRequest | null;
  busy?: boolean;
  onCancel: () => void;
  onExecute: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  request,
  busy = false,
  onCancel,
  onExecute,
}) => {
  if (!request) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cloud-confirm-title"
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white text-slate-900 p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                request.destructive
                  ? 'bg-rose-100 text-rose-600'
                  : 'bg-amber-100 text-amber-700'
              }`}
            >
              {request.destructive ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <Cloud className="w-5 h-5" />
              )}
            </div>
            <h3 id="cloud-confirm-title" className="font-display text-lg font-bold">
              {request.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Cancel"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          {request.description}
        </p>

        {request.detailLine && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-mono-tabular text-slate-700 break-all">
            {request.detailLine}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onExecute}
            disabled={busy}
            className={`min-h-[44px] px-4 rounded-xl text-white text-sm font-semibold cursor-pointer disabled:opacity-60 ${
              request.destructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#17253B] hover:opacity-95'
            }`}
          >
            {busy ? 'Working...' : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
