import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Forward,
  Inbox,
  Loader2,
  Mail,
  MailCheck,
  MessageCircle,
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
  const [emailReceptor, setEmailReceptor] = useState('');
  const [telefonoWhatsapp, setTelefonoWhatsapp] = useState('');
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
      setEmailReceptor(dojo.emailReceptor || '');
      setTelefonoWhatsapp(dojo.telefonoWhatsapp || '');
    }
  }, [dojo]);

  // Estado guardado real de WhatsApp en el dojo
  const whatsappGuardadoDigitos = String(dojo?.telefonoWhatsapp || '').replace(/\D/g, '');
  const whatsappConectado = whatsappGuardadoDigitos.length >= 8;

  // Sincronización dinámica del correo mostrado en la tarjeta de conexión bancaria (sin hardcoding)
  const correoReceptorSincronizado = emailReceptor.trim() || dojo?.emailReceptor || '';

  const copiarCorreoReceptor = async () => {
    if (!correoReceptorSincronizado) return;
    try {
      await navigator.clipboard.writeText(correoReceptorSincronizado);
      setCorreoCopiado(true);
      showToast({
        type: 'success',
        title: 'Casilla de conciliación copiada',
        description: `${correoReceptorSincronizado} lista para configurar el reenvío en tu correo.`,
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
        emailReceptor: emailReceptor.trim().toLowerCase(),
        telefonoWhatsapp: telefonoWhatsapp.trim() ? telefonoWhatsapp.trim() : null,
        actualizarCuotasPendientesMesActual: actualizarCuotasPendientes,
      });

      showToast({
        type: 'success',
        title: 'Configuración actualizada',
        description: 'Los nuevos parámetros de correo, WhatsApp y cobro ya quedaron guardados.',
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
                Configurá tu cuenta receptora, correo de conciliación y WhatsApp directo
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

            {/* Campo Editable: Correo Receptor de Notificaciones Bancarias */}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Correo Receptor de Notificaciones Bancarias *
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
                <input
                  type="email"
                  required
                  value={emailReceptor}
                  onChange={(e) => setEmailReceptor(e.target.value)}
                  placeholder={`tatamipay.pagos+${slugDojo || 'dojo'}@gmail.com`}
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Es la casilla donde se reciben los avisos de transferencias acreditadas de tu banco
                o Mercado Pago para conciliar automáticamente las cuotas.
              </p>
            </div>

            {/* Campo Editable: Número de WhatsApp del Dojo + Badge de estado */}
            <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-800">
                  Número de WhatsApp del Dojo
                </label>

                {whatsappConectado ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Conectado (Recibiendo avisos)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/30">
                    <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                    <span>Sin configurar</span>
                  </span>
                )}
              </div>

              <div className="relative">
                <MessageCircle className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
                <input
                  type="text"
                  value={telefonoWhatsapp}
                  onChange={(e) => setTelefonoWhatsapp(e.target.value)}
                  placeholder="+54 9 11 1234-5678"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                Ingresá tu número real de WhatsApp. Este número se vinculará automáticamente para
                que tus alumnos te envíen avisos de pago y reciban tus recordatorios.
              </p>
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

      {/* Tarjeta Conexión Automática con tu Banco (sincronizada dinámicamente con emailReceptor) */}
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
              reenvialo automáticamente a la casilla receptora configurada para{' '}
              <strong>{nombre || dojo?.nombre}</strong>:
            </p>

            {/* Casilla receptora sincronizada en tiempo real */}
            <div className="mt-4 rounded-xl bg-slate-900 p-3.5 ring-1 ring-inset ring-slate-800">
              <p className="text-[11px] font-medium text-slate-400">
                Correo receptor configurado en tu dojo
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <code className="truncate font-mono text-xs font-bold text-emerald-400 sm:text-sm">
                  {correoReceptorSincronizado || 'Ingresá un correo receptor a la izquierda'}
                </code>
                {correoReceptorSincronizado && (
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
                )}
              </div>
            </div>

            {/* Guía visual en 3 pasos sincronizada con correoReceptorSincronizado */}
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
                    <span>Agregá tu dirección de reenvío</span>
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    En Gmail u Outlook entrá a{' '}
                    <strong>Configuración → Reenvío automático</strong> y destiná los avisos hacia{' '}
                    <code className="text-slate-200">
                      {correoReceptorSincronizado || 'tu correo receptor configurado'}
                    </code>
                    .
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
                    Filtrá remitentes de tu entidad ({bancoPrincipal || dojo?.bancoPrincipal || 'tu banco'}) con asunto{' '}
                    <em>&quot;transferencia&quot;</em> para que solo se reenvíen los avisos de cobro.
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
                    Cada acreditación que llegue a{' '}
                    <code className="text-slate-200">
                      {correoReceptorSincronizado || 'tu casilla receptora'}
                    </code>{' '}
                    marcará al día la cuota del alumno automáticamente.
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
