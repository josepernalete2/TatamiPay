import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Loader2,
  MessageCircle,
  Phone,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { resolverArchivoUrl } from '../../../services/api.js';
import { formatCurrency } from '../../../utils/formatters.js';

const ETIQUETAS_METODO_PAGO = {
  PAGO_MOVIL: 'Pago Móvil',
  TRANSFERENCIA: 'Transferencia',
  ZELLE: 'Zelle',
  EFECTIVO: 'Efectivo',
};

function esUrlImagen(url = '') {
  return /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(String(url));
}

export default function AlertasPagoTab({
  alertas = [],
  dojo,
  aprobandoId = null,
  rechazandoId = null,
  onAprobarPago,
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
          ¡Todo en orden! No hay pagos pendientes ni alertas
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          No hay comprobantes esperando confirmación ni referencias duplicadas en este momento.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {alertas.map((item) => {
        const esDuplicado = item.estadoVerificacion === 'ALERTA_DUPLICADO';
        const esMontoDiferente = item.estadoVerificacion === 'ALERTA_MONTO_DIFERENTE';
        const esPendienteConfirmacion = item.estadoVerificacion === 'EN_VERIFICACION';
        const pagoId = item.comprobanteId || item.cuotaId;
        const procesandoRechazo = rechazandoId === pagoId;
        const procesandoAprobacion = aprobandoId === pagoId;
        const metodoLabel = item.metodoPago
          ? ETIQUETAS_METODO_PAGO[item.metodoPago] || item.metodoPago
          : null;
        const urlArchivo = item.archivoUrl ? resolverArchivoUrl(item.archivoUrl) : null;

        return (
          <div
            key={pagoId || item.alumnoId}
            className={`rounded-2xl border bg-white p-5 shadow-sm flex flex-col justify-between gap-4 ${
              esPendienteConfirmacion ? 'border-sky-200' : 'border-rose-200'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        esDuplicado
                          ? 'bg-rose-100 text-rose-800'
                          : esPendienteConfirmacion
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {esDuplicado ? (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      ) : esPendienteConfirmacion ? (
                        <Clock className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {esDuplicado
                        ? 'Referencia ya usada en otro pago'
                        : esMontoDiferente
                          ? 'Monto diferente al esperado'
                          : esPendienteConfirmacion
                            ? 'Pendiente de confirmación'
                            : 'Sin correo bancario automático'}
                    </span>

                    {metodoLabel && (
                      <span className="inline-flex items-center rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-emerald-400">
                        {metodoLabel}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 text-base font-extrabold text-slate-900">
                    {item.nombreCompleto}
                  </h3>
                </div>

                <div className="text-right shrink-0">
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

              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs text-slate-600 space-y-1.5">
                {item.bancoOrigen && (
                  <p className="flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="font-semibold text-slate-800">Banco origen:</span>{' '}
                    <span>{item.bancoOrigen}</span>
                  </p>
                )}
                {item.referenciaBancaria && (
                  <p>
                    <span className="font-semibold text-slate-800">Referencia:</span>{' '}
                    <span className="font-mono font-bold text-slate-900">
                      {item.referenciaBancaria}
                    </span>
                  </p>
                )}
                {(item.telefonoPagador || item.documentoPagador) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
                    {item.telefonoPagador && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3 text-slate-400" />
                        <strong className="text-slate-800">Tel:</strong> {item.telefonoPagador}
                      </span>
                    )}
                    {item.documentoPagador && (
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3 w-3 text-slate-400" />
                        <strong className="text-slate-800">
                          {pais === 'VE' ? 'Cédula:' : 'DNI:'}
                        </strong>{' '}
                        {item.documentoPagador}
                      </span>
                    )}
                  </div>
                )}
                {item.motivoRechazo && (
                  <p className="text-rose-700 font-medium">{item.motivoRechazo}</p>
                )}

                {urlArchivo && (
                  <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
                    {esUrlImagen(urlArchivo) ? (
                      <a
                        href={urlArchivo}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 group"
                      >
                        <img
                          src={urlArchivo}
                          alt="Comprobante"
                          className="h-11 w-11 rounded-lg border border-slate-200 object-cover"
                        />
                        <span className="text-xs font-bold text-emerald-700 group-hover:underline inline-flex items-center gap-1">
                          Ver comprobante
                          <ExternalLink className="h-3 w-3" />
                        </span>
                      </a>
                    ) : (
                      <a
                        href={urlArchivo}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                      >
                        <span>Ver comprobante adjunto</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              {onAprobarPago && (
                <button
                  type="button"
                  disabled={procesandoAprobacion || procesandoRechazo}
                  onClick={() => onAprobarPago(item)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-sm transition disabled:opacity-50"
                >
                  {procesandoAprobacion ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Confirmar pago
                </button>
              )}

              {onRechazarYAvisar && (
                <button
                  type="button"
                  disabled={procesandoRechazo || procesandoAprobacion}
                  onClick={() => onRechazarYAvisar(item)}
                  title="Marcar este pago como rechazado y avisar al alumno por WhatsApp"
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 px-3 py-2.5 text-xs font-bold text-rose-700 transition disabled:opacity-50"
                >
                  {procesandoRechazo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  Rechazar
                </button>
              )}

              {item.whatsappChatDirectoUrl && (
                <a
                  href={item.whatsappChatDirectoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 transition"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                  WhatsApp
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
            </div>
          </div>
        );
      })}
    </div>
  );
}
