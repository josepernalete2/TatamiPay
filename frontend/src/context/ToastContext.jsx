import { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, description, message, type = 'success', duration = 5500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const textoDetalle = description ?? message ?? '';
      setToasts((prev) => [...prev, { id, title, description: textoDetalle, type }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      {/* Contenedor flotante superior derecho */}
      <div className="pointer-events-none fixed right-4 top-16 z-50 flex w-full max-w-md flex-col gap-2.5 sm:right-6">
        {toasts.map((t) => {
          const styles = {
            success: {
              border: 'border-emerald-500/30 bg-white',
              iconBg: 'bg-emerald-50 text-emerald-600',
              Icon: CheckCircle2,
            },
            warning: {
              border: 'border-amber-500/40 bg-white',
              iconBg: 'bg-amber-50 text-amber-600',
              Icon: AlertTriangle,
            },
            error: {
              border: 'border-rose-500/35 bg-white',
              iconBg: 'bg-rose-50 text-rose-600',
              Icon: XCircle,
            },
            info: {
              border: 'border-slate-300 bg-white',
              iconBg: 'bg-slate-100 text-slate-700',
              Icon: Info,
            },
          }[t.type] || {
            border: 'border-slate-200 bg-white',
            iconBg: 'bg-slate-100 text-slate-700',
            Icon: Info,
          };

          const IconComp = styles.Icon;

          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-xl shadow-slate-900/10 animate-slide-up ${styles.border}`}
            >
              <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${styles.iconBg}`}>
                <IconComp className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{t.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Cerrar notificación"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast debe utilizarse dentro de un ToastProvider');
  }
  return ctx;
}
