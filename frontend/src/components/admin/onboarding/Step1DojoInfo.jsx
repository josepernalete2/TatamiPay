import { Building2, Link2, MessageCircle, User } from 'lucide-react';
import { REGIONAL_CONFIG, getRegionalConfig } from '../../../utils/regionalConfig.js';

export default function Step1DojoInfo({
  form,
  onChange,
  onCambiarPais,
  onCambiarNombre,
  onCambiarSlug,
}) {
  const esArgentina = form.pais === 'AR';
  const reg = getRegionalConfig(form.pais);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">{reg.textos.contanosDojo}</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Completa el nombre y enlace público de tu academia. Los demás datos son opcionales.
        </p>
      </div>

      {/* Selector visual de País */}
      <div>
        <label className="block text-xs font-bold text-slate-700 mb-2">
          ¿En qué país está tu academia? <span className="text-rose-600">*</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {['AR', 'VE'].map((code) => {
            const cfg = REGIONAL_CONFIG[code];
            const activo = form.pais === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => onCambiarPais(code)}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  activo
                    ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span className="text-3xl">{cfg.bandera}</span>
                <div>
                  <p className="text-sm font-extrabold text-slate-900">{cfg.nombre}</p>
                  <p className="text-xs text-slate-500">
                    {code === 'AR'
                      ? 'Pesos Argentinos · Alias / CBU / CVU'
                      : 'Dólares, Bolívares o Euros · Pago Móvil'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nombre del Dojo <span className="text-rose-600">*</span>
          </label>
          <div className="relative">
            <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              required
              value={form.nombre}
              onChange={(e) =>
                onCambiarNombre ? onCambiarNombre(e.target.value) : onChange('nombre', e.target.value)
              }
              placeholder="Ej: Dojo Tauro BJJ"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Enlace público (slug) <span className="text-rose-600">*</span>
          </label>
          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
            <input
              type="text"
              required
              value={form.slug || ''}
              onChange={(e) =>
                onCambiarSlug ? onCambiarSlug(e.target.value) : onChange('slug', e.target.value)
              }
              placeholder="ej: dojo-tauro"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 font-mono text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            Portal de tus alumnos:{' '}
            <span className="font-mono font-semibold text-emerald-700">
              /pagar/{form.slug || 'tu-dojo'}
            </span>
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nombre del encargado / Sensei{' '}
            <span className="font-normal text-slate-400">(Opcional)</span>
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={form.nombreEncargado}
              onChange={(e) => onChange('nombreEncargado', e.target.value)}
              placeholder="Ej: Prof. Martín Gómez"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            WhatsApp del Dojo <span className="font-normal text-slate-400">(Opcional)</span>
          </label>
          <div className="relative">
            <MessageCircle className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
            <input
              type="text"
              value={form.telefonoWhatsapp}
              onChange={(e) => onChange('telefonoWhatsapp', e.target.value)}
              placeholder={esArgentina ? '+54 9 11 1234-5678' : '+58 414 1234567'}
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {reg.textos.ayudaWhatsappDojo}
          </p>
        </div>
      </div>
    </div>
  );
}
