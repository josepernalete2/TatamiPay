import { useEffect, useMemo, useState } from 'react';
import { Building2, CheckCircle2, Loader2, MailPlus, Sparkles, Wallet, X } from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatCurrency } from '../../utils/formatters.js';

function construirPlantillasMultiPais(cuotaBase = 30) {
  const montoUsd = Number(cuotaBase) > 0 && Number(cuotaBase) < 1000 ? Number(cuotaBase).toFixed(2) : '30.00';

  return [
    {
      id: 've-pagomovil-banesco',
      pais: 'VE',
      banco: 'Banesco / Mercantil (VE)',
      etiquetaRegla: 'Venezuela · Pago Móvil (Bs.)',
      badgeColor: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
      descripcion:
        'Notificación de Pago Móvil en Bolívares con Cédula V- y referencia bancaria de 6 a 8 dígitos.',
      asunto: 'Banesco - Notificación de Pago Móvil Recibido',
      textoCorreo: `Banesco Banco Universal - Aviso de operación
Recibiste un Pago Móvil de CARLOS EDUARDO RIVAS

Monto acreditado: Bs. 1.500,00
Cédula / RIF del ordenante: V-18456789
Banco origen: Banco Mercantil
Nro. de referencia: 849201
Fecha: 10/12/2026 15:30`,
    },
    {
      id: 've-zelle-usd',
      pais: 'VE',
      banco: 'Zelle (USD)',
      etiquetaRegla: 'Venezuela / EEUU · Zelle USD',
      badgeColor: 'bg-violet-50 text-violet-700 ring-violet-600/20',
      descripcion:
        'Aviso estándar de pago recibido por Zelle en dólares con nombre del remitente y código de confirmación.',
      asunto: 'You received money with Zelle®',
      textoCorreo: `Carlos Eduardo Rivas sent you $${montoUsd}

Payment Details:
Amount: USD ${montoUsd}
Sent by: Carlos Eduardo Rivas
Confirmation number: ZEL99481203
Memo: Cuota mensual Dojo`,
    },
    {
      id: 'ar-mercadopago-galicia',
      pais: 'AR',
      banco: 'Mercado Pago / Galicia (AR)',
      etiquetaRegla: 'Argentina · Transferencia ARS',
      badgeColor: 'bg-sky-50 text-sky-700 ring-sky-600/20',
      descripcion:
        'Correo bancario argentino en pesos ($ 35.000,00) con CUIT/CUIL y número de operación.',
      asunto: 'Recibiste una transferencia en tu cuenta',
      textoCorreo: `¡Hola! Recibiste una transferencia de Juan Ignacio Pérez por $ 35.000,00 en tu cuenta de Mercado Pago.

CUIT/CUIL: 20-36901245-1
Número de operación: 89451203948`,
    },
    {
      id: 'universal-intl',
      pais: 'UNIVERSAL',
      banco: 'Formato Universal (Intl)',
      etiquetaRegla: 'Cualquier País · Genérico',
      badgeColor: 'bg-slate-100 text-slate-700 ring-slate-600/20',
      descripcion:
        'Plantilla internacional adaptable a cualquier banco con monto, documento/remitente y Transaction ID.',
      asunto: 'Incoming Bank Transfer Notification',
      textoCorreo: `Transfer Confirmation
Amount received: USD ${montoUsd}
Sender name: Maria Fernanda Rodriguez
Document / Tax ID: DOC-10456789
Transaction ID: TRX-202699184`,
    },
  ];
}

export default function SimularCorreoModal({
  isOpen,
  onClose,
  slugDojo,
  dojo,
  onConciliacionExitosa,
}) {
  const { showToast } = useToast();
  const plantillas = useMemo(
    () => construirPlantillasMultiPais(dojo?.cuotaMensualBase ?? 30),
    [dojo?.cuotaMensualBase]
  );

  const [plantillaActiva, setPlantillaActiva] = useState(plantillas[0].id);
  const [asunto, setAsunto] = useState(plantillas[0].asunto);
  const [textoCorreo, setTextoCorreo] = useState(plantillas[0].textoCorreo);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const paisDojo = dojo?.pais || 'VE';
    const monedaDojo = dojo?.moneda || 'USD';
    let sugerida = plantillas[0];

    if (paisDojo === 'VE' && monedaDojo === 'USD') {
      sugerida = plantillas.find((p) => p.id === 've-zelle-usd') || plantillas[0];
    } else if (paisDojo === 'VE' && monedaDojo === 'VES') {
      sugerida = plantillas.find((p) => p.id === 've-pagomovil-banesco') || plantillas[0];
    } else if (paisDojo === 'AR') {
      sugerida = plantillas.find((p) => p.id === 'ar-mercadopago-galicia') || plantillas[0];
    } else if (paisDojo === 'UNIVERSAL') {
      sugerida = plantillas.find((p) => p.id === 'universal-intl') || plantillas[0];
    }

    setPlantillaActiva(sugerida.id);
    setAsunto(sugerida.asunto);
    setTextoCorreo(sugerida.textoCorreo);
  }, [isOpen, dojo?.pais, dojo?.moneda, plantillas]);

  if (!isOpen) return null;

  const seleccionarPlantilla = (plantilla) => {
    setPlantillaActiva(plantilla.id);
    setAsunto(plantilla.asunto);
    setTextoCorreo(plantilla.textoCorreo);
  };

  const handleSimularIngreso = async (e) => {
    e.preventDefault();
    if (!textoCorreo.trim()) return;

    setEnviando(true);
    try {
      const respuesta = await api.simularCorreoBancario(slugDojo, {
        asunto,
        textoCorreo,
      });

      const conciliados = respuesta?.conciliacion?.conciliaciones || [];
      const mov = respuesta?.movimiento;
      const monedaMov = mov?.moneda || dojo?.moneda || 'USD';
      const paisDojo = dojo?.pais || 'VE';

      if (conciliados.length > 0) {
        const match = conciliados[0];
        showToast({
          type: 'success',
          title: `¡Cuota conciliada automáticamente! (${match.alumnoNombre})`,
          description: `${mov?.bancoOrigen || 'Banco'} · ${formatCurrency(
            match.monto,
            monedaMov,
            paisDojo
          )} · ${
            match.regla === 'REGLA_A_ID_OPERACION'
              ? `Regla A: Referencia #${match.numeroOperacion}`
              : 'Regla B: Monto + Identidad / Pagador alternativo'
          }.`,
        });
      } else if (respuesta?.duplicado) {
        showToast({
          type: 'warning',
          title: 'Referencia bancaria ya registrada anteriormente',
          description: `La operación #${mov?.numeroOperacion} ya había ingresado en la cuenta del dojo.`,
        });
      } else {
        showToast({
          type: 'info',
          title: 'Entrada bancaria registrada sin alumno emparejado',
          description: `Se recibieron ${formatCurrency(
            mov?.monto,
            monedaMov,
            paisDojo
          )} de "${mov?.remitenteNombre}". Cargá un alumno con ese nombre/cédula o monto para emparejarlo.`,
        });
      }

      if (onConciliacionExitosa) {
        await onConciliacionExitosa();
      }
      onClose();
    } catch (error) {
      showToast({
        type: 'error',
        title: 'No se pudo procesar el correo simulado',
        description: error.message,
      });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/30">
              <MailPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Simulador de Correo Bancario (Venezuela · Argentina · Universal)
              </h2>
              <p className="text-xs text-slate-400">
                Probá el motor de conciliación enviando un correo a{' '}
                <code className="text-emerald-400">POST /api/webhooks/email-banco/{slugDojo}</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSimularIngreso} className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Selector de 4 plantillas multi-país */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Elegí un formato bancario de prueba (podés editar los datos abajo con el nombre de tu alumno)
            </label>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {plantillas.map((pl) => {
                const activa = plantillaActiva === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => seleccionarPlantilla(pl)}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                      activa
                        ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Building2 className="h-3.5 w-3.5 text-slate-600" />
                        {pl.banco}
                      </span>
                      {activa && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                    </div>
                    <span
                      className={`mt-1.5 inline-block rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${pl.badgeColor}`}
                    >
                      {pl.etiquetaRegla}
                    </span>
                    <p className="mt-1.5 line-clamp-3 text-[11px] leading-snug text-slate-600">
                      {pl.descripcion}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Asunto del correo recibido
            </label>
            <input
              type="text"
              value={asunto}
              onChange={(e) => setAsunto(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                2. Cuerpo del correo (poné el nombre, cédula/DNI, referencia o monto del alumno que quieras probar)
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <Sparkles className="h-3 w-3" /> Detector Multi-País activo
              </span>
            </div>
            <textarea
              rows={7}
              value={textoCorreo}
              onChange={(e) => setTextoCorreo(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-emerald-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={enviando}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando || !textoCorreo.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {enviando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Procesando y conciliando...</span>
                </>
              ) : (
                <>
                  <Wallet className="h-4 w-4" />
                  <span>Simular entrada en cuenta</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
