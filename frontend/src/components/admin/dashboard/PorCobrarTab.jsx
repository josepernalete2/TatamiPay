import { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, Eye, MessageCircle, Search } from 'lucide-react';
import { formatCurrency } from '../../../utils/formatters.js';

export default function PorCobrarTab({
  porCobrar = [],
  dojo,
  procesandoId = null,
  onRegistrarEfectivo,
  onVerDetalle,
}) {
  const [busqueda, setBusqueda] = useState('');
  const pais = dojo?.pais === 'AR' ? 'AR' : 'VE';
  const moneda = dojo?.moneda || (pais === 'AR' ? 'ARS' : 'USD');

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return porCobrar;
    return porCobrar.filter(
      (item) =>
        item.nombreCompleto.toLowerCase().includes(q) ||
        String(item.dni || '').toLowerCase().includes(q)
    );
  }, [porCobrar, busqueda]);

  if (porCobrar.length === 0) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-10 text-center shadow-sm">
        <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
        <h3 className="mt-3 text-base font-extrabold text-slate-900">
          ¡Todos tus alumnos están al día!
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          No hay cuotas vencidas ni pendientes por cobrar en este mes.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs font-bold text-slate-600">
          {porCobrar.length} alumno{porCobrar.length !== 1 ? 's' : ''} por cobrar este mes
        </p>
        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar alumno..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {filtrados.map((item) => (
          <div
            key={item.cuotaId || item.alumnoId}
            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-slate-900 truncate">{item.nombreCompleto}</p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    item.esVencido
                      ? 'bg-rose-100 text-rose-700'
                      : item.estadoCuota === 'EN_REVISION'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.esVencido
                    ? 'Vencida'
                    : item.estadoCuota === 'EN_REVISION'
                      ? 'Verificando pago'
                      : 'Pendiente'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Cuota:{' '}
                <strong className="text-slate-800">{formatCurrency(item.monto, moneda, pais)}</strong>
                {pais === 'VE' && moneda !== 'VES' && item.montoLocalCalculado > 0 && (
                  <span className="ml-1.5 font-semibold text-emerald-700">
                    ({formatCurrency(item.montoLocalCalculado, 'VES', 'VE')} a tasa BCV)
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {item.whatsappLink ? (
                <a
                  href={item.whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition"
                >
                  <MessageCircle className="h-4 w-4" />
                  Enviar cobro por WhatsApp
                </a>
              ) : (
                <span className="text-xs text-slate-400 italic">Sin teléfono cargado</span>
              )}

              {onVerDetalle && (
                <button
                  type="button"
                  onClick={() => onVerDetalle(item)}
                  title="Ver detalle de cuota"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-600 transition"
                >
                  <Eye className="h-4 w-4" />
                </button>
              )}

              {onRegistrarEfectivo && (
                <button
                  type="button"
                  disabled={procesandoId === item.alumnoId}
                  onClick={() => onRegistrarEfectivo(item)}
                  title="Marcar cobro en efectivo"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 px-3 py-2 text-xs font-semibold text-slate-600 transition disabled:opacity-50"
                >
                  <Banknote className="h-4 w-4" />
                  <span className="hidden sm:inline">Efectivo</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
