import { useState } from 'react';
import { Building2, Calendar, Check, Copy, Smartphone } from 'lucide-react';
import { formatCurrency, formatearFechaAR } from '../../utils/formatters.js';

export default function DatosBancariosCard({
  dojoInfo,
  cuotaSeleccionada,
  equivalenciaBs,
  datosPm,
  pais,
  moneda,
}) {
  const [copiadoKey, setCopiadoKey] = useState(null);

  const copiar = async (texto, key) => {
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(String(texto));
      setCopiadoKey(key);
      setTimeout(() => setCopiadoKey(null), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  const diaLimite = dojoInfo.diaVencimientoDefault || 10;
  const fechaLimiteTexto = cuotaSeleccionada?.fechaLimiteReporte
    ? formatearFechaAR(cuotaSeleccionada.fechaLimiteReporte, { incluirHora: false })
    : cuotaSeleccionada
      ? `${String(diaLimite).padStart(2, '0')}/${String(cuotaSeleccionada.mes).padStart(2, '0')}/${cuotaSeleccionada.anio}`
      : null;

  return (
    <div className="space-y-3">
      {/* Monto exacto + fecha límite */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Monto exacto</span>
          <span className="text-lg font-black text-slate-900">
            {formatCurrency(cuotaSeleccionada?.montoEsperado, moneda, pais)}
            {pais === 'VE' && moneda === 'USD' ? ' USD' : ''}
          </span>
        </div>
        {pais === 'VE' && (cuotaSeleccionada?.montoLocalCalculado || equivalenciaBs) && (
          <div className="mt-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="text-emerald-800">
              {cuotaSeleccionada?.tasaAplicada?.valor
                ? `${cuotaSeleccionada.tasaAplicada.nombre} (Bs. ${Number(
                    cuotaSeleccionada.tasaAplicada.valor
                  ).toLocaleString('es-VE', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 4,
                  })})`
                : equivalenciaBs?.etiquetaTasa}
            </span>
            <strong className="font-extrabold text-emerald-900">
              ≈{' '}
              {formatCurrency(
                cuotaSeleccionada?.montoLocalCalculado ?? equivalenciaBs?.montoVes,
                'VES',
                'VE'
              )}
            </strong>
          </div>
        )}
        {fechaLimiteTexto && (
          <div className="mt-2 pt-2 border-t border-emerald-200/70 flex items-center gap-1.5 text-[11px] text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span>
              Fecha límite: <strong className="text-slate-900">{fechaLimiteTexto}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Tarjeta oscura de datos bancarios con botones grandes de Copiar */}
      {pais === 'VE' ? (
        <div className="rounded-2xl bg-slate-900 p-4 text-white space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <Smartphone className="h-4 w-4 shrink-0" />
              Datos de Pago Móvil
            </span>
            <button
              type="button"
              onClick={() =>
                copiar(
                  `${datosPm?.banco || dojoInfo.bancoPrincipal} | Tel: ${datosPm?.telefono || ''} | CI/RIF: ${datosPm?.cedulaRif || ''}`,
                  've-todo'
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                copiadoKey === 've-todo'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-white text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {copiadoKey === 've-todo' ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  ¡Copiado!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar todo
                </>
              )}
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3 py-2.5">
              <span className="text-slate-400 shrink-0">Banco</span>
              <span className="font-bold text-white text-right truncate">
                {datosPm?.banco || dojoInfo.bancoPrincipal}
              </span>
            </div>

            {datosPm?.telefono && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">Teléfono</p>
                  <p className="font-mono text-sm font-bold text-emerald-400 truncate">
                    {datosPm.telefono}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copiar(datosPm.telefono, 've-tel')}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    copiadoKey === 've-tel'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-white hover:bg-slate-700'
                  }`}
                >
                  {copiadoKey === 've-tel' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiadoKey === 've-tel' ? '¡Copiado!' : 'Copiar'}
                </button>
              </div>
            )}

            {datosPm?.cedulaRif && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">Cédula / RIF</p>
                  <p className="font-mono text-sm font-bold text-white truncate">
                    {datosPm.cedulaRif}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copiar(datosPm.cedulaRif, 've-ci')}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    copiadoKey === 've-ci'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-white hover:bg-slate-700'
                  }`}
                >
                  {copiadoKey === 've-ci' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiadoKey === 've-ci' ? '¡Copiado!' : 'Copiar'}
                </button>
              </div>
            )}

            {datosPm?.zelleEmail && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">Zelle</p>
                  <p className="font-mono text-xs font-bold text-emerald-300 truncate">
                    {datosPm.zelleEmail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copiar(datosPm.zelleEmail, 've-zelle')}
                  className="shrink-0 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700"
                >
                  {copiadoKey === 've-zelle' ? '¡Copiado!' : 'Copiar'}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-900 p-4 text-white space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
            <Building2 className="h-4 w-4 shrink-0" />
            <span>{dojoInfo.bancoPrincipal}</span>
          </div>

          {dojoInfo.aliasCbu && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-[10px] text-slate-400">Alias</p>
                <p className="font-mono text-sm font-extrabold text-emerald-400 break-all">
                  {dojoInfo.aliasCbu}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copiar(dojoInfo.aliasCbu, 'ar-alias')}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
                  copiadoKey === 'ar-alias'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {copiadoKey === 'ar-alias' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiadoKey === 'ar-alias' ? '¡Copiado!' : 'Copiar'}
              </button>
            </div>
          )}

          {dojoInfo.cbuCvu && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3 py-2">
              <div className="min-w-0">
                <p className="text-[10px] text-slate-400">CBU / CVU</p>
                <p className="font-mono text-[11px] text-slate-200 break-all">{dojoInfo.cbuCvu}</p>
              </div>
              <button
                type="button"
                onClick={() => copiar(dojoInfo.cbuCvu, 'ar-cbu')}
                className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold transition ${
                  copiadoKey === 'ar-cbu'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-white hover:bg-slate-700'
                }`}
              >
                {copiadoKey === 'ar-cbu' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiadoKey === 'ar-cbu' ? '¡Copiado!' : 'Copiar'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
