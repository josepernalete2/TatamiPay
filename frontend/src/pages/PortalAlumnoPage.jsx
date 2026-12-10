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

export default function PortalAlumnoPage() {
  const { slugDojo = 'tauro' } = useParams();
  const { showToast } = useToast();

  const [dojoInfo, setDojoInfo] = useState(null);
  const [cargandoDojo, setCargandoDojo] = useState(true);
  const [aliasCopiado, setAliasCopiado] = useState(false);

  // Pasos del flujo: 1 (DNI) -> 2 (Transferir al Alias y subir captura) -> 3 (Confirmación + WhatsApp opcional)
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
        description: `Abrí tu banco o Mercado Pago y pegá "${dojoInfo.aliasCbu}" para transferir.`,
        duration: 3000,
      });
      setTimeout(() => setAliasCopiado(false), 2500);
    } catch {
      // Fallback silencioso
    }
  };

  const buscarPorDni = async (e) => {
    if (e) e.preventDefault();
    const valorDni = dniBusqueda.replace(/\D/g, '');
    if (valorDni.length < 6) {
      showToast({
        type: 'warning',
        title: 'Ingresá tu DNI completo',
        description: 'Escribí solo los números de tu documento, sin puntos ni espacios.',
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
          title: 'No encontramos ese DNI en el dojo',
          description: 'Revisá el número ingresado o pedile a tu profesor que te dé de alta.',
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
        title: 'Error al consultar tu cuota',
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Cargando portal de pago del dojo...</p>
      </div>
    );
  }

  const cuotaActualEstado = alumnoEncontrado?.cuotaActual?.estado;
  const cfgEstadoActual =
    (cuotaActualEstado && ESTADOS_CUOTA_UI[cuotaActualEstado]) || ESTADOS_CUOTA_UI.PENDIENTE;

  // Solo mostrar el botón de WhatsApp si el dojo tiene configurado su propio número real
  const digitosWhatsappDojo = String(dojoInfo?.telefonoWhatsapp || '').replace(/\D/g, '');
  const urlNotificarWhatsappDojo =
    resultadoEnvio && digitosWhatsappDojo.length >= 8
      ? (() => {
          const nombreDojo = dojoInfo?.nombre || 'Profe';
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

          const mensaje = `¡Hola ${nombreDojo}! 🥋 Soy *${nombreAlumno}* (DNI ${dniAlumno}). Te aviso que ya subí el comprobante de mi cuota de ${periodoCuota} por *${montoTexto}*${opTexto}. ¡Gracias!`;
          return `https://wa.me/${digitosWhatsappDojo}?text=${encodeURIComponent(mensaje)}`;
        })()
      : null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-slate-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        {/* Cabecera clara del Dojo */}
        <div className="overflow-hidden rounded-3xl bg-[#0F172A] text-white shadow-xl shadow-slate-900/15">
          <div className="p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500 text-lg font-black text-slate-950 shadow-md">
                  🥋
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Pago de Cuota Mensual
                  </span>
                  <h1 className="text-lg font-extrabold tracking-tight text-white">
                    {dojoInfo?.nombre || 'Academia'}
                  </h1>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400">Valor cuota</span>
                <p className="text-base font-extrabold text-emerald-400">
                  {formatearARS(dojoInfo?.cuotaMensualBase)}
                </p>
              </div>
            </div>
          </div>

          {/* Barra de progreso en 3 pasos simples */}
          <div className="grid grid-cols-3 border-t border-slate-800 bg-slate-900/70 px-3 py-2.5 text-center text-[11px] font-bold">
            <div className={paso === 1 ? 'text-emerald-400' : paso > 1 ? 'text-slate-300' : 'text-slate-500'}>
              1. Tu DNI
            </div>
            <div className={paso === 2 ? 'text-emerald-400' : paso > 2 ? 'text-slate-300' : 'text-slate-500'}>
              2. Transferir y Subir
            </div>
            <div className={paso === 3 ? 'text-emerald-400' : 'text-slate-500'}>
              3. ¡Listo!
            </div>
          </div>
        </div>

        {/* Tarjeta Principal Guiada */}
        <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          {/* ============================================================== */}
          {/* PASO 1: INGRESÁ TU DNI PARA VER TU CUOTA PENDIENTE             */}
          {/* ============================================================== */}
          {paso === 1 && (
            <div className="space-y-5 animate-fade-in">
              <div>
                <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Paso 1 de 3
                </span>
                <h2 className="mt-1.5 text-base font-extrabold text-slate-900">
                  Ingresá tu DNI para ver tu cuota pendiente
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Escribí tu número de documento sin puntos ni contraseñas.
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
                  {buscandoAlumno ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Continuar'}
                </button>
              </form>

              {alumnoEncontrado && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 animate-slide-up">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500">Alumno</p>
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
                        <span>Ir a pagar y subir comprobante</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      <span>
                        ¡Tu cuota está al día! No tenés pagos pendientes en este momento.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* PASO 2: COPIAR ALIAS, TRANSFERIR Y SUBIR CAPTURA               */}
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
                  <span>Volver</span>
                </button>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Paso 2 de 3
                </span>
              </div>

              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Transferí y subí tu comprobante
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  Copiá el Alias del Dojo, hacé la transferencia de{' '}
                  <strong>{formatearARS(cuotaSeleccionada.montoEsperado)}</strong> desde tu banco o
                  Mercado Pago y subí la captura acá.
                </p>
              </div>

              {/* Caja destacada para copiar el Alias en 1 toque */}
              <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                      <Building2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>{dojoInfo?.bancoPrincipal}</span>
                    </p>
                    <p className="mt-1 truncate font-mono text-base font-extrabold text-emerald-400">
                      {dojoInfo?.aliasCbu}
                    </p>
                    {dojoInfo?.cbuCvu && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        CBU/CVU: {dojoInfo.cbuCvu}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={copiarAlias}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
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

              {/* Subida de captura o PDF */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Subí la captura o PDF del comprobante
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition hover:border-emerald-500 hover:bg-emerald-50/30">
                  {archivoComprobante ? (
                    <>
                      <FileUp className="h-7 w-7 text-emerald-600" />
                      <span className="mt-1.5 text-xs font-bold text-emerald-800">
                        {archivoComprobante.name}
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500">
                        Tocá si querés elegir otra imagen
                      </span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="h-7 w-7 text-emerald-600" />
                      <span className="mt-1.5 text-xs font-bold text-slate-800">
                        Tocá acá para elegir la captura o PDF
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-500">
                        Imagen o PDF de tu comprobante de transferencia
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

              {/* Monto y datos opcionales */}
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
                    N.° de operación (opcional)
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
                  Nombre de quien hizo la transferencia
                </label>
                <input
                  type="text"
                  value={remitenteDetectado}
                  onChange={(e) => setRemitenteDetectado(e.target.value)}
                  placeholder="Si transfirió un familiar, escribí su nombre"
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
                    <span>Enviando tu comprobante...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Confirmar y enviar comprobante</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* ============================================================== */}
          {/* PASO 3: CONFIRMACIÓN CLARA + WHATSAPP OPCIONAL AL PROFESOR     */}
          {/* ============================================================== */}
          {paso === 3 && resultadoEnvio && (
            <div className="space-y-5 py-1 text-center animate-slide-up">
              {resultadoEnvio.conciliadoAutomaticamente ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md shadow-emerald-500/30">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h2 className="mt-4 text-lg font-extrabold text-emerald-950">
                    ¡Pago confirmado! Tu cuota ya figura al día.
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-emerald-800">
                    Tu transferencia de{' '}
                    <strong>{formatearARS(resultadoEnvio.comprobante?.montoDetectado)}</strong> ya
                    fue validada con el banco del dojo. ¡Nos vemos en clase!
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-6">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-white shadow-md shadow-amber-500/30">
                    <Clock className="h-8 w-8" />
                  </div>
                  <h2 className="mt-4 text-lg font-extrabold text-amber-950">
                    ¡Recibimos tu comprobante!
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-amber-900">
                    En cuanto el banco confirme la transferencia, tu cuota pasará a figurar al día
                    automáticamente.
                  </p>
                  <div className="mt-4 rounded-xl bg-white/80 p-3 text-left text-xs text-slate-700 ring-1 ring-inset ring-amber-200">
                    <p>
                      <strong>Alumno:</strong> {resultadoEnvio.alumno?.nombreCompleto}
                    </p>
                    <p className="mt-0.5">
                      <strong>Importe informado:</strong>{' '}
                      {formatearARS(resultadoEnvio.comprobante?.montoDetectado)}
                    </p>
                  </div>
                </div>
              )}

              {/* Aviso opcional por WhatsApp al Dojo (solo si el dojo cargó su número) */}
              {urlNotificarWhatsappDojo && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-center">
                  <p className="mb-2.5 text-xs font-medium text-slate-700">
                    Opcional: Avisar por WhatsApp al profesor que ya subiste tu comprobante
                  </p>
                  <a
                    href={urlNotificarWhatsappDojo}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Notificar por WhatsApp al Dojo</span>
                  </a>
                </div>
              )}

              <button
                type="button"
                onClick={reiniciarPortal}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Finalizar y volver al inicio
              </button>
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-[11px] text-slate-400">
          Gestión segura con <strong>TatamiPay Argentina</strong>
        </p>
      </div>
    </div>
  );
}
