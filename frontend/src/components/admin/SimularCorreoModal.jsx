import { useState } from 'react';
import { Building2, CheckCircle2, Loader2, MailPlus, Sparkles, Wallet, X } from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatearARS } from '../../utils/formatters.js';

const PLANTILLAS_BANCARIAS_AR = [
  {
    id: 'mercadopago-regla-a',
    banco: 'Mercado Pago',
    etiquetaRegla: 'Regla A · ID de Operación Exacto',
    badgeColor: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    descripcion:
      'Concilia al instante el comprobante #89451203948 que Lucas Ezequiel Sosa ya subió y está "En revisión".',
    asunto: 'Recibiste una transferencia en tu cuenta de Mercado Pago',
    remitenteEmail: 'info@mercadopago.com.ar',
    textoCorreo: `¡Hola Dojo Tauro!
Recibiste una transferencia de Lucas Ezequiel Sosa por $ 35.000,00 en tu cuenta de Mercado Pago.

Detalle de la operación:
CUIT/CUIL: 20-36901245-1
Número de operación: 89451203948
Cuenta destino: CVU 0000003100084920174625 (TAURO.DOJO.MP)`,
  },
  {
    id: 'galicia-regla-b-madre',
    banco: 'Banco Galicia',
    etiquetaRegla: 'Regla B · Mamá Titular Alternativo (sin comprobante)',
    badgeColor: 'bg-orange-50 text-orange-700 ring-orange-600/20',
    descripcion:
      'Bautista Joaquín Gómez olvidó subir el comprobante, pero transfiere su mamá Marta Susana Quiroga (cargada en Titulares Alternativos).',
    asunto: 'Banco Galicia - Aviso de Transferencia Recibida',
    remitenteEmail: 'avisos@bancogalicia.com.ar',
    textoCorreo: `Banco Galicia - Notificación de acreditación inmediata
Te informamos que se acreditó una transferencia en pesos en tu cuenta.

Importe acreditado: $ 35.000,00
Ordenante: QUIROGA MARTA SUSANA
CUIT del ordenante: 27-21458930-4
Nro. de comprobante: GAL-55910234
Concepto: CUOTA BJJ BAUTI`,
  },
  {
    id: 'santander-regla-b-pareja',
    banco: 'Santander',
    etiquetaRegla: 'Regla B · Pareja regulariza Cuota Vencida',
    badgeColor: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    descripcion:
      'Franco Daniel Villalba tiene la cuota VENCIDA y transfiere su pareja Carolina Belén Méndez desde Santander.',
    asunto: 'Santander Informa: Recibiste una transferencia',
    remitenteEmail: 'mensajes@santander.com.ar',
    textoCorreo: `Santander te avisa: Acreditamos una transferencia en tu cuenta.

Monto: ARS 35.000,00
Titular origen: MENDEZ CAROLINA BELEN
CUIT/CUIL: 27-35112890-2
Código COELSA: SAN-884019234
Alias acreditado: TAURO.DOJO.MP`,
  },
];

export default function SimularCorreoModal({ isOpen, onClose, slugDojo, onConciliacionExitosa }) {
  const { showToast } = useToast();
  const [plantillaActiva, setPlantillaActiva] = useState(PLANTILLAS_BANCARIAS_AR[0].id);
  const [asunto, setAsunto] = useState(PLANTILLAS_BANCARIAS_AR[0].asunto);
  const [textoCorreo, setTextoCorreo] = useState(PLANTILLAS_BANCARIAS_AR[0].textoCorreo);
  const [enviando, setEnviando] = useState(false);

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

      if (conciliados.length > 0) {
        const match = conciliados[0];
        showToast({
          type: 'success',
          title: `¡Cuota conciliada automáticamente! (${match.alumnoNombre})`,
          description: `${mov?.bancoOrigen || 'Banco'} · ${formatearARS(match.monto)} · ${
            match.regla === 'REGLA_A_ID_OPERACION'
              ? `Regla A: Operación #${match.numeroOperacion}`
              : 'Regla B: Monto + Identidad / Titular alternativo'
          }.`,
        });
      } else if (respuesta?.duplicado) {
        showToast({
          type: 'warning',
          title: 'Operación bancaria ya registrada anteriormente',
          description: `El comprobante #${mov?.numeroOperacion} ya había ingresado en la cuenta del dojo.`,
        });
      } else {
        showToast({
          type: 'info',
          title: 'Ingreso bancario registrado sin cuota asociada',
          description: `Se acreditaron ${formatearARS(mov?.monto)} de "${mov?.remitenteNombre}". Podés revisarlo en Movimientos.`,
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
      <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Cabecera oscura estilo Tatami */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/30">
              <MailPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Simular Correo Bancario Entrante (Demo Argentina)
              </h2>
              <p className="text-xs text-slate-400">
                Dispara el webhook <code className="text-emerald-400">POST /api/webhooks/email-banco/{slugDojo}</code> en vivo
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
          {/* Selector de 3 plantillas argentinas reales */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Elegí una plantilla real de banco / billetera argentina
            </label>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {PLANTILLAS_BANCARIAS_AR.map((pl) => {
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
                      {activa && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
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

          {/* Asunto del email */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Asunto del correo recibido
            </label>
            <input
              type="text"
              value={asunto}
              onChange={(e) => setAsunto(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              placeholder="Ej: Recibiste una transferencia"
            />
          </div>

          {/* Cuerpo editable del correo */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                2. Cuerpo del correo bancario (podés editar monto, CUIT, ordenante o N.° operación)
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <Sparkles className="h-3 w-3" /> Parser Regex AR activo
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

          {/* Pie de acciones */}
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
                  <span>Simular ingreso en cuenta</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
