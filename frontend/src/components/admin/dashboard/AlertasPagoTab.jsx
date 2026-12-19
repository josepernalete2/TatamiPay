import { AlertTriangle, CheckCircle2, Eye, Loader2, MessageCircle, ShieldAlert, XCircle } from 'lucide-react';
import { formatCurrency } from '../../../utils/formatters.js';

export default function AlertasPagoTab({
  alertas = [],
  dojo,
  rechazandoId = null,
  onRechazarYAvisar,
  onVerDetalle,
}) {
  const pais = dojo?.pais === 'AR' ? 'AR' : 'VE';
  const moneda = dojo?.moneda || (pais === 'AR' ? 'ARS' : 'USD');

  if (alertas.length === 0) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-10 text-center shadow-sm">
        <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
        <h3 className="mt-3 text-base font-extrabold text-slate-900">
          ¡Todo en orden! No hay alertas de pago
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          No hay referencias duplicadas ni comprobantes sin confirmar en este momento.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {alertas.map((item) => {
        const esDuplicado = item.estadoVerificacion === 'ALERTA_DUPLICADO';
        const esMontoDiferente = item.estadoVerificacion === 'ALERTA_MONTO_DIFERENTE';
        const pagoId = item.comprobanteId || item.cuotaId;
        const procesando = rechazandoId === pagoId;

        return (
          <div
            key={pagoId || item.alumnoId}
            className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      esDuplicado
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {esDuplicado ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    {esDuplicado
                      ? 'Referencia ya usada en otro pago'
                      : esMontoDiferente
                        ? 'Monto diferente al esperado'
                        : 'No encontrado en el banco (+30 min)'}
                  </span>
                  <h3 className="mt-2 text-base font-extrabold text-slate-900">
                    {item.nombreCompleto}
                  </h3>
                </div>

                <div className="text-right">
                  <p className="text-base font-extrabold text-slate-900">
                    {formatCurrency(item.monto, moneda, pais)}
                  </p>
                  {pais === 'VE' && moneda !== 'VES' && item.montoLocalCalculado > 0 && (
                    <p className="text-[11px] font-bold text-emerald-700">
                      ({formatCurrency(item.montoLocalCalculado, 'VES', 'VE')} a tasa BCV)
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs text-slate-600 space-y-1">
                {item.referenciaBancaria && (
                  <p>
                    <span className="font-semibold text-slate-800">Referencia reportada:</span>{' '}
                    <span className="font-mono">{item.referenciaBancaria}</span>
                  </p>
                )}
                {item.motivoRechazo && (
                  <p className="text-rose-700 font-medium">{item.motivoRechazo}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              {item.whatsappAvisoErrorUrl ? (
                <a
                  href={item.whatsappAvisoErrorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-2.5 text-xs font-bold text-white transition"
                >
                  <MessageCircle className="h-4 w-4" />
                  Avisar error por WhatsApp
                </a>
              ) : (
                <button
                  type="button"
                  disabled={procesando}
                  onClick={() => onRechazarYAvisar?.(item)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-2.5 text-xs font-bold text-white transition disabled:opacity-50"
                >
                  {procesando ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  Avisar error por WhatsApp
                </button>
              )}

              {item.whatsappChatDirectoUrl && (
                <a
                  href={item.whatsappChatDirectoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  Escribirle directo
                </a>
              )}

              {onVerDetalle && (
                <button
                  type="button"
                  onClick={() => onVerDetalle(item)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 transition"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Detalle
                </button>
              )}

              {onRechazarYAvisar && (
                <button
                  type="button"
                  disabled={procesando}
                  onClick={() => onRechazarYAvisar(item)}
                  title="Marcar este pago como rechazado para que vuelva a reportar"
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 px-3 py-2.5 text-xs font-bold text-rose-700 transition disabled:opacity-50"
                >
                  {procesando ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  Rechazar
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
