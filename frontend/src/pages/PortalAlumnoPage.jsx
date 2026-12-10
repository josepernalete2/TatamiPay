import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileUp,
  Loader2,
  MessageCircle,
  Search,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import api from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  ESTADOS_CUOTA_UI,
  formatearARS,
  formatearDNI,
  formatearPeriodo,
} from '../utils/formatters.js';

const DNIS_DEMO_RAPIDOS = [
  { label: 'Camila (Pendiente)', dni: '39765412' },
  { label: 'Franco (Vencida)', dni: '34812093' },
  { label: 'Matías (Al día)', dni: '38452910' },
];

export default function PortalAlumnoPage() {
  const { slugDojo = 'tauro' } = useParams();
  const { showToast } = useToast();

  const [dojoInfo, setDojoInfo] = useState(null);
  const [cargandoDojo, setCargandoDojo] = useState(true);
  const [aliasCopiado, setAliasCopiado] = useState(false);

  // Pasos del flujo: 1 (Buscar DNI) -> 2 (Subir comprobante) -> 3 (Confirmación visual)
  const [paso, setPaso] = useState(1);

  // Paso 1
  const [dniBusqueda, setDniBusqueda] = useState('');
  const [buscandoAlumno, setBuscandoAlumno] = useState(false);
  const [alumnoEncontrado, setAlumnoEncontrado] = useState(null);
  const [cuotaSeleccionada, setCuotaSeleccionada] = useState(null);

  // Paso 2
  const [archivoComprobante, setArchivoComprobante] = useState(null);
  const [montoDeclarado, setMontoDeclarado] = useState('');
  const [numeroOperacion, setNumeroOperacion] = useState('');
  const [remitenteDetectado, setRemitenteDetectado] = useState('');
  const [enviandoComprobante, setEnviandoComprobante] = useState(false);

  // Paso 3
  const [resultadoEnvio, setResultadoEnvio] = useState(null);

  useEffect(() => {
    let cancelado = false;
    async function fetchDojo() {
      setCargandoDojo(true);
      try {
        const res = await api.obtenerInfoPublicaDojo(slugDojo);
        if (!cancelado) setDojoInfo(res.dojo);
      } catch (err) {
        if (!cancelado) {
          showToast({
            type: 'error',
            title: 'No pudimos cargar los datos del dojo',
            description: err.message,
          });
        }
      } finally {
        if (!cancelado) setCargandoDojo(false);
      }
    }
    fetchDojo();
    return () => {
      cancelado = true;
    };
  }, [slugDojo, showToast]);

  const copiarAlias = async () => {
    if (!dojoInfo?.aliasCbu) return;
    try {
      await navigator.clipboard.writeText(dojoInfo.aliasCbu);
      setAliasCopiado(true);
      showToast({
        type: 'success',
        title: '¡Alias copiado!',
        description: `Pegá "${dojoInfo.aliasCbu}" en tu app del banco o billetera virtual.`,
        duration: 3000,
      });
      setTimeout(() => setAliasCopiado(false), 2500);
    } catch {
      // Fallback silencioso
    }
  };

  const buscarPorDni = async (e, dniOverride) => {
    if (e) e.preventDefault();
    const valorDni = (dniOverride ?? dniBusqueda).replace(/\D/g, '');
    if (valorDni.length < 6) {
      showToast({
        type: 'warning',
        title: 'Ingresá un DNI válido',
        description: 'Escribí tu número de documento sin puntos ni espacios.',
      });
      return;
    }

    setBuscandoAlumno(true);
    try {
      const res = await api.buscarAlumnoPorDniONombre(slugDojo, valorDni);
      const alumno =
        res.resultados?.find((a) => a.dni === valorDni) || res.resultados?.[0] || null;

      if (!alumno) {
        showToast({
          type: 'error',
          title: 'No encontramos tu DNI en el padrón',
          description: 'Verificá el número ingresado o consultá en recepción del dojo.',
        });
        setAlumnoEncontrado(null);
        return;
      }

      setAlumnoEncontrado(alumno);
      const primeraPendiente = alumno.cuotasPendientes?.[0] || null;
      setCuotaSeleccionada(primeraPendiente);
      if (primeraPendiente) {
        setMontoDeclarado(String(primeraPendiente.montoEsperado));
      }
      setRemitenteDetectado(alumno.nombreCompleto);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error al consultar tu estado de cuota',
        description: err.message,
      });
    } finally {
      setBuscandoAlumno(false);
    }
  };

  const handleEnviarComprobante = async (e) => {
    e.preventDefault();
    if (!alumnoEncontrado || !cuotaSeleccionada) return;

    setEnviandoComprobante(true);
    try {
      let payload;

      if (archivoComprobante) {
        const fd = new FormData();
        fd.append('archivo', archivoComprobante);
        fd.append('alumnoId', alumnoEncontrado.id);
        fd.append('cuotaId', cuotaSeleccionada.id);
        fd.append('montoDetectado', montoDeclarado);
        if (numeroOperacion.trim()) {
          fd.append('numeroOperacionDetectado', numeroOperacion.trim());
        }
        if (remitenteDetectado.trim()) {
          fd.append('remitenteDetectado', remitenteDetectado.trim());
        }
        payload = fd;
      } else {
        payload = {
          alumnoId: alumnoEncontrado.id,
          cuotaId: cuotaSeleccionada.id,
          montoDetectado: montoDeclarado,
          numeroOperacionDetectado: numeroOperacion.trim() || undefined,
          remitenteDetectado: remitenteDetectado.trim() || alumnoEncontrado.nombreCompleto,
        };
      }

      const res = await api.subirComprobantePublico(slugDojo, payload);
      setResultadoEnvio(res);
      setPaso(3);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo enviar el comprobante',
        description: err.message,
      });
    } finally {
      setEnviandoComprobante(false);
    }
  };

  const reiniciarPortal = () => {
    setPaso(1);
    setDniBusqueda('');
    setAlumnoEncontrado(null);
    setCuotaSeleccionada(null);
    setArchivoComprobante(null);
    setNumeroOperacion('');
    setResultadoEnvio(null);
  };

  if (cargandoDojo) {
    return (
      <div className="flex min-h-[75vh] flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Abriendo portal de pagos del dojo...</p>
      </div>
    );
  }

  const cuotaActualEstado = alumnoEncontrado?.cuotaActual?.estado;
  const cfgEstadoActual =
    (cuotaActualEstado && ESTADOS_CUOTA_UI[cuotaActualEstado]) || ESTADOS_CUOTA_UI.PENDIENTE;

  const digitosWhatsappDojo = String(dojoInfo?.telefonoWhatsapp || '').replace(/\D/g, '');
  const urlNotificarWhatsappDojo =
    resultadoEnvio && digitosWhatsappDojo.length >= 8
      ? (() => {
          const nombreDojo = dojoInfo?.nombre || 'Dojo';
          const nombreAlumno = resultadoEnvio.alumno?.nombreCompleto || '';
          const dniAlumno = formatearDNI(resultadoEnvio.alumno?.dni);
          const periodoCuota = formatearPeriodo(
            resultadoEnvio.cuota?.mes,
            resultadoEnvio.cuota?.anio
          );
          const montoTexto = formatearARS(resultadoEnvio.comprobante?.montoDetectado);
          const opTexto = resultadoEnvio.comprobante?.numeroOperacionDetectado
            ? ` (Operación #${resultadoEnvio.comprobante.numeroOperacionDetectado})`
            : '';
          const estadoTexto = resultadoEnvio.conciliadoAutomaticamente
            ? 'Ya quedó conciliado automáticamente.'
            : 'Ya subí el comprobante para validación.';

          const mensaje = `¡Hola ${nombreDojo}! 🥋 Soy *${nombreAlumno}* (DNI ${dniAlumno}). Te aviso que acabo de enviar mi comprobante de la cuota ${periodoCuota} por *${montoTexto}*${opTexto} en TatamiPay. ${estadoTexto}`;
          return `https://wa.me/${digitosWhatsappDojo}?text=${encodeURIComponent(mensaje)}`;
        })()
      : null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-slate-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        {/* Tarjeta Superior tipo App Móvil: Identidad del Dojo + Alias Copiable */}
        <div className="overflow-hidden rounded-3xl bg-[#0F172A] text-white shadow-xl shadow-slate-900/15">
          <div className="p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500 text-lg font-black text-slate-950 shadow-md">
                  🥋
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Portal de Cuotas
                  </span>
                  <h1 className="text-lg font-extrabold tracking-tight text-white">
                    {dojoInfo?.nombre || 'Dojo Tauro'}
                  </h1>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400">Cuota vigente</span>
                <p className="text-base font-extrabold text-emerald-400">
                  {formatearARS(dojoInfo?.cuotaMensualBase)}
                </p>
              </div>
            </div>

            {/* Bloque Alias / CBU con botón Copiar en 1 clic */}
            <div className="mt-5 rounded-2xl bg-slate-900/90 p-4 ring-1 ring-inset ring-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                    <Building2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Transferí a {dojoInfo?.bancoPrincipal}</span>
                  </p>
                  <p className="mt-1 truncate font-mono text-base font-bold tracking-wide text-white">
                    {dojoInfo?.aliasCbu}
                  </p>
                  {dojoInfo?.cbuCvu && (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      CVU/CBU: {dojoInfo.cbuCvu}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={copiarAlias}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                    aliasCopiado
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-white text-slate-950 hover:bg-emerald-400'
                  }`}
                >
                  {aliasCopiado ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>¡Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copiar Alias</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Indicador visual de los 3 pasos */}
          <div className="grid grid-cols-3 border-t border-slate-800 bg-slate-900/50 px-4 py-2.5 text-center text-[11px] font-semibold">
            <div className={paso >= 1 ? 'text-emerald-400' : 'text-slate-500'}>1. Tu DNI</div>
            <div className={paso >= 2 ? 'text-emerald-400' : 'text-slate-500'}>
              2. Comprobante
            </div>
            <div className={paso >= 3 ? 'text-emerald-400' : 'text-slate-500'}>
              3. Confirmación
            </div>
          </div>
        </div>

        {/* Tarjeta Inferior: Contenido dinámico según el Paso */}
        <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          {/* ============================================================== */}
          {/* PASO 1: IDENTIFICACIÓN POR DNI                                 */}
          {/* ============================================================== */}
          {paso === 1 && (
            <div className="space-y-5 animate-fade-in">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Consultá tu cuota e informá tu pago
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Ingresá tu DNI sin puntos para ver tu estado actual en el dojo.
                </p>
              </div>

              <form onSubmit={buscarPorDni} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={dniBusqueda}
                    onChange={(e) => setDniBusqueda(e.target.value)}
                    placeholder="Ej: 39765412"
                    className="w-full rounded-2xl border border-slate-300 bg-slate-50 py-3 pl-10 pr-4 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={buscandoAlumno}
                  className="inline-flex items-center justify-center rounded-2xl bg-[#0F172A] px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {buscandoAlumno ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Buscar'}
                </button>
              </form>

              {/* Atajos rápidos de DNI para probar la Demo en 1 toque */}
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                  Accesos rápidos para probar (Demo):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DNIS_DEMO_RAPIDOS.map((item) => (
                    <button
                      key={item.dni}
                      type="button"
                      onClick={() => {
                        setDniBusqueda(item.dni);
                        buscarPorDni(null, item.dni);
                      }}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Resultado del Alumno Encontrado */}
              {alumnoEncontrado && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 animate-slide-up">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500">Alumno identificado</p>
                      <h3 className="text-base font-extrabold text-slate-900">
                        {alumnoEncontrado.nombreCompleto}
                      </h3>
                      <p className="text-xs text-slate-500">
                        DNI {formatearDNI(alumnoEncontrado.dni)}
                      </p>
                    </div>
                    {alumnoEncontrado.cuotaActual && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${cfgEstadoActual.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${cfgEstadoActual.dotClass}`} />
                        {cfgEstadoActual.label}
                      </span>
                    )}
                  </div>

                  {cuotaSeleccionada ? (
                    <div className="mt-4 border-t border-slate-200/80 pt-3.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-600">
                          Cuota {formatearPeriodo(cuotaSeleccionada.mes, cuotaSeleccionada.anio)}
                        </span>
                        <span className="text-base font-extrabold text-slate-900">
                          {formatearARS(cuotaSeleccionada.montoEsperado)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPaso(2)}
                        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
                      >
                        <span>Informar transferencia / comprobante</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      <span>
                        ¡Estás al día! No tenés cuotas pendientes de pago en este momento.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* PASO 2: SUBIR COMPROBANTE / DATOS DE OPERACIÓN                 */}
          {/* ============================================================== */}
          {paso === 2 && alumnoEncontrado && cuotaSeleccionada && (
            <form onSubmit={handleEnviarComprobante} className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPaso(1)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Cambiar DNI</span>
                </button>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {alumnoEncontrado.nombreCompleto}
                </span>
              </div>

              <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-inset ring-slate-200/80">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">
                    Cuota {formatearPeriodo(cuotaSeleccionada.mes, cuotaSeleccionada.anio)}
                  </span>
                  <span className="text-base font-extrabold text-slate-900">
                    {formatearARS(cuotaSeleccionada.montoEsperado)}
                  </span>
                </div>
              </div>

              {/* Dropzone de captura o PDF */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Captura o PDF del comprobante (opcional en simulación)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 py-5 text-center transition hover:border-emerald-500 hover:bg-emerald-50/30">
                  {archivoComprobante ? (
                    <>
                      <FileUp className="h-7 w-7 text-emerald-600" />
                      <span className="mt-1.5 text-xs font-bold text-emerald-800">
                        {archivoComprobante.name}
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500">
                        Tocá para cambiar el archivo
                      </span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="h-7 w-7 text-slate-400" />
                      <span className="mt-1.5 text-xs font-semibold text-slate-700">
                        Subir captura de pantalla o PDF
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-400">
                        JPG, PNG o PDF hasta 8 MB
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setArchivoComprobante(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Monto y Número de Operación */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Monto transferido (ARS) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={montoDeclarado}
                    onChange={(e) => setMontoDeclarado(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    N.° de operación / ID
                  </label>
                  <input
                    type="text"
                    value={numeroOperacion}
                    onChange={(e) => setNumeroOperacion(e.target.value)}
                    placeholder="Ej: 89451203948"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Titular de la cuenta desde la que transferiste
                </label>
                <input
                  type="text"
                  value={remitenteDetectado}
                  onChange={(e) => setRemitenteDetectado(e.target.value)}
                  placeholder="Nombre como figura en el banco"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={enviandoComprobante}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {enviandoComprobante ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verificando con el banco...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Enviar comprobante</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* ============================================================== */}
          {/* PASO 3: CONFIRMACIÓN VISUAL (VERDE O ÁMBAR)                    */}
          {/* ============================================================== */}
          {paso === 3 && resultadoEnvio && (
            <div className="space-y-5 py-2 text-center animate-slide-up">
              {resultadoEnvio.conciliadoAutomaticamente ? (
                /* Pantalla VERDE: Conciliado al instante */
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md shadow-emerald-500/30">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h2 className="mt-4 text-lg font-extrabold text-emerald-950">
                    ¡Pago Conciliado Automáticamente! Tu cuota ya figura al día.
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-emerald-800">
                    Validamos tu transferencia de{' '}
                    <strong>{formatearARS(resultadoEnvio.comprobante?.montoDetectado)}</strong> con
                    la acreditación bancaria del dojo. ¡Nos vemos en el tatami!
                  </p>
                </div>
              ) : (
                /* Pantalla ÁMBAR: Aguardando correo del banco */
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-6">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-white shadow-md shadow-amber-500/30">
                    <Clock className="h-8 w-8" />
                  </div>
                  <h2 className="mt-4 text-lg font-extrabold text-amber-950">
                    Comprobante recibido.
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-amber-900">
                    En cuanto el banco acredite la transferencia se validará automáticamente.
                  </p>
                  <div className="mt-4 rounded-xl bg-white/80 p-3 text-left text-xs text-slate-700 ring-1 ring-inset ring-amber-200">
                    <p>
                      <strong>Alumno:</strong> {resultadoEnvio.alumno?.nombreCompleto}
                    </p>
                    <p className="mt-0.5">
                      <strong>Monto informado:</strong>{' '}
                      {formatearARS(resultadoEnvio.comprobante?.montoDetectado)}
                    </p>
                    {resultadoEnvio.comprobante?.numeroOperacionDetectado && (
                      <p className="mt-0.5 font-mono">
                        <strong>Operación:</strong> #
                        {resultadoEnvio.comprobante.numeroOperacionDetectado}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {urlNotificarWhatsappDojo && (
                  <a
                    href={urlNotificarWhatsappDojo}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-600 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-800 shadow-sm transition hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-4 w-4 text-emerald-600" />
                    <span>Notificar por WhatsApp al Dojo</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={reiniciarPortal}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  Volver al inicio del portal
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-[11px] text-slate-400">
          Protegido por <strong>TatamiPay Argentina</strong> · Conciliación bancaria automática
        </p>
      </div>
    </div>
  );
}
