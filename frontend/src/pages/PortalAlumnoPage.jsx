import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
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
  Smartphone,
  UploadCloud,
} from 'lucide-react';
import api from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  ESTADOS_CUOTA_UI,
  formatCurrency,
  formatearDocumento,
  formatearPeriodo,
} from '../utils/formatters.js';
import {
  calcularEquivalenciaBolivares,
  getRegionalConfig,
  parseDatosPagoMovil,
} from '../utils/regionalConfig.js';

export default function PortalAlumnoPage() {
  const { slugDojo } = useParams();
  const { showToast } = useToast();

  const [dojoInfo, setDojoInfo] = useState(null);
  const [cargandoDojo, setCargandoDojo] = useState(true);
  const [errorDojo, setErrorDojo] = useState(null);
  const [datoCopiadoKey, setDatoCopiadoKey] = useState(null);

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
  const [telefonoPagador, setTelefonoPagador] = useState('');
  const [documentoPagador, setDocumentoPagador] = useState('');
  const [remitenteDetectado, setRemitenteDetectado] = useState('');
  const [enviandoComprobante, setEnviandoComprobante] = useState(false);

  // Paso 3
  const [resultadoEnvio, setResultadoEnvio] = useState(null);

  useEffect(() => {
    let cancelado = false;
    async function fetchDojo() {
      if (!slugDojo) {
        setErrorDojo('Solicitale a tu academia su link oficial de pago (/pagar/nombre-del-dojo).');
        setCargandoDojo(false);
        return;
      }
      setCargandoDojo(true);
      setErrorDojo(null);
      try {
        const res = await api.obtenerInfoPublicaDojo(slugDojo);
        if (!cancelado) setDojoInfo(res.dojo);
      } catch (err) {
        if (!cancelado) {
          setErrorDojo(err.message);
        }
      } finally {
        if (!cancelado) setCargandoDojo(false);
      }
    }
    fetchDojo();
    return () => {
      cancelado = true;
    };
  }, [slugDojo]);

  if (cargandoDojo) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Cargando portal de pago de la academia...</p>
      </div>
    );
  }

  if (errorDojo || !dojoInfo) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-slate-900">
            Academia no encontrada
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {errorDojo ||
              'Pedile a tu profesor el enlace directo de pago de tu dojo (ej. /pagar/tu-dojo).'}
          </p>
          <Link
            to="/login"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            Ir al acceso administrativo
          </Link>
        </div>
      </div>
    );
  }

  const pais = dojoInfo.pais === 'AR' ? 'AR' : 'VE';
  const moneda = dojoInfo.moneda || (pais === 'AR' ? 'ARS' : 'USD');
  const reg = getRegionalConfig(pais);
  const labelDocumento = dojoInfo.identificadorFiscalLabel || reg.identificadorFiscalLabel;
  const datosPm = pais === 'VE' ? parseDatosPagoMovil(dojoInfo.datosPagoMovil, dojoInfo.bancoPrincipal) : null;

  const fmtMonto = (val, mon = moneda) => formatCurrency(val, mon, pais);

  const cuotaMontoReferencia = cuotaSeleccionada?.montoEsperado ?? dojoInfo.cuotaMensualBase;
  const equivalenciaBs =
    pais === 'VE'
      ? calcularEquivalenciaBolivares(
          cuotaMontoReferencia,
          moneda,
          dojoInfo.tasaBcv,
          dojoInfo.tasaEuro
        )
      : null;

  const copiarTexto = async (texto, key, tituloToast = '¡Copiado!') => {
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      setDatoCopiadoKey(key);
      showToast({
        type: 'success',
        title: tituloToast,
        description: texto,
        duration: 2800,
      });
      setTimeout(() => setDatoCopiadoKey(null), 2200);
    } catch {
      // Fallback silencioso
    }
  };

  const buscarPorDocumento = async (e) => {
    if (e) e.preventDefault();
    const valorDoc = dniBusqueda.trim();
    if (valorDoc.length < 4) {
      showToast({
        type: 'warning',
        title: `Ingresá tu ${labelDocumento}`,
        description: 'Escribí tu número de documento para consultar tu cuota.',
      });
      return;
    }

    setBuscandoAlumno(true);
    try {
      const res = await api.buscarAlumnoPorDniONombre(slugDojo, valorDoc);
      const docNorm = valorDoc.toUpperCase().replace(/[\s.]/g, '');
      const alumno =
        res.resultados?.find((a) => a.dni.toUpperCase().replace(/[\s.]/g, '') === docNorm) ||
        res.resultados?.[0] ||
        null;

      if (!alumno) {
        showToast({
          type: 'error',
          title: `No encontramos ese ${reg.documentoCorto} en el padrón`,
          description: 'Revisá el número ingresado o pedile a tu profesor que te registre.',
        });
        setAlumnoEncontrado(null);
        return;
      }

      setAlumnoEncontrado(alumno);
      const primeraPendiente = alumno.cuotasPendientes?.[0] || null;
      setCuotaSeleccionada(primeraPendiente);
      if (primeraPendiente) {
        const eq =
          pais === 'VE'
            ? calcularEquivalenciaBolivares(
                primeraPendiente.montoEsperado,
                moneda,
                dojoInfo.tasaBcv,
                dojoInfo.tasaEuro
              )
            : null;
        setMontoDeclarado(
          String(eq ? eq.montoVes : primeraPendiente.montoEsperado)
        );
      }
      setRemitenteDetectado(alumno.nombreCompleto);
      setDocumentoPagador(alumno.dni || '');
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
        if (telefonoPagador.trim()) {
          fd.append('telefonoPagador', telefonoPagador.trim());
        }
        if (documentoPagador.trim()) {
          fd.append('documentoPagador', documentoPagador.trim());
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
          telefonoPagador: telefonoPagador.trim() || undefined,
          documentoPagador: documentoPagador.trim() || undefined,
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

  const cuotaActualEstado = alumnoEncontrado?.cuotaActual?.estado;
  const cfgEstadoActual =
    (cuotaActualEstado && ESTADOS_CUOTA_UI[cuotaActualEstado]) || ESTADOS_CUOTA_UI.PENDIENTE;

  const digitosWhatsappDojo = String(dojoInfo.telefonoWhatsapp || '').replace(/\D/g, '');
  const urlNotificarWhatsappDojo =
    resultadoEnvio && digitosWhatsappDojo.length >= 8
      ? (() => {
          const nombreDojo = dojoInfo.nombre || 'Profe';
          const nombreAlumno = resultadoEnvio.alumno?.nombreCompleto || '';
          const docAlumno = formatearDocumento(resultadoEnvio.alumno?.dni);
          const periodoCuota = formatearPeriodo(
            resultadoEnvio.cuota?.mes,
            resultadoEnvio.cuota?.anio
          );
          const opTexto = resultadoEnvio.comprobante?.numeroOperacionDetectado
            ? ` (Ref. #${resultadoEnvio.comprobante.numeroOperacionDetectado})`
            : '';

          const mensaje = `¡Hola ${nombreDojo}! 🥋 Soy *${nombreAlumno}* (${reg.documentoCorto} ${docAlumno}). Te aviso que ya subí el comprobante de mi cuota de ${periodoCuota}${opTexto}. ¡Gracias!`;
          return `https://wa.me/${digitosWhatsappDojo}?text=${encodeURIComponent(mensaje)}`;
        })()
      : null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-slate-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        {/* Cabecera del Dojo adaptada a VE o AR */}
        <div className="overflow-hidden rounded-3xl bg-[#0F172A] text-white shadow-xl shadow-slate-900/15">
          <div className="p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500 text-lg font-black text-slate-950 shadow-md">
                  🥋
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    {reg.bandera} Portal de Pago
                  </span>
                  <h1 className="text-lg font-extrabold tracking-tight text-white">
                    {dojoInfo.nombre}
                  </h1>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400">Cuota mensual</span>
                <p className="text-base font-extrabold text-emerald-400">
                  {fmtMonto(dojoInfo.cuotaMensualBase)}
                </p>
                {equivalenciaBs && (
                  <p className="text-[11px] font-semibold text-slate-300">
                    ≈ {fmtMonto(equivalenciaBs.montoVes, 'VES')}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 border-t border-slate-800 bg-slate-900/70 px-3 py-2.5 text-center text-[11px] font-bold">
            <div className={paso === 1 ? 'text-emerald-400' : 'text-slate-400'}>
              1. Tu {reg.documentoCorto}
            </div>
            <div className={paso === 2 ? 'text-emerald-400' : 'text-slate-400'}>
              2. Pagar y Subir
            </div>
            <div className={paso === 3 ? 'text-emerald-400' : 'text-slate-400'}>3. ¡Listo!</div>
          </div>
        </div>

        {/* Contenido dinámico */}
        <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          {/* PASO 1 */}
          {paso === 1 && (
            <div className="space-y-5 animate-fade-in">
              <div>
                <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Paso 1 de 3
                </span>
                <h2 className="mt-1.5 text-base font-extrabold text-slate-900">
                  Ingresá tu {labelDocumento} para ver tu cuota pendiente
                </h2>
              </div>

              <form onSubmit={buscarPorDocumento} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={dniBusqueda}
                    onChange={(e) => setDniBusqueda(e.target.value)}
                    placeholder={reg.placeholderDocumento}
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
                        {reg.documentoCorto}: {formatearDocumento(alumnoEncontrado.dni)}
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
                        <div className="text-right">
                          <span className="text-base font-extrabold text-slate-900">
                            {fmtMonto(cuotaSeleccionada.montoEsperado)}
                          </span>
                          {equivalenciaBs && (
                            <p className="text-xs font-bold text-emerald-700">
                              Equivalente: {fmtMonto(equivalenciaBs.montoVes, 'VES')}
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPaso(2)}
                        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
                      >
                        <span>Ver datos de pago y subir comprobante</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      <span>¡Estás al día! No tenés cuotas pendientes en este momento.</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PASO 2: DATOS DE COBRO DIFERENCIADOS POR MODALIDAD VE vs AR */}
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

              {/* Resumen del importe a transferir (con equivalencia BCV en Venezuela) */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Importe de tu cuota</span>
                  <span className="text-base font-extrabold text-slate-900">
                    {fmtMonto(cuotaSeleccionada.montoEsperado)}
                  </span>
                </div>
                {equivalenciaBs && (
                  <div className="mt-1.5 flex items-center justify-between border-t border-emerald-200/70 pt-1.5 text-xs">
                    <span className="text-emerald-800">{equivalenciaBs.etiquetaTasa}</span>
                    <strong className="font-extrabold text-emerald-900">
                      {fmtMonto(equivalenciaBs.montoVes, 'VES')}
                    </strong>
                  </div>
                )}
              </div>

              {/* TARJETA DE DATOS DE PAGO SEGÚN PAÍS */}
              {pais === 'VE' ? (
                <div className="space-y-2.5 rounded-2xl bg-slate-900 p-4 text-white">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                      <Smartphone className="h-4 w-4" />
                      <span>Datos de Pago Móvil</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copiarTexto(
                          `${datosPm?.banco || dojoInfo.bancoPrincipal} | Tel: ${datosPm?.telefono || ''} | CI/RIF: ${datosPm?.cedulaRif || ''}`,
                          'pm-all',
                          '¡Datos de Pago Móvil copiados!'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-950 transition hover:bg-emerald-400"
                    >
                      {datoCopiadoKey === 'pm-all' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{datoCopiadoKey === 'pm-all' ? '¡Copiado!' : 'Copiar todo'}</span>
                    </button>
                  </div>

                  <dl className="grid grid-cols-1 gap-2 text-xs">
                    <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2">
                      <dt className="text-slate-400">Banco</dt>
                      <dd className="font-semibold text-white">
                        {datosPm?.banco || dojoInfo.bancoPrincipal}
                      </dd>
                    </div>
                    {datosPm?.telefono && (
                      <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2">
                        <dt className="text-slate-400">Teléfono</dt>
                        <dd className="flex items-center gap-2 font-mono font-bold text-emerald-400">
                          <span>{datosPm.telefono}</span>
                          <button
                            type="button"
                            onClick={() =>
                              copiarTexto(datosPm.telefono, 'pm-tel', 'Teléfono copiado')
                            }
                            className="text-slate-400 hover:text-white"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </dd>
                      </div>
                    )}
                    {datosPm?.cedulaRif && (
                      <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2">
                        <dt className="text-slate-400">Cédula / RIF</dt>
                        <dd className="flex items-center gap-2 font-mono font-bold text-white">
                          <span>{datosPm.cedulaRif}</span>
                          <button
                            type="button"
                            onClick={() =>
                              copiarTexto(datosPm.cedulaRif, 'pm-ci', 'Cédula / RIF copiado')
                            }
                            className="text-slate-400 hover:text-white"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </dd>
                      </div>
                    )}
                    {dojoInfo.cbuCvu && (
                      <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2">
                        <dt className="text-slate-400">Transferencia</dt>
                        <dd className="font-mono text-[11px] text-slate-200">{dojoInfo.cbuCvu}</dd>
                      </div>
                    )}
                    {datosPm?.zelleEmail && (
                      <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2">
                        <dt className="text-slate-400">Zelle</dt>
                        <dd className="font-mono text-xs text-emerald-300">{datosPm.zelleEmail}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              ) : (
                /* Modalidad Argentina: Alias + CBU/CVU de 22 dígitos */
                <div className="rounded-2xl bg-slate-900 p-4 text-white">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                        <Building2 className="h-3.5 w-3.5 text-emerald-400" />
                        <span>{dojoInfo.bancoPrincipal}</span>
                      </p>
                      <p className="mt-1 truncate font-mono text-base font-extrabold text-emerald-400">
                        {dojoInfo.aliasCbu}
                      </p>
                      {dojoInfo.cbuCvu && (
                        <p className="mt-1 font-mono text-[11px] text-slate-300">
                          CBU/CVU: {dojoInfo.cbuCvu}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => copiarTexto(dojoInfo.aliasCbu, 'ar-alias', '¡Alias copiado!')}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
                        datoCopiadoKey === 'ar-alias'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-white text-slate-950 hover:bg-emerald-400'
                      }`}
                    >
                      {datoCopiadoKey === 'ar-alias' ? (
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
              )}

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
                        Imagen o PDF de tu comprobante de pago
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Monto transferido ({equivalenciaBs ? 'Bs. o ' + moneda : moneda}) *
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
                    {pais === 'VE' ? 'N.° Referencia (4 a 12 dígitos)' : 'N.° de operación'}
                  </label>
                  <input
                    type="text"
                    value={numeroOperacion}
                    onChange={(e) => setNumeroOperacion(e.target.value)}
                    placeholder={pais === 'VE' ? 'Ej: 849201' : 'Ej: 89451203948'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {pais === 'VE'
                      ? 'Teléfono desde donde pagaste *'
                      : 'Teléfono de contacto / pago'}
                  </label>
                  <input
                    type="text"
                    required={pais === 'VE'}
                    value={telefonoPagador}
                    onChange={(e) => setTelefonoPagador(e.target.value)}
                    placeholder={pais === 'VE' ? 'Ej: 0414-1234567' : 'Ej: +54 9 11 1234-5678'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {labelDocumento} del titular que pagó *
                  </label>
                  <input
                    type="text"
                    required
                    value={documentoPagador}
                    onChange={(e) => setDocumentoPagador(e.target.value)}
                    placeholder={reg.placeholderDocumento}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nombre de quien realizó la transferencia
                </label>
                <input
                  type="text"
                  value={remitenteDetectado}
                  onChange={(e) => setRemitenteDetectado(e.target.value)}
                  placeholder="Si pagó un familiar, escribí su nombre"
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

          {/* PASO 3 */}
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
                    Tu pago ya fue validado automáticamente con el banco del dojo. ¡Nos vemos en
                    clase!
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
                    En cuanto el banco confirme la operación, tu cuota pasará a figurar al día
                    automáticamente.
                  </p>
                </div>
              )}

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
          Gestión segura con <strong>TatamiPay ({reg.nombre})</strong>
        </p>
      </div>
    </div>
  );
}
