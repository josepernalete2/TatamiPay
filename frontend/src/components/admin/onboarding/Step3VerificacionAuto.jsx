import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Unlink,
} from 'lucide-react';
import api from '../../../services/api.js';
import { useToast } from '../../../context/ToastContext.jsx';
import { getRegionalConfig } from '../../../utils/regionalConfig.js';

export default function Step3VerificacionAuto({
  dojo,
  form,
  slugDojo,
  correoReceptorTatamiPay,
  onChange,
  onConfigActualizada,
}) {
  const { showToast } = useToast();
  const reg = getRegionalConfig(form?.pais || dojo?.pais || 'VE');
  const [conectandoGoogle, setConectandoGoogle] = useState(false);
  const [sincronizandoAhora, setSincronizandoAhora] = useState(false);
  const [desconectando, setDesconectando] = useState(false);
  const [mostrarAlternativa, setMostrarAlternativa] = useState(false);
  const [mostrarSmsAndroid, setMostrarSmsAndroid] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [copiadoSmsUrl, setCopiadoSmsUrl] = useState(false);

  const esVenezuela = (form?.pais || dojo?.pais || 'VE') === 'VE';
  const gmailConectado = Boolean(dojo?.gmailConectado && dojo?.gmailEmail);
  const correoDestino = correoReceptorTatamiPay || `pagos+${slugDojo}@tatamipay.app`;
  const urlWebhookSms = `https://tatamipay-api.onrender.com/api/webhooks/email-banco/${slugDojo || dojo?.slug || 'mi-dojo'}`;

  const handleConectarGoogle = async () => {
    setConectandoGoogle(true);
    try {
      const res = await api.getGmailAuthUrl(slugDojo);
      if (!res?.url) {
        throw new Error('No se pudo generar el enlace de conexión con Google.');
      }
      window.location.href = res.url;
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo iniciar la conexión',
        message: err.message,
      });
      setConectandoGoogle(false);
    }
  };

  const handleSincronizarAhora = async () => {
    setSincronizandoAhora(true);
    try {
      const res = await api.sincronizarGmailAhora(slugDojo);
      showToast({
        type: res.correosProcesados > 0 ? 'success' : 'info',
        title:
          res.correosProcesados > 0
            ? `¡${res.correosProcesados} pago(s) bancario(s) encontrados!`
            : 'Bandeja al día',
        message: res.mensaje,
      });
      await onConfigActualizada?.();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo revisar tu correo',
        message: err.message,
      });
    } finally {
      setSincronizandoAhora(false);
    }
  };

  const handleDesconectar = async () => {
    const ok = window.confirm(
      '¿Desconectar tu cuenta de Gmail? Podrás volver a conectarla cuando quieras.'
    );
    if (!ok) return;

    setDesconectando(true);
    try {
      await api.desconectarGmail(slugDojo);
      showToast({
        type: 'info',
        title: 'Gmail desconectado',
        message: 'Dejamos de leer los avisos bancarios de esa cuenta.',
      });
      await onConfigActualizada?.();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo desconectar',
        message: err.message,
      });
    } finally {
      setDesconectando(false);
    }
  };

  const copiarCorreo = async () => {
    try {
      await navigator.clipboard.writeText(correoDestino);
      setCopiado(true);
      showToast({
        type: 'success',
        title: 'Correo copiado',
        message: 'Pégalo en la configuración de reenvío de tu correo.',
      });
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      showToast({ type: 'error', title: 'No se pudo copiar el correo' });
    }
  };

  const copiarUrlSms = async () => {
    try {
      await navigator.clipboard.writeText(urlWebhookSms);
      setCopiadoSmsUrl(true);
      showToast({
        type: 'success',
        title: 'Enlace copiado',
        message: 'Pégalo en tu app de reenvío automático de SMS en Android.',
      });
      setTimeout(() => setCopiadoSmsUrl(false), 2000);
    } catch {
      showToast({ type: 'error', title: 'No se pudo copiar el enlace' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Verificación automática de pagos <span className="text-rose-600">*</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{reg.textos.conectaCorreoDesc}</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
          Obligatorio para automatizar
        </span>
      </div>

      {/* TARJETA PRINCIPAL: CONEXIÓN CON GOOGLE EN 1 CLIC */}
      {gmailConectado ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold text-emerald-950">
                Verificación automática activa en{' '}
                <span className="break-all underline decoration-emerald-400">
                  {dojo.gmailEmail}
                </span>
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                TatamiPay revisa automáticamente tus avisos bancarios cada 2 minutos y marca al día
                a tus alumnos.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200/80">
            <button
              type="button"
              onClick={handleSincronizarAhora}
              disabled={sincronizandoAhora}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition disabled:opacity-60"
            >
              {sincronizandoAhora ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Buscar pagos ahora</span>
            </button>

            <button
              type="button"
              onClick={handleDesconectar}
              disabled={desconectando}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition disabled:opacity-50"
            >
              {desconectando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Unlink className="h-3.5 w-3.5" />
              )}
              <span>Desconectar</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-6 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-slate-200 shadow-sm">
            <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
          </div>

          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-slate-900">{reg.textos.conectaGmail}</h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Solo leeremos los avisos de transferencia de tu banco para confirmar pagos
              automáticamente.
            </p>
          </div>

          <button
            type="button"
            onClick={handleConectarGoogle}
            disabled={conectandoGoogle}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-6 py-3 text-sm font-bold text-white shadow-sm transition disabled:opacity-60"
          >
            {conectandoGoogle ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Abriendo Google...</span>
              </>
            ) : (
              <span>Conectar con Google (Recomendado)</span>
            )}
          </button>

          <p className="text-[11px] text-slate-400 inline-flex items-center justify-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            {reg.textos.desconectarCuandoQuieras}
          </p>
        </div>
      )}

      {/* AUTOMATIZACIÓN PAGO MÓVIL POR SMS (SOLO VENEZUELA - OPCIONAL ANDROID) */}
      {esVenezuela && (
        <div className="rounded-2xl border border-emerald-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setMostrarSmsAndroid((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-4 py-3.5 text-left text-xs font-bold text-emerald-900 hover:bg-emerald-50/60 transition"
          >
            <span className="inline-flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Automatizar Pago Móvil por SMS (Opcional - Android)</span>
            </span>
            {mostrarSmsAndroid ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-emerald-600" />
            )}
          </button>

          {mostrarSmsAndroid && (
            <div className="border-t border-emerald-100 p-4 space-y-4 bg-emerald-50/30">
              <p className="text-xs text-slate-600 leading-relaxed">
                Si tu banco en Venezuela (BDV, Banesco, Mercantil, Bancamiga, Provincial, BNC o
                Tesoro) solo avisa por SMS cuando recibes un Pago Móvil, puedes reenviar únicamente
                esos SMS automáticamente para marcar al alumno como solvente al instante.
              </p>

              <div className="rounded-xl bg-slate-900 text-slate-100 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      Dirección de recepción automática de tu dojo
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-bold text-white break-all">
                      {urlWebhookSms}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={copiarUrlSms}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition"
                  >
                    {copiadoSmsUrl ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiadoSmsUrl ? '¡Copiado!' : 'Copiar enlace'}
                  </button>
                </div>

                <ol className="space-y-2 text-xs text-slate-300">
                  <li>
                    <strong className="text-white">1.</strong> Instala una app gratuita de reenvío
                    de SMS en tu Android (ej. <strong className="text-white">SMS Forwarder</strong>
                    ).
                  </li>
                  <li>
                    <strong className="text-white">2.</strong> Crea una regla filtrando{' '}
                    <strong className="text-white">únicamente</strong> el número corto o texto de tu
                    banco (ej. <span className="font-mono text-emerald-300">PagoMovilBDV</span>,{' '}
                    <span className="font-mono text-emerald-300">Banesco</span> o{' '}
                    <span className="font-mono text-emerald-300">Mercantil</span>).
                  </li>
                  <li>
                    <strong className="text-white">3.</strong> Elige reenviar por destino web (POST
                    JSON con <span className="font-mono text-emerald-300">{'{"text":"..."}'}</span>)
                    al enlace de arriba, o reenvía los SMS directo a tu Gmail conectado.
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>
      )}

      {/* OPCIÓN ALTERNATIVA COLAPSADA: OUTLOOK, HOTMAIL O CORREO CORPORATIVO */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setMostrarAlternativa((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-4 py-3.5 text-left text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
        >
          <span>{reg.textos.opcionAlternativaCorreo}</span>
          {mostrarAlternativa ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        {mostrarAlternativa && (
          <div className="border-t border-slate-100 p-4 space-y-4 bg-slate-50/50">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tu correo donde llegan los avisos del banco
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={form.emailReceptor}
                  onChange={(e) => onChange('emailReceptor', e.target.value)}
                  placeholder="tudojo@outlook.com"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-900 text-slate-100 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Correo receptor de tu dojo
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-bold text-white break-all">
                    {correoDestino}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={copiarCorreo}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition"
                >
                  {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiado ? '¡Copiado!' : 'Copiar correo'}
                </button>
              </div>

              <ol className="space-y-2 text-xs text-slate-300">
                <li>
                  <strong className="text-white">1.</strong> {reg.textos.pasoReenvio1}{' '}
                  <strong className="text-white">Configuración → Reglas / Reenvío</strong>.
                </li>
                <li>
                  <strong className="text-white">2.</strong> {reg.textos.pasoReenvio2}
                </li>
                <li>
                  <strong className="text-white">3.</strong> {reg.textos.pasoReenvio3}
                </li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
