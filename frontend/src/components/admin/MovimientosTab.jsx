import { useState } from 'react';
import {
  AlertOctagon,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FlaskConical,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';
import { resolverArchivoUrl } from '../../services/api.js';
import {
  formatCurrency,
  formatearDocumento,
  formatearFechaAR,
  obtenerPresetPais,
} from '../../utils/formatters.js';

export default function MovimientosTab({
  datosMovimientos,
  dojo,
  cargando,
  onEjecutarConciliacion,
  conciliandoManual,
  onAbrirSimulador,
}) {
  const [filtro, setFiltro] = useState('TODOS');
  const moneda = dojo?.moneda || datosMovimientos?.resumenMovimientos?.moneda || 'USD';
  const pais = dojo?.pais || 'VE';
  const docLabel = dojo?.identificadorFiscalLabel || obtenerPresetPais(pais).documentoCorto;

  const movimientos = datosMovimientos?.movimientos || [];
  const alertas = datosMovimientos?.alertasDiscrepancias || [];
  const resumen = datosMovimientos?.resumenMovimientos || {};

  const movimientosFiltrados = movimientos.filter((m) => {
    if (filtro === 'CONCILIADOS') return m.conciliado;
    if (filtro === 'SIN_CONCILIAR') return !m.conciliado;
    return true;
  });

  const alertasDiscrepanciaAlta = alertas.filter((a) => a.estadoValidacion === 'DISCREPANCIA');
  const comprobantesPendientesBanco = alertas.filter(
    (a) => a.estadoValidacion === 'PENDIENTE_BANCO'
  );

  return (
    <div className="space-y-6">
      {/* Encabezado explicativo del módulo */}
      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Entradas del Banco</h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Historial automático de las transferencias que entraron a tu cuenta bancaria y con qué
          alumno se emparejaron.
        </p>
      </div>

      {/* Alertas humanas: Diferencia en el monto o Comprobante esperando aviso del banco */}
      {(alertasDiscrepanciaAlta.length > 0 || comprobantesPendientesBanco.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {alertasDiscrepanciaAlta.map((alerta) => (
            <div
              key={alerta.comprobanteId}
              className="flex items-start gap-3.5 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-sm"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <AlertOctagon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Diferencia en el monto
                  </span>
                  <span className="text-xs text-rose-700">
                    {formatearFechaAR(alerta.fechaDetectada || alerta.createdAt)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900">
                  {alerta.alumno?.nombreCompleto}{' '}
                  <span className="font-normal text-slate-500">
                    ({docLabel} {formatearDocumento(alerta.alumno?.dni)})
                  </span>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                  Subió un comprobante por{' '}
                  <strong className="text-rose-700">
                    {formatCurrency(alerta.montoDetectado, moneda, pais)}
                  </strong>
                  , pero su cuota del mes es de{' '}
                  <strong>
                    {formatCurrency(alerta.cuota?.montoEsperado ?? 0, moneda, pais)}
                  </strong>
                  {alerta.numeroOperacionDetectado
                    ? ` · Op. #${alerta.numeroOperacionDetectado}`
                    : ''}
                  .
                </p>
                {alerta.archivoUrl && (
                  <a
                    href={resolverArchivoUrl(alerta.archivoUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
                  >
                    <span>Revisar comprobante del alumno</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ))}

          {comprobantesPendientesBanco.map((alerta) => (
            <div
              key={alerta.comprobanteId}
              className="flex items-start gap-3.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Clock className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 ring-1 ring-inset ring-amber-600/30">
                    Esperando aviso por correo de tu banco
                  </span>
                  <span className="text-xs text-amber-800">
                    {formatearFechaAR(alerta.fechaDetectada || alerta.createdAt)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900">
                  {alerta.alumno?.nombreCompleto}{' '}
                  <span className="font-normal text-slate-500">
                    ({docLabel} {formatearDocumento(alerta.alumno?.dni)})
                  </span>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                  El alumno informó un pago de{' '}
                  <strong>{formatCurrency(alerta.montoDetectado, moneda, pais)}</strong>
                  {alerta.numeroOperacionDetectado
                    ? ` (Op. #${alerta.numeroOperacionDetectado})`
                    : ''}
                  . Apenas llegue el correo de tu banco se marcará en verde automáticamente.
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Barra de filtros claros y herramientas */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              id: 'TODOS',
              label: `Todas las entradas (${resumen.totalMovimientos ?? movimientos.length})`,
            },
            {
              id: 'CONCILIADOS',
              label: `Emparejadas con alumno (${resumen.conciliados ?? 0})`,
            },
            {
              id: 'SIN_CONCILIAR',
              label: `Sin alumno identificado (${resumen.sinConciliar ?? 0})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFiltro(tab.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                filtro === tab.id
                  ? 'bg-[#0F172A] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onAbrirSimulador && (
            <button
              type="button"
              onClick={onAbrirSimulador}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800"
              title="Herramienta de prueba para simular un correo de transferencia entrante"
            >
              <FlaskConical className="h-3.5 w-3.5 text-emerald-600" />
              <span>Simular entrada bancaria (Prueba)</span>
            </button>
          )}

          <button
            type="button"
            onClick={onEjecutarConciliacion}
            disabled={conciliandoManual || cargando}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${conciliandoManual ? 'animate-spin' : ''}`} />
            <span>Buscar coincidencias ahora</span>
          </button>
        </div>
      </div>

      {/* Tabla de Entradas del Banco */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Banco / Medio</th>
                <th className="px-5 py-3.5">Quién transfirió</th>
                <th className="px-5 py-3.5">N.° Operación</th>
                <th className="px-5 py-3.5">Fecha y Hora</th>
                <th className="px-5 py-3.5 text-right">Monto Recibido</th>
                <th className="px-5 py-3.5">Resultado del Emparejamiento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movimientosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    No hay transferencias registradas para este filtro.
                  </td>
                </tr>
              ) : (
                movimientosFiltrados.map((mov) => (
                  <tr key={mov.id} className="transition hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <span className="font-semibold text-slate-900">{mov.bancoOrigen}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">{mov.remitenteNombre}</p>
                      <p className="text-xs text-slate-500">
                        {mov.remitenteCuitCuil
                          ? `${docLabel}: ${mov.remitenteCuitCuil}`
                          : 'Documento no informado por el banco'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-medium text-slate-700">
                      #{mov.numeroOperacion}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                      {formatearFechaAR(mov.fechaAcreditacion)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-bold text-slate-900">
                      {formatCurrency(mov.monto, mov.moneda || moneda, pais)}
                    </td>
                    <td className="px-5 py-4">
                      {mov.conciliado ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Emparejado automáticamente con alumno
                          </span>
                          {mov.alumnoConciliado && (
                            <p className="mt-1 text-xs font-semibold text-slate-700">
                              → {mov.alumnoConciliado.nombreCompleto} (Cuota {mov.periodoCuota})
                            </p>
                          )}
                        </div>
                      ) : (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/30">
                            <HelpCircle className="h-3.5 w-3.5" />
                            Dinero recibido sin alumno identificado
                          </span>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Si transfirió un familiar, agregá su nombre en &quot;Mis Alumnos&quot;
                          </p>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
