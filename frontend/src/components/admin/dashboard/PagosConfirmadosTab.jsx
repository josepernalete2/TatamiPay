import { CheckCircle2, Clock, Eye } from 'lucide-react';
import { formatCurrency, formatearFechaAR } from '../../../utils/formatters.js';

export default function PagosConfirmadosTab({ confirmados = [], dojo, onVerDetalle }) {
  const pais = dojo?.pais === 'AR' ? 'AR' : 'VE';
  const moneda = dojo?.moneda || (pais === 'AR' ? 'ARS' : 'USD');

  if (confirmados.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <Clock className="h-10 w-10 text-slate-300 mx-auto" />
        <h3 className="mt-3 text-base font-extrabold text-slate-700">
          Todavía no hay pagos confirmados este mes
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          A medida que tus alumnos paguen y se verifiquen sus transferencias, aparecerán aquí en
          verde.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100">
            <tr>
              <th className="px-4 py-3">Alumno</th>
              <th className="px-4 py-3">Monto</th>
              <th className="px-4 py-3">Banco / Medio</th>
              <th className="px-4 py-3 text-right">Verificado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {confirmados.map((item) => (
              <tr key={item.cuotaId || item.alumnoId} className="hover:bg-slate-50/70 transition">
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <div>
                      <p className="font-bold text-slate-900">{item.nombreCompleto}</p>
                      {item.referenciaBancaria && (
                        <p className="text-[11px] font-mono text-slate-400">
                          Ref: {item.referenciaBancaria}
                        </p>
                      )}
                    </div>
                  </div>
                </td>

                <td className="px-4 py-3.5">
                  <p className="font-extrabold text-emerald-700">
                    {formatCurrency(item.monto, moneda, pais)}
                  </p>
                  {pais === 'VE' && moneda !== 'VES' && item.montoLocalCalculado > 0 && (
                    <p className="text-[11px] font-semibold text-slate-500">
                      ({formatCurrency(item.montoLocalCalculado, 'VES', 'VE')} a tasa BCV)
                    </p>
                  )}
                </td>

                <td className="px-4 py-3.5 text-xs text-slate-600">
                  {item.bancoOrigen || 'Pago verificado'}
                </td>

                <td className="px-4 py-3.5 text-right text-xs text-slate-500">
                  <div className="inline-flex items-center justify-end gap-2">
                    <span>
                      {formatearFechaAR(item.verificadoEn || item.fechaPago, { incluirHora: true }) ||
                        'Confirmado'}
                    </span>
                    {onVerDetalle && (
                      <button
                        type="button"
                        onClick={() => onVerDetalle(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Ver
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
