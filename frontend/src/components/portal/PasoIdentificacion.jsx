import { ArrowRight, Calendar, CheckCircle2, Loader2, Search } from 'lucide-react';
import {
  formatCurrency,
  formatearDocumento,
  formatearFechaAR,
  formatearPeriodo,
} from '../../utils/formatters.js';

export default function PasoIdentificacion({
  dniBusqueda,
  onChangeDni,
  buscando,
  onBuscar,
  alumnoEncontrado,
  cuotaSeleccionada,
  equivalenciaBs,
  dojoInfo,
  reg,
  pais,
  moneda,
  onContinuar,
  onCambiarAlumno,
}) {
  const labelDocumento = dojoInfo.identificadorFiscalLabel || reg.identificadorFiscalLabel;
  const diaLimite = dojoInfo.diaVencimientoDefault || 10;

  const fechaLimiteTexto = cuotaSeleccionada?.fechaLimiteReporte
    ? formatearFechaAR(cuotaSeleccionada.fechaLimiteReporte, { incluirHora: false })
    : cuotaSeleccionada
      ? `${String(diaLimite).padStart(2, '0')}/${String(cuotaSeleccionada.mes).padStart(2, '0')}/${cuotaSeleccionada.anio}`
      : null;

  return (
    <div className="space-y-4">
      {!alumnoEncontrado ? (
        <>
          <div>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
              Paso 1 de 2
            </span>
            <h2 className="mt-2 text-lg font-extrabold text-slate-900 leading-snug">
              {reg.textos.ingresaDocumento}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Sin contraseñas ni descargas. Solo tu número de documento.
            </p>
          </div>

          <form onSubmit={onBuscar} className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={dniBusqueda}
                onChange={(e) => onChangeDni(e.target.value)}
                placeholder={reg.placeholderDocumento}
                autoFocus
                className="w-full rounded-2xl border border-slate-300 bg-slate-50 py-3.5 pl-10 pr-4 text-base font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={buscando}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
            >
              {buscando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Buscando tu cuota...</span>
                </>
              ) : (
                <>
                  <span>Consultar mi cuota</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Alumno identificado
              </p>
              <h2 className="text-lg font-extrabold text-slate-900 truncate">
                {alumnoEncontrado.nombreCompleto}
              </h2>
              <p className="text-xs text-slate-500">
                {labelDocumento}:{' '}
                {alumnoEncontrado.dniParcial || formatearDocumento(alumnoEncontrado.dni)}
              </p>
            </div>
            <button
              type="button"
              onClick={onCambiarAlumno}
              className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
            >
              Cambiar
            </button>
          </div>

          {cuotaSeleccionada ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Cuota {formatearPeriodo(cuotaSeleccionada.mes, cuotaSeleccionada.anio)}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    cuotaSeleccionada.estado === 'VENCIDA'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {cuotaSeleccionada.estado === 'VENCIDA' ? 'Vencida' : 'Pendiente'}
                </span>
              </div>

              <div>
                <p className="text-2xl font-black text-slate-900 tracking-tight">
                  {formatCurrency(cuotaSeleccionada.montoEsperado, moneda, pais)}
                  {pais === 'VE' && moneda === 'USD' ? ' USD' : ''}
                </p>
                {pais === 'VE' && (cuotaSeleccionada.montoLocalCalculado || equivalenciaBs) && (
                  <p className="mt-0.5 text-sm font-extrabold text-emerald-700">
                    ≈{' '}
                    {formatCurrency(
                      cuotaSeleccionada.montoLocalCalculado ?? equivalenciaBs.montoVes,
                      'VES',
                      'VE'
                    )}{' '}
                    {reg.textos.aTasaBcv}
                    {(cuotaSeleccionada.tasaAplicada?.valor || equivalenciaBs?.etiquetaTasa) && (
                      <span className="block text-[11px] font-medium text-emerald-800/80">
                        {cuotaSeleccionada.tasaAplicada?.valor
                          ? `${cuotaSeleccionada.tasaAplicada.nombre}: Bs. ${Number(
                              cuotaSeleccionada.tasaAplicada.valor
                            ).toLocaleString('es-VE', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 4,
                            })}`
                          : equivalenciaBs.etiquetaTasa}
                      </span>
                    )}
                  </p>
                )}
              </div>

              {fechaLimiteTexto && (
                <div className="flex items-center gap-1.5 border-t border-emerald-200/80 pt-2.5 text-xs text-slate-600">
                  <Calendar className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span>
                    Fecha límite de reporte: <strong className="text-slate-900">{fechaLimiteTexto}</strong>
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={onContinuar}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
              >
                <span>Ver datos de pago y reportar</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-2">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
              <h3 className="text-base font-extrabold text-emerald-950">¡Estás al día!</h3>
              <p className="text-xs text-emerald-800">{reg.textos.estasAlDiaDesc}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
