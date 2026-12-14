import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Landmark,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const NAV_ITEMS = [
  {
    id: 'SOLVENCIA',
    label: 'Solvencia',
    desc: 'Quién pagó y quién debe',
    icon: CheckCircle2,
  },
  {
    id: 'ALUMNOS',
    label: 'Alumnos',
    desc: 'Lista y pagadores',
    icon: Users,
  },
  {
    id: 'BANCO',
    label: 'Banco',
    desc: 'Pagos recibidos',
    icon: Landmark,
  },
  {
    id: 'AJUSTES',
    label: 'Ajustes',
    desc: 'Cobro, correo y WhatsApp',
    icon: Settings,
  },
];

export default function DojoLayout({
  dojo,
  slugDojo,
  seccionActiva,
  onCambiarSeccion,
  buzonActivo = false,
  badgeInsolventes = 0,
  badgeBancoSinConciliar = 0,
  onCopiarLinkPago,
  children,
}) {
  const { usuario, cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const [copiado, setCopiado] = useState(false);

  const esSuperAdmin = usuario?.rol === 'SUPERADMIN';
  const bandera = dojo?.pais === 'AR' ? '🇦🇷' : '🇻🇪';

  const handleCopiarLink = async () => {
    if (onCopiarLinkPago) {
      await onCopiarLinkPago();
    } else {
      const url = `${window.location.origin}/pagar/${slugDojo}`;
      await navigator.clipboard.writeText(url);
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  const handleLogout = () => {
    cerrarSesion();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800 print:hidden">
        {/* Marca + Nombre del Dojo */}
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 font-black text-base shadow-sm">
              🥋
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-white truncate">
                  {dojo?.nombre || 'Mi Dojo'}
                </span>
                <span className="text-xs" title={dojo?.pais === 'AR' ? 'Argentina' : 'Venezuela'}>
                  {bandera}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                TatamiPay · {dojo?.moneda || 'USD'}
              </p>
            </div>
          </div>

          {/* Estado vivo del correo bancario */}
          <button
            type="button"
            onClick={() => onCambiarSeccion('AJUSTES')}
            className={`mt-4 w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
              buzonActivo
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-amber-500/15 text-amber-200 border border-amber-500/30 hover:bg-amber-500/20'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                buzonActivo ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="truncate">
              {buzonActivo ? 'Banco conectado (auto)' : 'Conectar correo bancario'}
            </span>
          </button>
        </div>

        {/* Navegación principal: solo 4 opciones */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const activo = seccionActiva === item.id;
            const badge =
              item.id === 'SOLVENCIA' && badgeInsolventes > 0
                ? { valor: badgeInsolventes, estilo: 'bg-rose-500 text-white' }
                : item.id === 'BANCO' && badgeBancoSinConciliar > 0
                  ? { valor: badgeBancoSinConciliar, estilo: 'bg-amber-500 text-slate-950' }
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onCambiarSeccion(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  activo
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-tight">{item.label}</p>
                  <p
                    className={`text-[11px] truncate ${
                      activo ? 'text-emerald-100' : 'text-slate-400'
                    }`}
                  >
                    {item.desc}
                  </p>
                </div>
                {badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${badge.estilo}`}
                  >
                    {badge.valor}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Acceso rápido al Portal del Alumno */}
        <div className="px-4 py-3 border-t border-slate-800 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Link para tus alumnos
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopiarLink}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-white transition"
            >
              {copiado ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ¡Copiado!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-emerald-400" />
                  Copiar link
                </>
              )}
            </button>
            <Link
              to={`/pagar/${slugDojo}`}
              target="_blank"
              rel="noreferrer"
              title="Abrir Portal del Alumno"
              className="inline-flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 p-2 text-slate-300 hover:text-white transition"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Footer de usuario / SuperAdmin */}
        <div className="px-4 py-3 border-t border-slate-800 space-y-2">
          {esSuperAdmin && (
            <Link
              to="/superadmin"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a SuperAdmin
            </Link>
          )}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {usuario?.nombre || 'Administrador'}
              </p>
              <p className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                {esSuperAdmin ? (
                  <>
                    <ShieldCheck className="h-3 w-3 text-emerald-400 shrink-0" />
                    SuperAdmin
                  </>
                ) : (
                  <>
                    <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                    Dueño del Dojo
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-rose-400 transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Header Móvil */}
      <header className="lg:hidden sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 print:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-slate-950 font-black text-sm">
              🥋
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">
                {dojo?.nombre || 'Mi Dojo'} {bandera}
              </p>
              <p className="text-[11px] text-slate-400">
                {buzonActivo ? '🟢 Banco automático activo' : '🟡 Correo sin conectar'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopiarLink}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-emerald-300"
            >
              {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              Link
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-slate-800 p-1.5 text-slate-300"
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navegación móvil de 4 pestañas */}
        <div className="grid grid-cols-4 border-t border-slate-800 bg-slate-950/60">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const activo = seccionActiva === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onCambiarSeccion(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition ${
                  activo
                    ? 'text-emerald-400 border-b-2 border-emerald-400'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Contenido Principal */}
      <main className="flex-1 lg:pl-64 min-w-0">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">{children}</div>
      </main>
    </div>
  );
}
