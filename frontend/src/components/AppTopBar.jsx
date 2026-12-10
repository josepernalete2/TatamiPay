import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, LogOut, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AppTopBar({ slugDojoActual }) {
  const { usuario, cerrarSesion } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    cerrarSesion();
    navigate('/login', { replace: true });
  };

  const esSuperAdmin = usuario?.rol === 'SUPERADMIN';

  return (
    <div className="sticky top-0 z-40 border-b border-slate-800 bg-[#0F172A] text-white print:hidden">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            to={esSuperAdmin ? '/superadmin' : `/admin/${usuario?.dojo?.slug || 'mi-dojo'}`}
            className="flex items-center gap-2.5"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-xs font-black tracking-tight text-slate-950 shadow-sm">
              TP
            </div>
            <span className="text-sm font-bold tracking-tight text-white">TatamiPay</span>
          </Link>

          {esSuperAdmin && slugDojoActual && (
            <Link
              to="/superadmin"
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-inset ring-amber-400/30 transition hover:bg-amber-500/25"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Auditoría SuperAdmin · Volver a Red de Dojos</span>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-3">
          {slugDojoActual && (
            <a
              href={`/pagar/${slugDojoActual}`}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:inline-flex"
            >
              <span>Portal de Alumnos</span>
              <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
            </a>
          )}

          {usuario && (
            <div className="flex items-center gap-2.5 border-l border-slate-800 pl-3">
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-white">{usuario.nombre}</p>
                <p className="flex items-center justify-end gap-1 text-[11px] text-slate-400">
                  {esSuperAdmin && <Shield className="h-3 w-3 text-emerald-400" />}
                  <span>{esSuperAdmin ? 'SuperAdmin SaaS' : usuario.email}</span>
                </p>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                title="Cerrar sesión"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-rose-600 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Salir</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
