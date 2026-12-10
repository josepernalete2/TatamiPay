import { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Forward,
  Inbox,
  Loader2,
  MailCheck,
  Save,
  Settings,
  Sparkles,
} from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

export default function ConfiguracionDojoTab({ dojo, slugDojo, onConfigActualizada }) {
  const { showToast } = useToast();

  const [nombre, setNombre] = useState('');
  const [cuotaMensualBase, setCuotaMensualBase] = useState('');
  const [diaVencimientoDefault, setDiaVencimientoDefault] = useState('10');
  const [aliasCbu, setAliasCbu] = useState('');
  const [cbuCvu, setCbuCvu] = useState('');
  const [bancoPrincipal, setBancoPrincipal] = useState('');
  const [actualizarCuotasPendientes, setActualizarCuotasPendientes] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [correoCopiado, setCorreoCopiado] = useState(false);

  useEffect(() => {
    if (dojo) {
      setNombre(dojo.nombre || '');
      setCuotaMensualBase(String(dojo.cuotaMensualBase ?? '35000'));
      setDiaVencimientoDefault(String(dojo.diaVencimientoDefault ?? '10'));
      setAliasCbu(dojo.aliasCbu || '');
      setCbuCvu(dojo.cbuCvu || '');
      setBancoPrincipal(dojo.bancoPrincipal || '');
    }
  }, [dojo]);

  const correoReceptorAsignado =
    dojo?.emailReceptor || `pagos+${slugDojo || 'tauro'}@tatamipay.app`;

  const copiarCorreoReceptor = async () => {
    try {
      await navigator.clipboard.writeText(correoReceptorAsignado);
      setCorreoCopiado(true);
      showToast({
        type: 'success',
        title: 'Casilla de conciliación copiada',
        description: `${correoReceptorAsignado} lista para configurar el reenvío en tu correo.`,
        duration: 3500,
      });
      setTimeout(() => setCorreoCopiado(false), 2500);
    } catch {
      // Fallback silencioso
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGuardando(true);

    try {
      await api.actualizarConfiguracionDojo(slugDojo, {
        nombre: nombre.trim(),
        cuotaMensualBase: Number(cuotaMensualBase),
        diaVencimientoDefault: Number.parseInt(diaVencimientoDefault, 10),
        aliasCbu: aliasCbu.trim().toUpperCase(),
        cbuCvu: cbuCvu.trim(),
        bancoPrincipal: bancoPrincipal.trim(),
        actualizarCuotasPendientesMesActual: actualizarCuotasPendientes,
      });

      showToast({
        type: 'success',
        title: 'Configuración actualizada',
        description: 'Los nuevos parámetros de tu dojo ya impactaron en el panel y portal de pago.',
      });

      setActualizarCuotasPendientes(false);
      if (onConfigActualizada) {
        await onConfigActualizada();
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo guardar la configuración',
        description: err.message,
      });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Formulario de Parámetros del Dojo */}
      <div className="lg:col-span-7">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Parámetros Comerciales y Bancarios del Dojo
              </h2>
              <p className="text-xs text-slate-500">
                Estos datos se muestran automáticamente en el portal público de tus alumnos
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nombre de la Academia / Dojo *
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Valor Cuota Mensual Base (ARS) *
              </label>
              <input
                type="number"
                min={1}
                step="100"
                required
                value={cuotaMensualBase}
                onChange={(e) => setCuotaMensualBase(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Día de vencimiento por defecto (1 al 28) *
              </label>
              <input
                type="number"
                min={1}
                max={28}
                required
                value={diaVencimientoDefault}
                onChange={(e) => setDiaVencimientoDefault(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Alias CBU / CVU *
              </label>
              <input
                type="text"
                required
                value={aliasCbu}
                onChange={(e) => setAliasCbu(e.target.value.toUpperCase())}
                placeholder="EJ: MI.DOJO.MP"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm font-semibold uppercase text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Banco o Billetera Principal *
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={bancoPrincipal}
                  onChange={(e) => setBancoPrincipal(e.target.value)}
                  placeholder="Ej: Mercado Pago / Banco Galicia"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                CBU / CVU (22 dígitos)
              </label>
              <input
                type="text"
                value={cbuCvu}
                onChange={(e) => setCbuCvu(e.target.value)}
                placeholder="00000031000..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <input
                  type="checkbox"
                  checked={actualizarCuotasPendientes}
                  onChange={(e) => setActualizarCuotasPendientes(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs leading-relaxed text-slate-700">
                  <strong>Actualizar también las cuotas impagas del mes actual</strong> (aplica el
                  nuevo valor de cuota base a los alumnos que aún figuren como Pendientes o
                  Vencidos este mes).
                </span>
              </label>
            </div>
          </div>

          <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {guardando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Guardar Configuración</span>
            </button>
          </div>
        </form>
      </div>

      {/* Tarjeta Conexión Automática con tu Banco */}
      <div className="lg:col-span-5">
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0F172A] text-white shadow-lg">
          <div className="p-6">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-400 ring-1 ring-inset ring-emerald-500/30">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Automatización Bancaria 24/7</span>
            </div>

            <h3 className="mt-3 text-lg font-extrabold text-white">
              Conexión Automática con tu Banco
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Cada vez que tu banco o Mercado Pago te envíe un correo de transferencia recibida,
              reenvialo automáticamente a tu casilla exclusiva de TatamiPay:
            </p>

            {/* Casilla receptora asignada */}
            <div className="mt-4 rounded-xl bg-slate-900 p-3.5 ring-1 ring-inset ring-slate-800">
              <p className="text-[11px] font-medium text-slate-400">
                Correo receptor exclusivo de tu dojo
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <code className="truncate font-mono text-xs font-bold text-emerald-400 sm:text-sm">
                  {correoReceptorAsignado}
                </code>
                <button
                  type="button"
                  onClick={copiarCorreoReceptor}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    correoCopiado
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-white hover:bg-slate-700'
                  }`}
                >
                  {correoCopiado ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Guía visual en 3 pasos */}
            <div className="mt-6 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Cómo activarlo en Gmail u Outlook en 2 minutos
              </p>

              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-xs font-extrabold text-emerald-400">
                  1
                </div>
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Inbox className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Agregá la dirección de reenvío</span>
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    En Gmail entrá a <strong>Configuración → Reenvío y correo POP/IMAP</strong> y
                    pegá tu casilla <code className="text-slate-200">{correoReceptorAsignado}</code>.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-xs font-extrabold text-emerald-400">
                  2
                </div>
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Forward className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Creá un filtro solo para avisos de transferencia</span>
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    Filtrá remitentes bancarios (ej.{' '}
                    <code className="text-slate-300">mercadopago.com</code>,{' '}
                    <code className="text-slate-300">bancogalicia.com.ar</code>,{' '}
                    <code className="text-slate-300">santander.com.ar</code>) con asunto{' '}
                    <em>&quot;transferencia&quot;</em>.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-xs font-extrabold text-emerald-400">
                  3
                </div>
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <MailCheck className="h-3.5 w-3.5 text-emerald-400" />
                    <span>¡Listo! Conciliación sin intervención humana</span>
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    Cada acreditación entrará sola a TatamiPay y marcará al día la cuota del alumno
                    en segundos.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
