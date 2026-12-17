import { Landmark } from 'lucide-react';
import {
  REGIONAL_CONFIG,
  calcularEquivalenciaBolivares,
  getRegionalConfig,
} from '../../../utils/regionalConfig.js';
import { formatCurrency } from '../../../utils/formatters.js';

export default function Step2DatosPago({ form, onChange }) {
  const reg = getRegionalConfig(form.pais);
  const esVenezuela = form.pais === 'VE';

  const equivBs = esVenezuela
    ? calcularEquivalenciaBolivares(
        form.cuotaMensualBase,
        form.moneda,
        form.tasaBcv,
        form.tasaEuro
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
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Valor de la cuota ({form.moneda})
          </label>
          <input
            type="number"
            step="any"
            min="1"
            value={form.cuotaMensualBase}
            onChange={(e) => onChange('cuotaMensualBase', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold focus:border-emerald-500 focus:outline-none"
          />
          {equivBs && (
            <p className="mt-1 text-[11px] font-semibold text-emerald-700">
              Equivalente: {formatCurrency(equivBs.montoVes, 'VES', 'VE')}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Día límite de pago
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

      {/* Banco principal filtrado por país */}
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

      {/* Campos específicos según país */}
      {esVenezuela ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Datos de Pago Móvil (Venezuela)
          </p>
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
                Tasa BCV USD (opcional)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.tasaBcv}
                onChange={(e) => onChange('tasaBcv', e.target.value)}
                placeholder="Ej: 45.50"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tasa Euro BCV (opcional)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.tasaEuro}
                onChange={(e) => onChange('tasaEuro', e.target.value)}
                placeholder="Ej: 49.20"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Correo Zelle (opcional)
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
              CBU o CVU (22 dígitos)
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
