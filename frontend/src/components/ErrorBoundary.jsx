import { Component } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Ocurrió un error inesperado al renderizar la vista.',
    };
  }

  componentDidCatch(error, info) {
    console.error('[TatamiPay UI ErrorBoundary]:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0F172A] p-4 text-white">
          <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-lg font-extrabold text-white">
              Actualización de interfaz detectada
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Se aplicaron cambios recientes en los módulos de TatamiPay. Recargá la pestaña para
              sincronizar la sesión.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-emerald-400"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Recargar TatamiPay</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
