import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import api from '../../services/api.js';
import { formatCurrency, formatearFechaAR, formatearPeriodo } from '../../utils/formatters.js';

const DURACION_POLLING_DEFAULT = 15;
const DURACION_POLLING_RAPIDO = 4;
const INTERVALO_POLLING_MS = 4000;

export default function EstadoVerificacionLive({
  pagoId,
  metodoPago = 'TRANSFERENCIA',
  estadoInicial = 'EN_VERIFICACION',
  dojoInfo,
  alumno,
  cuota,
  referencia,
  montoReportado,
  pais,
  moneda,
  onCorregirReferencia,
  onVolverInicio,
}) {
  const esFlujoRapidoManual = metodoPago === 'PAGO_MOVIL' || metodoPago === 'EFECTIVO';
  const duracionInicial = esFlujoRapidoManual ? DURACION_POLLING_RAPIDO : DURACION_POLLING_DEFAULT;

  const [estado, setEstado] = useState(estadoInicial);
  const [verificadoEn, setVerificadoEn] = useState(null);
  const [motivoRechazo, setMotivoRechazo] = useState(null);
  const [segundosRestantes, setSegundosRestantes] = useState(duracionInicial);
  const [timeoutCumplido, setTimeoutCumplido] = useState(
    estadoInicial === 'EN_VERIFICACION' && metodoPago === 'EFECTIVO'
  );

  // Polling cada 5 segundos durante 60 segundos mientras esté EN_VERIFICACION
  useEffect(() => {
    if (!pagoId || estado !== 'EN_VERIFICACION' || timeoutCumplido) return;

    let cancelado = false;

    const consultarEstado = async () => {
      try {
        const res = await api.obtenerEstadoPagoPublico(pagoId);
        if (cancelado || !res?.pago) return;
        const nuevoEstado = res.pago.estadoVerificacion;
        if (nuevoEstado && nuevoEstado !== 'EN_VERIFICACION') {
          setEstado(nuevoEstado);
          if (res.pago.verificadoEn) setVerificadoEn(res.pago.verificadoEn);
          if (res.pago.motivoRechazo) setMotivoRechazo(res.pago.motivoRechazo);
        }
      } catch {
        // Ignorar error temporal de red y continuar intentando
      }
    };

    const pollInterval = setInterval(consultarEstado, INTERVALO_POLLING_MS);

    const countdownInterval = setInterval(() => {
      setSegundosRestantes((prev) => {
        if (prev <= 1) {
          setTimeoutCumplido(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      cancelado = true;
      clearInterval(pollInterval);
      clearInterval(countdownInterval);
    };
  }, [pagoId, estado, timeoutCumplido]);

  const telDojoDigitos = String(dojoInfo?.telefonoWhatsapp || '').replace(/\D/g, '');
  const periodoTexto = formatearPeriodo(cuota?.mes, cuota?.anio);
  const urlWhatsappDojo =
    telDojoDigitos.length >= 8
      ? `https://wa.me/${telDojoDigitos}?text=${encodeURIComponent(
          `Hola ${dojoInfo?.nombre || ''}! 🥋 Soy ${alumno?.nombreCompleto || ''}. Acabo de reportar mi pago de ${periodoTexto}${referencia ? ` (Ref: ${referencia})` : ''}.`
        )}`
      : null;

  // 1. VERIFICADO -> Pantalla de éxito verde con comprobante digital
  if (estado === 'VERIFICADO') {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md shadow-emerald-600/30">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-extrabold text-emerald-950">
            ¡Pago confirmado! Ya estás al día
          </h2>
          <p className="text-xs text-emerald-800">
            Tu transferencia fue verificada automáticamente con el banco. ¡Nos vemos en clase!
          </p>
        </div>

        {/* Comprobante digital */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left space-y-2 text-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Comprobante digital
          </p>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Academia</span>
            <span className="font-bold text-slate-900 text-right">{dojoInfo?.nombre}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Alumno</span>
            <span className="font-bold text-slate-900 text-right">{alumno?.nombreCompleto}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Período</span>
            <span className="font-bold text-slate-900 text-right">{periodoTexto}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Monto</span>
            <span className="font-extrabold text-emerald-700 text-right">
              {formatCurrency(montoReportado ?? cuota?.montoEsperado, moneda, pais)}
            </span>
          </div>
          {referencia && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Referencia</span>
              <span className="font-mono font-bold text-slate-900 text-right">{referencia}</span>
            </div>
          )}
          <div className="flex justify-between gap-2 pt-1 border-t border-slate-200">
            <span className="text-slate-500">Verificado</span>
            <span className="font-semibold text-slate-700 text-right">
              {formatearFechaAR(verificadoEn || new Date(), { incluirHora: true })}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onVolverInicio}
          className="w-full rounded-2xl bg-slate-900 px-4 py-3.5 text-xs font-bold text-white hover:bg-slate-800 transition"
        >
          Finalizar
        </button>
      </div>
    );
  }

  // 2. ALERTA_DUPLICADO -> Aviso claro y botón para corregir referencia
  if (estado === 'ALERTA_DUPLICADO') {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-5 space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-md shadow-rose-600/30">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-extrabold text-rose-950">
            Esta referencia ya fue registrada
          </h2>
          <p className="text-xs leading-relaxed text-rose-800">
            El número de referencia <strong className="font-mono">{referencia}</strong> ya se usó en
            otro pago confirmado. Revisá tu comprobante y corregí los últimos dígitos.
          </p>
        </div>

        <button
          type="button"
          onClick={onCorregirReferencia}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-rose-700 transition"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Corregir referencia</span>
        </button>

        {urlWhatsappDojo && (
          <a
            href={urlWhatsappDojo}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <MessageCircle className="h-4 w-4 text-emerald-600" />
            <span>Escribir al dojo por WhatsApp</span>
          </a>
        )}
      </div>
    );
  }

  // 2b. ALERTA_MONTO_DIFERENTE -> Referencia encontrada, pero monto no coincide
  if (estado === 'ALERTA_MONTO_DIFERENTE') {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-white shadow-md shadow-amber-500/30">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-extrabold text-amber-950">
            El monto transferido no coincide
          </h2>
          <p className="text-xs leading-relaxed text-amber-900">
            {motivoRechazo ||
              'Encontramos tu referencia en el banco, pero el monto recibido es distinto al valor de la cuota. Revisa tu comprobante o comunícate con tu dojo.'}
          </p>
        </div>

        {urlWhatsappDojo && (
          <a
            href={urlWhatsappDojo}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 transition"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Aclarar por WhatsApp con el Dojo</span>
          </a>
        )}

        <button
          type="button"
          onClick={onCorregirReferencia}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Corregir referencia</span>
        </button>
      </div>
    );
  }

  // 3. RECHAZADO -> Permite volver a reportar
  if (estado === 'RECHAZADO') {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-3">
          <AlertTriangle className="h-10 w-10 text-amber-600 mx-auto" />
          <h2 className="text-base font-extrabold text-amber-950">
            No pudimos validar tu pago
          </h2>
          <p className="text-xs text-amber-900">
            {motivoRechazo || 'Revisá el número de referencia y volvé a reportar tu pago.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCorregirReferencia}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-bold text-white hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Volver a reportar pago</span>
        </button>
      </div>
    );
  }

  // 4. Comprobante recibido (Pago Móvil / Efectivo / sin correo automático aún) -> Mensaje amigable verde/azul
  if (timeoutCumplido || estado === 'ALERTA_NO_ENCONTRADO') {
    return (
      <div className="space-y-4 text-center">
        <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-emerald-50 to-sky-50 p-5 space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md shadow-emerald-600/25">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">¡Comprobante recibido!</h2>
          <p className="text-xs leading-relaxed text-slate-700">
            Tu pago ya fue enviado al administrador del dojo para su confirmación rápida. Puedes
            cerrar esta pantalla sin problema.
          </p>
        </div>

        {urlWhatsappDojo && (
          <a
            href={urlWhatsappDojo}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 transition"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Avisar por WhatsApp al Dojo (opcional)</span>
          </a>
        )}

        <button
          type="button"
          onClick={onVolverInicio}
          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          Finalizar
        </button>
      </div>
    );
  }

  // 5. EN_VERIFICACION (Polling activo cada 5s durante 60s)
  return (
    <div className="space-y-5 py-3 text-center">
      <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-emerald-400/25 animate-ping" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-lg font-extrabold text-slate-900">
          Estamos verificando tu pago con el banco...
        </h2>
        <p className="text-xs text-slate-500">
          Esto suele tardar solo unos segundos. No cierres esta pantalla.
        </p>
      </div>

      <div className="rounded-xl bg-slate-100 px-4 py-2.5 inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
        <Clock className="h-3.5 w-3.5 text-emerald-600" />
        <span>Verificando automáticamente ({segundosRestantes}s)</span>
      </div>
    </div>
  );
}
