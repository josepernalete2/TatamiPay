import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Forward,
  Inbox,
  Info,
  Loader2,
  Mail,
  MailCheck,
  MessageCircle,
  Save,
} from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

export default function ConfiguracionDojoTab({
  dojo,
  slugDojo,
  buzonActivo = false,
  onConfigActualizada,
}) {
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

  const whatsappGuardadoDigitos = String(dojo?.telefonoWhatsapp || '').replace(/\D/g, '');
  const whatsappConectado = whatsappGuardadoDigitos.length >= 8;
  const correoReceptorSincronizado = emailReceptor.trim() || dojo?.emailReceptor || '';

  const copiarCorreoReceptor = async () => {
    if (!correoReceptorSincronizado) return;
    try {
      await navigator.clipboard.writeText(correoReceptorSincronizado);
      setCorreoCopiado(true);
      showToast({
        type: 'success',
        title: 'Correo receptor copiado',
        description: `${correoReceptorSincronizado} listo para pegar en el reenvío automático de tu correo.`,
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
        title: 'Configuración y conexiones guardadas',
        description: 'Todos los datos de cobro, WhatsApp y correo bancario quedaron actualizados.',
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
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Encabezado guía de 1 oración */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Configuración y Conexiones</h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Definí el valor de tu cuota, tu Alias bancario, tu WhatsApp y la regla para que los
            avisos de tu banco entren solos.
          </p>
        </div>

        <button
          type="submit"
          disabled={guardando}
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 sm:self-auto"
        >
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>Guardar Cambios</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* PASO 1: DATOS DE COBRO DE TU DOJO                                   */}
      {/* =================================================================== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3.5 border-b border-slate-100 pb-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-sm font-extrabold text-emerald-400">
            1
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Paso 1: Datos de cobro de tu Dojo
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Tu Alias, banco y valor de cuota son los datos que verán tus alumnos cuando entren a
              tu link de pago.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nombre de tu Dojo / Academia *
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
              Cuota Mensual (en Pesos ARS) *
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
              Día del mes en que vence la cuota *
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
              Tu Alias Bancario o Mercado Pago *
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
              Banco o Billetera donde cobrás *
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

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              CBU o CVU (22 dígitos, opcional)
            </label>
            <input
              type="text"
              value={cbuCvu}
              onChange={(e) => setCbuCvu(e.target.value)}
              placeholder="00000031000..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <input
                type="checkbox"
                checked={actualizarCuotasPendientes}
                onChange={(e) => setActualizarCuotasPendientes(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs leading-relaxed text-slate-700">
                <strong>Aplicar este nuevo valor de cuota también a los que aún deben este mes</strong>{' '}
                (actualiza el importe esperado de los alumnos con cuota Pendiente o Vencida en el
                mes actual).
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* PASO 2: CONEXIÓN CON TU WHATSAPP                                    */}
      {/* =================================================================== */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-sm font-extrabold text-emerald-400">
              2
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Paso 2: Conexión con tu WhatsApp
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Vinculá el celular del dojo para recibir avisos de pago y reclamar cuotas vencidas.
              </p>
            </div>
          </div>

          {whatsappConectado ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Conectado (Recibiendo avisos)</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-inset ring-amber-600/30">
              <AlertCircle className="h-4 w-4 text-amber-600" />
              <span>Sin configurar</span>
            </span>
          )}
        </div>

        <div className="mt-5 grid items-center gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Número de WhatsApp de tu Dojo
            </label>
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
            <p className="mt-1.5 text-[11px] text-slate-500">
              Escribilo con código de país (+54 9...). Si lo dejás vacío, el botón de WhatsApp no se
              mostrará a los alumnos.
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-4 lg:col-span-6">
            <p className="text-xs font-bold text-emerald-950">¿Para qué sirve cargar tu número?</p>
            <p className="mt-1 text-xs leading-relaxed text-emerald-900/90">
              Cuando cargás tu número, tus alumnos ven un botón para avisarte por WhatsApp al subir
              un comprobante, y vos podés enviarles recordatorios de deuda en 1 clic desde tu propio
              WhatsApp.
            </p>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* PASO 3: CONEXIÓN CON TU BANCO (CORREO AUTOMÁTICO)                   */}
      {/* =================================================================== */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0F172A] text-white shadow-lg">
        <div className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-sm font-extrabold text-slate-950">
                3
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Paso 3: Conexión con tu Banco (Correo Automático)
                </h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  Hacé que las transferencias que entran a tu banco marquen en verde a tus alumnos
                  sin que tengas que mirar comprobantes.
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${
                buzonActivo
                  ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 ring-amber-400/30'
              }`}
            >
              <span>
                {buzonActivo
                  ? '🟢 Lector automático activo'
                  : '🟡 Esperando conexión de buzón'}
              </span>
            </span>
          </div>

          {/* Aclaración clave para evitar confusiones */}
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <p className="text-xs leading-relaxed text-slate-200">
              <strong>Importante: vos NO tenés que entrar a leer correos acá.</strong> Este correo
              es un buzón robot: el sistema lee en segundo plano los avisos de transferencia que tu
              banco envía y los reenviás a{' '}
              <code className="font-mono font-bold text-emerald-400">
                {correoReceptorSincronizado || 'tu casilla receptora'}
              </code>{' '}
              para conciliar los pagos sin intervención humana.
            </p>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Input editable del correo receptor + botón copiar */}
            <div className="space-y-3 lg:col-span-5">
              <label className="block text-xs font-semibold text-slate-200">
                Casilla receptora asignada a tu Dojo *
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" />
                <input
                  type="email"
                  required
                  value={emailReceptor}
                  onChange={(e) => setEmailReceptor(e.target.value)}
                  placeholder={`tatamipay.pagos+${slugDojo || 'dojo'}@gmail.com`}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2.5 pl-10 pr-3.5 font-mono text-xs font-bold text-emerald-300 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                />
              </div>

              {correoReceptorSincronizado && (
                <button
                  type="button"
                  onClick={copiarCorreoReceptor}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                    correoCopiado
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-white hover:bg-slate-700'
                  }`}
                >
                  {correoCopiado ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>¡Dirección copiada!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-emerald-400" />
                      <span>Copiar dirección receptora</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Guía en 3 pasos sincronizada */}
            <div className="space-y-3.5 rounded-xl bg-slate-900/60 p-4 ring-1 ring-inset ring-slate-800 lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Cómo dejarlo andando una sola vez en Gmail u Outlook
              </p>

              <div className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-500/20 text-xs font-bold text-emerald-400">
                  A
                </span>
                <p className="text-xs leading-relaxed text-slate-300">
                  <strong className="text-white">
                    <Inbox className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
                    Activá el reenvío:
                  </strong>{' '}
                  En tu Gmail/Outlook (donde te llegan los mails de tu banco), andá a{' '}
                  <em>Configuración → Reenvío</em> y agregá{' '}
                  <code className="text-emerald-300">
                    {correoReceptorSincronizado || 'tu casilla receptora'}
                  </code>
                  .
                </p>
              </div>

              <div className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-500/20 text-xs font-bold text-emerald-400">
                  B
                </span>
                <p className="text-xs leading-relaxed text-slate-300">
                  <strong className="text-white">
                    <Forward className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
                    Filtrá solo transferencias:
                  </strong>{' '}
                  Creá un filtro para que solo se reenvíen los correos de{' '}
                  <strong>{bancoPrincipal || dojo?.bancoPrincipal || 'tu banco'}</strong> que digan{' '}
                  <em>&quot;transferencia recibida&quot;</em> (tus correos personales nunca se
                  reenvían).
                </p>
              </div>

              <div className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-500/20 text-xs font-bold text-emerald-400">
                  C
                </span>
                <p className="text-xs leading-relaxed text-slate-300">
                  <strong className="text-white">
                    <MailCheck className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
                    Olvidate de revisar capturas:
                  </strong>{' '}
                  Cada pago que entre a tu banco aparecerá solo en <em>Entradas del Banco</em> y
                  pondrá al alumno &quot;Al día&quot;.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Botón inferior de guardado */}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={guardando}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>Guardar Configuración y Conexiones</span>
        </button>
      </div>
    </form>
  );
}
