import { useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileCheck2,
  Hash,
  Loader2,
  UserCheck,
  X,
} from 'lucide-react';
import { resolverArchivoUrl } from '../../services/api.js';
import {
  ESTADOS_CUOTA_UI,
  formatCurrency,
  formatearDocumento,
  formatearFechaAR,
  formatearPeriodo,
  obtenerPresetPais,
  parseMontoSeguro,
} from '../../utils/formatters.js';

export default function DetalleCuotaModal({
  alumno,
  dojo,
  onClose,
  onRegistrarPagoEfectivo,
  onAprobarPago,
  onActualizarMontoCuota,
  procesandoPago,
  aprobandoPago = false,
}) {
  const [editandoMonto, setEditandoMonto] = useState(false);
  const [nuevoMonto, setNuevoMonto] = useState('');
  const [guardandoMonto, setGuardandoMonto] = useState(false);

  const cuota = alumno?.cuotaActual;

  useEffect(() => {
    setEditandoMonto(false);
    setNuevoMonto(cuota?.montoEsperado ? String(cuota.montoEsperado) : '');
  }, [alumno?.id, cuota?.id, cuota?.montoEsperado]);

  if (!alumno) return null;

  const moneda = dojo?.moneda || 'USD';
  const pais = dojo?.pais || 'VE';
  const docLabel =
    dojo?.identificadorFiscalLabel || obtenerPresetPais(pais).documentoCorto;
  const estadoCfg = ESTADOS_CUOTA_UI[cuota?.estado] || ESTADOS_CUOTA_UI.PENDIENTE;
  const comp = cuota?.ultimoComprobante;
  const mov = cuota?.movimientoConciliado;
  const puedeEditarMonto =
    Boolean(cuota && onActualizarMontoCuota) && ['PENDIENTE', 'VENCIDA'].includes(cuota.estado);

  const handleGuardarMonto = async (e) => {
    e.preventDefault();
    const valor = parseMontoSeguro(nuevoMonto, { decimales: 2 });
    if (!valor || valor <= 0) return;
    setGuardandoMonto(true);
    try {
      await onActualizarMontoCuota(cuota.id, valor);
      setEditandoMonto(false);
    } finally {
      setGuardandoMonto(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">{alumno.nombreCompleto}</h3>
            <p className="text-xs text-slate-500">
              {docLabel}: {formatearDocumento(alumno.dni)} · {alumno.telefono}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {/* Resumen de cuota */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex-1 min-w-[160px]">
              <p className="text-xs font-medium text-slate-500">
                Cuota {cuota ? formatearPeriodo(cuota.mes, cuota.anio) : 'Mes actual'}
              </p>

              {editandoMonto ? (
                <form onSubmit={handleGuardarMonto} className="mt-1.5 flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={nuevoMonto}
                    onChange={(e) => setNuevoMonto(e.target.value)}
                    className="w-32 rounded-lg border border-emerald-500 bg-white px-2.5 py-1 text-sm font-bold text-slate-900 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={guardandoMonto}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {guardandoMonto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditandoMonto(false)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                </form>
              ) : (
                <div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <p className="text-xl font-extrabold text-slate-900">
                      {formatCurrency(cuota?.montoEsperado ?? 0, moneda, pais)}
                    </p>
                    {puedeEditarMonto && (
                      <button
                        type="button"
                        onClick={() => setEditandoMonto(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-emerald-400 hover:text-emerald-700 transition"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Editar monto</span>
                      </button>
                    )}
                  </div>
                  {pais === 'VE' && moneda !== 'VES' && cuota?.montoLocalCalculado > 0 && (
                    <p className="mt-0.5 text-xs font-bold text-emerald-700">
                      ({formatCurrency(cuota.montoLocalCalculado, 'VES', 'VE')} a tasa BCV)
                    </p>
                  )}
                </div>
              )}
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${estadoCfg.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${estadoCfg.dotClass}`} />
              {estadoCfg.label}
            </span>
          </div>

          {/* Titulares alternativos */}
          {alumno.titularesAlternativos?.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                Titulares alternativos autorizados para conciliar
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {alumno.titularesAlternativos.map((titular, idx) => (
                  <span
                    key={idx}
                    className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {titular}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Movimiento Bancario Conciliado */}
          {mov ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Acreditación Bancaria Conciliada
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Entidad / Medio</dt>
                  <dd className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
                    <Building2 className="h-3.5 w-3.5 text-emerald-700" />
                    {mov.bancoOrigen}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">N.° de Operación</dt>
                  <dd className="mt-0.5 flex items-center gap-1 font-mono font-semibold text-slate-900">
                    <Hash className="h-3.5 w-3.5 text-slate-400" />
                    {mov.numeroOperacion}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Ordenante / Pagador</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{mov.remitenteNombre}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Fecha de acreditación</dt>
                  <dd className="mt-0.5 flex items-center gap-1 font-medium text-slate-700">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {formatearFechaAR(mov.fechaAcreditacion)}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
              Aún no hay una transferencia bancaria conciliada para esta cuota.
            </div>
          )}

          {/* Comprobante subido por el alumno */}
          {comp && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <FileCheck2 className="h-4 w-4 text-slate-600" />
                    Comprobante informado por el alumno
                  </span>
                  {comp.metodoPago && (
                    <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                      {comp.metodoPago === 'PAGO_MOVIL'
                        ? 'Pago Móvil'
                        : comp.metodoPago === 'TRANSFERENCIA'
                          ? 'Transferencia'
                          : comp.metodoPago === 'ZELLE'
                            ? 'Zelle'
                            : comp.metodoPago === 'EFECTIVO'
                              ? 'Efectivo'
                              : comp.metodoPago}
                    </span>
                  )}
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    comp.estadoValidacion === 'CONCILIADO_AUTO'
                      ? 'bg-emerald-50 text-emerald-700'
                      : comp.estadoValidacion === 'DISCREPANCIA'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {comp.aprobadoManualmente
                    ? 'Confirmado manualmente'
                    : comp.estadoValidacion === 'CONCILIADO_AUTO'
                      ? 'Validado con Banco'
                      : comp.estadoValidacion === 'DISCREPANCIA'
                        ? 'Discrepancia'
                        : 'Pendiente de confirmación'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block">Monto declarado</span>
                  <strong className="text-slate-900">
                    {formatCurrency(comp.montoDetectado, moneda, pais)}
                  </strong>
                </div>
                {comp.numeroOperacionDetectado && (
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block">Referencia</span>
                    <strong className="font-mono text-slate-900">
                      #{comp.numeroOperacionDetectado}
                    </strong>
                  </div>
                )}
                {comp.bancoOrigen && (
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block">Banco origen</span>
                    <strong className="text-slate-900">{comp.bancoOrigen}</strong>
                  </div>
                )}
                {comp.telefonoPagador && (
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block">Teléfono</span>
                    <strong className="text-slate-900">{comp.telefonoPagador}</strong>
                  </div>
                )}
                {comp.documentoPagador && (
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block">
                      {pais === 'VE' ? 'Cédula' : 'DNI'}
                    </span>
                    <strong className="text-slate-900">{comp.documentoPagador}</strong>
                  </div>
                )}
              </div>

              {comp.observaciones && (
                <p className="text-[11px] text-slate-500 italic">{comp.observaciones}</p>
              )}

              {comp.archivoUrl && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  {/\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(resolverArchivoUrl(comp.archivoUrl)) && (
                    <a
                      href={resolverArchivoUrl(comp.archivoUrl)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <img
                        src={resolverArchivoUrl(comp.archivoUrl)}
                        alt="Comprobante"
                        className="h-14 w-14 rounded-lg border border-slate-200 object-cover"
                      />
                    </a>
                  )}
                  <a
                    href={resolverArchivoUrl(comp.archivoUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    <span>Ver archivo completo</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer de acciones */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-6 py-3.5">
          {cuota && cuota.estado !== 'PAGADA' ? (
            <div className="flex flex-wrap items-center gap-2">
              {comp && onAprobarPago && (
                <button
                  type="button"
                  disabled={aprobandoPago || procesandoPago}
                  onClick={() => onAprobarPago(alumno)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {aprobandoPago ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>Confirmar pago</span>
                </button>
              )}
              <button
                type="button"
                disabled={procesandoPago || aprobandoPago}
                onClick={() => onRegistrarPagoEfectivo(alumno)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                <Banknote className="h-4 w-4 text-emerald-400" />
                <span>Cobro en efectivo</span>
              </button>
            </div>
          ) : (
            <span className="text-xs font-medium text-emerald-700">
              ✓ Cuota saldada el {formatearFechaAR(cuota?.fechaPago, { incluirHora: false })}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
