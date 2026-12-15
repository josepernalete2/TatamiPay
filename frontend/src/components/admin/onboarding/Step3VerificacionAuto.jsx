import { useState } from 'react';
import { Check, Copy, Eye, EyeOff, Mail, ShieldCheck } from 'lucide-react';
import { useToast } from '../../../context/ToastContext.jsx';

export default function Step3VerificacionAuto({
  form,
  slugDojo,
  correoReceptorTatamiPay,
  correoYaConectado,
  onChange,
}) {
  const { showToast } = useToast();
  const [copiado, setCopiado] = useState(false);
  const [mostrarClave, setMostrarClave] = useState(false);
  const [usarConexionDirecta, setUsarConexionDirecta] = useState(Boolean(correoYaConectado));

  const correoDestino = correoReceptorTatamiPay || `pagos+${slugDojo}@tatamipay.app`;

  const copiarCorreo = async () => {
    try {
      await navigator.clipboard.writeText(correoDestino);
      setCopiado(true);
      showToast({
        type: 'success',
        title: 'Correo copiado',
        message: 'Pegalo en la configuración de reenvío de tu correo.',
      });
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      showToast({ type: 'error', title: 'No se pudo copiar el correo' });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Verificación automática de pagos</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Para que TatamiPay confirme los pagos solo, necesita recibir los avisos que te manda tu
          banco cuando entra dinero.
        </p>
      </div>

      {/* Campo del correo donde le llegan los avisos del banco */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Correo donde te llegan los avisos de tu banco *
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="email"
            value={form.emailReceptor}
            onChange={(e) => onChange('emailReceptor', e.target.value)}
            placeholder="tudojo@gmail.com"
            className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Tarjeta de 3 pasos simples para activar el reenvío automático */}
      <div className="rounded-2xl bg-slate-900 text-slate-100 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Correo receptor de tu dojo en TatamiPay
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-white break-all">{correoDestino}</p>
          </div>
          <button
            type="button"
            onClick={copiarCorreo}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition"
          >
            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiado ? '¡Copiado!' : 'Copiar correo'}
          </button>
        </div>

        <p className="text-xs font-bold text-white">
          Activá el reenvío automático en 3 pasos simples (solo se hace una vez):
        </p>

        <ol className="space-y-3 text-xs text-slate-300">
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 font-extrabold text-[11px]">
              1
            </span>
            <span>
              Abrí tu correo (Gmail o Outlook) y entrá a{' '}
              <strong className="text-white">Configuración → Reenvío y filtros</strong>.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 font-extrabold text-[11px]">
              2
            </span>
            <span>
              Creá un filtro con el correo de tu banco (por ejemplo, avisos de transferencias o Pago
              Móvil) y elegí <strong className="text-white">Reenviar automáticamente</strong> al
              correo que copiaste arriba.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 font-extrabold text-[11px]">
              3
            </span>
            <span>
              ¡Listo! Cada vez que un alumno pague, el aviso llega solo y TatamiPay marca la cuota
              como <strong className="text-emerald-300">Confirmada</strong>.
            </span>
          </li>
        </ol>
      </div>

      {/* Opción alternativa: conexión directa con clave de aplicación (sin palabras técnicas) */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <div>
            <p className="text-xs font-bold text-slate-800">
              Conexión directa con tu Gmail / Outlook (opcional)
            </p>
            <p className="text-[11px] text-slate-500">
              Si preferís no crear filtros de reenvío, podés cargar una contraseña de aplicación de
              16 letras de tu correo.
            </p>
          </div>
          <input
            type="checkbox"
            checked={usarConexionDirecta}
            onChange={(e) => setUsarConexionDirecta(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
        </label>

        {usarConexionDirecta && (
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Proveedor de tu correo
              </label>
              <div className="flex gap-2">
                {[
                  { label: 'Gmail', valor: 'imap.gmail.com' },
                  { label: 'Outlook / Hotmail', valor: 'outlook.office365.com' },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onChange('servidorCorreo', opt.valor)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      form.servidorCorreo === opt.valor
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contraseña de aplicación (16 letras)
              </label>
              <div className="relative">
                <input
                  type={mostrarClave ? 'text' : 'password'}
                  value={form.claveAplicacionCorreo}
                  onChange={(e) => onChange('claveAplicacionCorreo', e.target.value)}
                  placeholder={
                    correoYaConectado
                      ? '•••••••••••• (ya guardada — dejá vacío para mantenerla)'
                      : 'xxxx xxxx xxxx xxxx'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 py-2 text-sm font-mono focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setMostrarClave((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {mostrarClave ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                Se guarda protegida. Nunca ingreses tu contraseña personal de correo, solo la clave
                de aplicación.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
