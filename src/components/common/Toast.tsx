import React from 'react';
import { AlertCircle, CheckCircle2, Info, XCircle } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export interface ToastComponentProps {
  message?: string;
  title?: string;
  type?: 'success' | 'error' | 'warning' | 'info';
  onClose?: () => void;
  onDismiss?: () => void;
}

export function Toast({ message, title, type = 'info', onClose, onDismiss }: ToastComponentProps) {
  const dismissHandler = onClose || onDismiss;

  const iconMap = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />,
    error: <XCircle className="w-5 h-5 text-red-600 shrink-0" />,
    warning: <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />,
    info: <Info className="w-5 h-5 text-blue-600 shrink-0" />,
  };

  const bgMap = {
    success: 'bg-emerald-50 border-emerald-200 text-emerald-950',
    error: 'bg-red-50 border-red-200 text-red-950',
    warning: 'bg-amber-50 border-amber-200 text-amber-950',
    info: 'bg-blue-50 border-blue-200 text-blue-950',
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md w-full px-4 pointer-events-none">
      <div
        className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-lg ${bgMap[type]} transition-all animate-in slide-in-from-bottom-5 duration-200`}
      >
        {iconMap[type]}
        <div className="flex-1 text-xs">
          {title && <p className="font-bold">{title}</p>}
          {message && <p className={`${title ? 'mt-0.5' : 'font-medium'} opacity-90`}>{message}</p>}
        </div>
        {dismissHandler && (
          <button
            onClick={dismissHandler}
            className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
          >
            &times;
          </button>
        )}
      </div>
    </div>
  );
}

export function ToastContainer({ toasts, onDismiss }: ToastProps) {

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md w-full px-4 pointer-events-none">
      {toasts.map((toast) => {
        const iconMap = {
          success: <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />,
          error: <XCircle className="w-5 h-5 text-red-600 shrink-0" />,
          warning: <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />,
          info: <Info className="w-5 h-5 text-blue-600 shrink-0" />,
        };

        const bgMap = {
          success: 'bg-emerald-50 border-emerald-200 text-emerald-950',
          error: 'bg-red-50 border-red-200 text-red-950',
          warning: 'bg-amber-50 border-amber-200 text-amber-950',
          info: 'bg-blue-50 border-blue-200 text-blue-950',
        };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-lg ${bgMap[toast.type]} transition-all animate-in slide-in-from-bottom-5 duration-200`}
          >
            {iconMap[toast.type]}
            <div className="flex-1 text-xs">
              <p className="font-bold">{toast.title}</p>
              {toast.message && <p className="mt-0.5 opacity-90">{toast.message}</p>}
            </div>
            <button
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-slate-600 p-0.5"
            >
              &times;
            </button>
          </div>
        );
      })}
    </div>
  );
}
