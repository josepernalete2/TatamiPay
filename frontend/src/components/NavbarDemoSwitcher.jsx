import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck, Smartphone } from 'lucide-react';

export default function NavbarDemoSwitcher() {
  const location = useLocation();
  const matchSlug = location.pathname.match(/^\/(?:admin|pagar)\/([^/]+)/);
  const slugDojo = matchSlug?.[1] || 'tauro';

  const esAdmin = location.pathname.startsWith('/admin');
  const esPortalAlumno = location.pathname.startsWith('/pagar');

  return (
    <div className="sticky top-0 z-40 border-b border-slate-800 bg-[#0F172A] text-white shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
        {/* Marca TatamiPay */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 font-extrabold tracking-tight text-slate-950 shadow-sm">
            TP
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-bold tracking-tight text-white">TatamiPay</span>
            <span className="hidden rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-emerald-400 ring-1 ring-inset ring-slate-700 sm:inline-block">
              Argentina · ARS
            </span>
          </div>
        </div>

        {/* Selector rápido de experiencia para la Demo */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-1 ring-1 ring-inset ring-slate-800">
          <Link
            to={`/admin/${slugDojo}`}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              esAdmin
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Vista Sensei / Admin</span>
          </Link>

          <Link
            to={`/pagar/${slugDojo}`}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              esPortalAlumno
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Portal Público Alumno</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
