import { useEffect, useMemo, useState } from 'react';
import { Building2, CheckCircle2, Loader2, MailPlus, Sparkles, Wallet, X } from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatCurrency } from '../../utils/formatters.js';
import { calcularEquivalenciaBolivares } from '../../utils/regionalConfig.js';

function construirPlantillasPorPais(dojo) {
  const pais = dojo?.pais === 'AR' ? 'AR' : 'VE';
  const cuotaBase = Number(dojo?.cuotaMensualBase) || (pais === 'AR' ? 35000 : 30);

  if (pais === 'AR') {
    const montoArsFmt = new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cuotaBase);

    return [
      {
        id: 'ar-mercadopago',
        banco: 'Mercado Pago',
        etiqueta: 'Argentina · Transferencia CVU',
        badgeColor: 'bg-sky-50 text-sky-700 ring-sky-600/20',
        descripcion:
          'Notificación real de Mercado Pago en ARS con nombre del remitente, CUIT/CUIL y número de operación.',
        asunto: 'Recibiste una transferencia en tu cuenta de Mercado Pago',
        textoCorreo: `¡Hola ${dojo?.nombre || 'Dojo'}!
Recibiste una transferencia de Juan Ignacio Pérez por $ ${montoArsFmt} en tu cuenta de Mercado Pago.

CUIT/CUIL: 20-38452910-4
Número de operación: 89451203948`,
      },
      {
        id: 'ar-galicia',
        banco: 'Banco Galicia',
        etiqueta: 'Argentina · Ordenante + CUIT',
        badgeColor: 'bg-orange-50 text-orange-700 ring-orange-600/20',
        descripcion:
          'Aviso de acreditación inmediata de Banco Galicia con ordenante en formato APELLIDO NOMBRE.',
        asunto: 'Banco Galicia - Aviso de Transferencia Recibida',
        textoCorreo: `Banco Galicia - Notificación de acreditación inmediata
Importe acreditado: $ ${montoArsFmt}
Ordenante: PEREZ JUAN IGNACIO
CUIT del ordenante: 20-38452910-4
Nro. de comprobante: GAL-55910234`,
      },
      {
        id: 'ar-santander',
        banco: 'Banco Santander',
        etiqueta: 'Argentina · Código COELSA',
        badgeColor: 'bg-rose-50 text-rose-700 ring-rose-600/20',
        descripcion:
          'Correo de transferencia recibida en Banco Santander con titular de origen y código COELSA.',
        asunto: 'Santander Informa: Acreditamos una transferencia',
        textoCorreo: `Santander te avisa: Acreditamos una transferencia en tu cuenta.
Monto: ARS ${montoArsFmt}
Titular origen: PEREZ JUAN IGNACIO
CUIT/CUIL: 20-38452910-4
Código COELSA: SAN-884019234`,
      },
    ];
  }

  // Modalidad Venezuela (VE): calcular monto en Bs. según tasa BCV si aplica
  const equiv = calcularEquivalenciaBolivares(
    cuotaBase,
    dojo?.moneda || 'USD',
    dojo?.tasaBcv,
    dojo?.tasaEuro
  );
  const montoBsNum =
    dojo?.moneda === 'VES'
      ? cuotaBase
      : equiv?.montoVes || Math.round(cuotaBase * 68.5 * 100) / 100;
  const montoBsFmt = new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(montoBsNum);

  return [
    {
      id: 've-banesco-pm',
      banco: 'Banesco',
      etiqueta: 'Venezuela · Pago Móvil Bs.',
      badgeColor: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
      descripcion:
        'Notificación de Banesco Pago Móvil con monto en Bs., Cédula V-, teléfono origen y referencia.',
      asunto: 'Banesco - Notificación de Pago Móvil Recibido',
      textoCorreo: `Banesco Banco Universal - Aviso de Pago Móvil
Recibiste un Pago Móvil de CARLOS EDUARDO RIVAS

Monto acreditado: Bs. ${montoBsFmt}
Cédula / RIF del ordenante: V-18456789
Teléfono origen: 0414-1234567
Nro. de referencia: 849201`,
    },
    {
      id: 've-mercantil-tpago',
      banco: 'Banco Mercantil',
      etiqueta: 'Venezuela · Tpago Mercantil',
      badgeColor: 'bg-sky-50 text-sky-700 ring-sky-600/20',
      descripcion:
        'Aviso de Tpago / Pago Móvil de Banco Mercantil con identificación y referencia de 8 dígitos.',
      asunto: 'Mercantil en Línea - Aviso de Tpago recibido',
      textoCorreo: `Banco Mercantil - Notificación Tpago Interbancario
Cliente origen: RIVAS CARLOS EDUARDO
Identificación: V-18456789
Teléfono origen: 0424-9876543
Monto: Bs. ${montoBsFmt}
Número de referencia: 00492817`,
    },
    {
      id: 've-bdv-pm',
      banco: 'Banco de Venezuela (BDV)',
      etiqueta: 'Venezuela · PagoMóvilBDV',
      badgeColor: 'bg-rose-50 text-rose-700 ring-rose-600/20',
      descripcion:
        'Confirmación de PagoMóvilBDV con teléfono 0412/0414, cédula del pagador y número de referencia.',
      asunto: 'BDVenlínea - Recepción de PagoMóvilBDV',
      textoCorreo: `Banco de Venezuela - PagoMóvilBDV Recibido
Ordenante: CARLOS EDUARDO RIVAS
Cédula: V-18456789
Celular origen: 0412-5551234
Importe: Bs. ${montoBsFmt}
Referencia: 773920`,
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
  const pais = dojo?.pais === 'AR' ? 'AR' : 'VE';

  const plantillas = useMemo(() => construirPlantillasPorPais(dojo), [dojo]);

  const [plantillaActiva, setPlantillaActiva] = useState(plantillas[0].id);
  const [asunto, setAsunto] = useState(plantillas[0].asunto);
  const [textoCorreo, setTextoCorreo] = useState(plantillas[0].textoCorreo);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const inicial = plantillas[0];
    setPlantillaActiva(inicial.id);
    setAsunto(inicial.asunto);
    setTextoCorreo(inicial.textoCorreo);
  }, [isOpen, plantillas]);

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
      const monedaMov = mov?.moneda || dojo?.moneda || (pais === 'AR' ? 'ARS' : 'VES');

      if (conciliados.length > 0) {
        const match = conciliados[0];
        showToast({
          type: 'success',
          title: `¡Cuota conciliada automáticamente! (${match.alumnoNombre})`,
          description: `${mov?.bancoOrigen || 'Banco'} · ${formatCurrency(
            mov?.monto,
            monedaMov,
            pais
          )} · Ref. #${match.numeroOperacion}.`,
        });
      } else if (respuesta?.duplicado) {
        showToast({
          type: 'warning',
          title: 'Referencia bancaria ya registrada',
          description: `La operación #${mov?.numeroOperacion} ya había ingresado en la cuenta del dojo.`,
        });
      } else {
        showToast({
          type: 'info',
          title: 'Entrada bancaria registrada sin alumno emparejado',
          description: `Se recibieron ${formatCurrency(
            mov?.monto,
            monedaMov,
            pais
          )} de "${mov?.remitenteNombre}". Verificá que el monto y nombre/documento coincidan con un alumno pendiente.`,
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
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/30">
              <MailPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Simulador de Correo Bancario ({pais === 'AR' ? '🇦🇷 Argentina' : '🇻🇪 Venezuela'})
              </h2>
              <p className="text-xs text-slate-400">
                Plantillas adaptadas automáticamente a la modalidad regional de {dojo?.nombre}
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
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Elegí un banco de {pais === 'AR' ? 'Argentina' : 'Venezuela'}
            </label>
            <div className="grid gap-2.5 sm:grid-cols-3">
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
                      {pl.etiqueta}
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
              Asunto del correo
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
                2. Cuerpo del correo (editá el nombre, {pais === 'AR' ? 'CUIT/DNI' : 'Cédula/Teléfono'} o referencia de tu alumno)
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <Sparkles className="h-3 w-3" /> Motor {pais} activo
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
                  <span>Simular entrada bancaria</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
