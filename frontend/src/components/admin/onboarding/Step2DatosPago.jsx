import { useEffect, useState } from 'react';
import { Landmark, Loader2, Sparkles } from 'lucide-react';
import api from '../../../services/api.js';
import {
  REGIONAL_CONFIG,
  calcularEquivalenciaBolivares,
  getRegionalConfig,
} from '../../../utils/regionalConfig.js';
import { formatCurrency } from '../../../utils/formatters.js';

export default function Step2DatosPago({ form, onChange }) {
  const reg = getRegionalConfig(form.pais);
  const esVenezuela = form.pais === 'VE';

  const [tasasVe, setTasasVe] = useState([]);
  const [cargandoTasa, setCargandoTasa] = useState(false);

  useEffect(() => {
    if (!esVenezuela) return;
    let cancelado = false;
    api
      .obtenerTasas('VE')
      .then((res) => {
        if (!cancelado) setTasasVe(res?.tasas || []);
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [esVenezuela]);

  const usdBcvAuto = tasasVe.find((t) => t.codigo === 'USD_BCV')?.valor ?? null;
  const eurBcvAuto = tasasVe.find((t) => t.codigo === 'EUR_BCV')?.valor ?? null;

  const handleUsarTasaBcvOficial = async () => {
    setCargandoTasa(true);
    try {
      const res = await api.obtenerTasas('VE');
      const lista = res?.tasas || [];
      setTasasVe(lista);
      const usd = lista.find((t) => t.codigo === 'USD_BCV')?.valor;
      const eur = lista.find((t) => t.codigo === 'EUR_BCV')?.valor;
      if (usd) onChange('tasaBcv', String(usd));
      if (eur) onChange('tasaEuro', String(eur));
    } catch {
      // Silencioso
    } finally {
      setCargandoTasa(false);
    }
  };

  const tasaUsdEfectiva = form.tasaBcv || usdBcvAuto;
  const tasaEurEfectiva = form.tasaEuro || eurBcvAuto;

  const equivBs = esVenezuela
    ? calcularEquivalenciaBolivares(
        form.cuotaMensualBase,
        form.moneda,
        tasaUsdEfectiva,
        tasaEurEfectiva
      )
    : null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">{reg.textos.dondeRecibesPagos}</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Estos son los datos exactos que verán tus alumnos al momento de pagar su mensualidad.
        </p>
      </div>

      {/* Cuota, moneda y día límite */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Moneda</label>
          {esVenezuela ? (
            <select
              value={form.moneda}
              onChange={(e) => onChange('moneda', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {reg.monedas.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.etiqueta}
                </option>
              ))}
            </select>
          ) : (
            <div className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700">
              ARS — Pesos Argentinos ($)
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Valor de la cuota ({esVenezuela ? form.moneda : 'ARS'})
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={form.cuotaMensualBase}
            onChange={(e) => onChange('cuotaMensualBase', e.target.value)}
            placeholder={
              esVenezuela ? (form.moneda === 'VES' ? 'Ej: 28197.60' : 'Ej: 30') : 'Ej: 35000'
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Día límite de pago <span className="font-normal text-slate-400">(Opcional)</span>
          </label>
          <input
            type="number"
            min="1"
            max="28"
            value={form.diaVencimientoDefault}
            onChange={(e) => onChange('diaVencimientoDefault', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Vista previa en vivo USD/EUR -> Bs. a tasa BCV (solo Venezuela) */}
      {esVenezuela && equivBs && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <p className="font-bold text-emerald-900">
              Equivalente actual: {formatCurrency(equivBs.montoVes, 'VES', 'VE')} a tasa BCV
            </p>
            <p className="text-[11px] text-emerald-800/80">{equivBs.etiquetaTasa}</p>
          </div>
          <button
            type="button"
            onClick={handleUsarTasaBcvOficial}
            disabled={cargandoTasa}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition disabled:opacity-60"
          >
            {cargandoTasa ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>Usar tasa BCV oficial</span>
          </button>
        </div>
      )}

      {/* Banco principal filtrado estrictamente por país */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          <span className="inline-flex items-center gap-1.5">
            <Landmark className="h-3.5 w-3.5 text-emerald-600" />
            Banco o billetera principal ({reg.nombre})
          </span>
        </label>
        <select
          value={form.bancoPrincipal}
          onChange={(e) => onChange('bancoPrincipal', e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
        >
          {reg.bancos.map((banco) => (
            <option key={banco} value={banco}>
              {banco}
            </option>
          ))}
        </select>
      </div>

      {/* Campos estrictamente separados por país */}
      {esVenezuela ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Datos de Pago Móvil y Tasas BCV (Venezuela)
            </p>
            {!equivBs && (
              <button
                type="button"
                onClick={handleUsarTasaBcvOficial}
                disabled={cargandoTasa}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50"
              >
                {cargandoTasa ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span>Usar tasa BCV oficial</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Banco Pago Móvil
              </label>
              <select
                value={form.pmBanco}
                onChange={(e) => onChange('pmBanco', e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              >
                {REGIONAL_CONFIG.VE.bancos.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Teléfono Pago Móvil *
              </label>
              <input
                type="text"
                value={form.pmTelefono}
                onChange={(e) => onChange('pmTelefono', e.target.value)}
                placeholder="0414-1234567"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cédula / RIF del titular *
              </label>
              <input
                type="text"
                value={form.pmCedulaRif}
                onChange={(e) => onChange('pmCedulaRif', e.target.value)}
                placeholder="V-18456789"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tasa BCV USD <span className="font-normal text-slate-400">(Opcional)</span>
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.tasaBcv}
                onChange={(e) => onChange('tasaBcv', e.target.value)}
                placeholder={usdBcvAuto ? `Oficial: ${usdBcvAuto}` : 'Automática BCV'}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tasa Euro BCV <span className="font-normal text-slate-400">(Opcional)</span>
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.tasaEuro}
                onChange={(e) => onChange('tasaEuro', e.target.value)}
                placeholder={eurBcvAuto ? `Oficial: ${eurBcvAuto}` : 'Automática BCV'}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Correo Zelle <span className="font-normal text-slate-400">(Opcional)</span>
              </label>
              <input
                type="email"
                value={form.pmZelleEmail}
                onChange={(e) => onChange('pmZelleEmail', e.target.value)}
                placeholder="pagos@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Alias de tu cuenta *
            </label>
            <input
              type="text"
              value={form.aliasCbu}
              onChange={(e) => onChange('aliasCbu', e.target.value)}
              placeholder="MI.DOJO.MP"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm uppercase font-semibold focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              CBU o CVU (22 dígitos){' '}
              <span className="font-normal text-slate-400">(Opcional)</span>
            </label>
            <input
              type="text"
              value={form.cbuCvu}
              onChange={(e) => onChange('cbuCvu', e.target.value)}
              placeholder="0000003100084920174625"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
